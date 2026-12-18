import Button from "@dqc/ui/Button";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileUpIcon, FolderUpIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatBytes } from "@/lib/imports";
import {
  fileNameForPath,
  isIgnoredUploadPath,
  isNewsletterPageName,
  NEWSLETTER_ASSET_ID_LENGTH,
  NEWSLETTER_IMAGE_MAX_BYTES,
  NEWSLETTER_PAGE_MAX_BYTES,
  referencedPaths,
} from "@/lib/newsletters";
import {
  checkNewsletterImages,
  uploadNewsletterImage,
  uploadNewsletterPage,
} from "@/server/functions/newsletters.functions";

type PageResult = Awaited<ReturnType<typeof uploadNewsletterPage>>;

/** How many files are sent at once. */
const CONCURRENCY = 4;

interface Progress {
  step: "reading" | "images" | "pages";
  done: number;
  total: number;
}

interface Outcome {
  pages: { file: string; result: PageResult }[];
  /** Files that couldn't be read or sent, with why. */
  failed: { file: string; error: string }[];
  stopped: boolean;
}

const NUMBER = new Intl.NumberFormat("en-US");
const plural = (count: number, one: string, many: string) =>
  `${NUMBER.format(count)} ${count === 1 ? one : many}`;

const pathOf = (file: File) => file.webkitRelativePath || file.name;

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "The upload failed.";

/** An image's id, as the server makes it: the start of its SHA-256. */
async function imageId(file: File) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, NEWSLETTER_ASSET_ID_LENGTH);
}

/** Runs `work` on each item, `limit` at a time, until `stop` says so. */
async function eachLimit<T>(
  items: T[],
  limit: number,
  stop: () => boolean,
  work: (item: T) => Promise<void>,
) {
  let next = 0;
  const worker = async () => {
    while (next < items.length && !stop()) {
      const item = items[next++] as T;
      await work(item);
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
}

/**
 * The file a page's image path names, among those picked: the one with that
 * name, preferring one in a public/ folder (where the archive's scraper put
 * them).
 */
function findImageFile(path: string, by_name: Map<string, File[]>) {
  const files = by_name.get(fileNameForPath(path)) ?? [];
  return (
    files.find((file) => pathOf(file).split("/").includes("public")) ??
    files[0] ??
    null
  );
}

interface NewsletterUploaderProps {
  /** Called once an upload ends, whatever happened. */
  on_finished: () => Promise<void>;
}

/**
 * Uploads newsletter pages and the images they use: pick the archive's
 * folder (the newsletter-archive repo), or some of its pages and images.
 * Images go first, each once and only if the archive doesn't have it; then
 * each page, which the server cleans and adds or replaces.
 */
export function NewsletterUploader({ on_finished }: NewsletterUploaderProps) {
  const check_images = useServerFn(checkNewsletterImages);
  const upload_image = useServerFn(uploadNewsletterImage);
  const upload_page = useServerFn(uploadNewsletterPage);
  const [progress, set_progress] = useState<Progress | null>(null);
  const [outcome, set_outcome] = useState<Outcome | null>(null);
  const stopped = useRef(false);
  const is_running = progress !== null;

  // Leaving mid-upload would stop it partway; the browser asks first.
  useEffect(() => {
    if (!is_running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [is_running]);

  const upload = async (picked: File[]) => {
    stopped.current = false;
    set_outcome(null);
    const result: Outcome = { pages: [], failed: [], stopped: false };
    const files = picked.filter((file) => !isIgnoredUploadPath(pathOf(file)));
    const pages = files.filter((file) => isNewsletterPageName(file.name));
    const by_name = new Map<string, File[]>();
    for (const file of files) {
      if (isNewsletterPageName(file.name)) continue;
      by_name.set(file.name, [...(by_name.get(file.name) ?? []), file]);
    }
    if (pages.length === 0) {
      set_outcome({
        ...result,
        failed: [
          {
            file: "What you picked",
            error:
              "There are no HTML pages in it. Pick the newsletter-archive folder, or its pages and images.",
          },
        ],
      });
      return;
    }

    try {
      // Which images each page uses, and which picked file each one is.
      set_progress({ step: "reading", done: 0, total: pages.length });
      const page_images = new Map<File, Map<string, File>>();
      const image_ids = new Map<File, string>();
      for (const page of pages) {
        if (page.size > NEWSLETTER_PAGE_MAX_BYTES) {
          result.failed.push({
            file: pathOf(page),
            error: `It's over ${formatBytes(NEWSLETTER_PAGE_MAX_BYTES)}.`,
          });
          continue;
        }
        const images = new Map<string, File>();
        for (const path of referencedPaths(await page.text())) {
          const file = findImageFile(path, by_name);
          if (file && file.size <= NEWSLETTER_IMAGE_MAX_BYTES) {
            images.set(path, file);
            if (!image_ids.has(file)) image_ids.set(file, await imageId(file));
          }
        }
        page_images.set(page, images);
        set_progress((current) =>
          current ? { ...current, done: current.done + 1 } : current,
        );
      }

      // The images the archive doesn't have yet.
      const ids = [...new Set(image_ids.values())];
      const { existing } = await check_images({ data: { ids } });
      const have = new Set(existing);
      // One file per image, however many pages or files share it.
      const unique = [
        ...new Map(
          [...image_ids]
            .filter(([, id]) => !have.has(id))
            .map(([file, id]) => [id, file] as const),
        ),
      ].map(([, file]) => [file] as const);
      set_progress({ step: "images", done: 0, total: unique.length });
      await eachLimit(
        unique,
        CONCURRENCY,
        () => stopped.current,
        async ([file]) => {
          const form = new FormData();
          form.set("file", file);
          try {
            const sent = await upload_image({ data: form });
            have.add(sent.id);
          } catch (error) {
            result.failed.push({ file: pathOf(file), error: messageOf(error) });
          }
          set_progress((current) =>
            current ? { ...current, done: current.done + 1 } : current,
          );
        },
      );

      // Then the pages, each with the ids of its images that made it.
      const ready = [...page_images];
      set_progress({ step: "pages", done: 0, total: ready.length });
      await eachLimit(
        ready,
        CONCURRENCY,
        () => stopped.current,
        async ([page, images]) => {
          const assets: Record<string, string> = {};
          for (const [path, file] of images) {
            const id = image_ids.get(file);
            if (id && have.has(id)) assets[path] = id;
          }
          const form = new FormData();
          form.set("file", page);
          form.set("assets", JSON.stringify(assets));
          try {
            result.pages.push({
              file: pathOf(page),
              result: await upload_page({ data: form }),
            });
          } catch (error) {
            result.failed.push({ file: pathOf(page), error: messageOf(error) });
          }
          set_progress((current) =>
            current ? { ...current, done: current.done + 1 } : current,
          );
        },
      );
    } catch (error) {
      result.failed.push({ file: "The upload", error: messageOf(error) });
    } finally {
      result.stopped = stopped.current;
      set_progress(null);
      set_outcome(result);
      await on_finished();
    }
  };

  const pick = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    // Lets the same folder be picked again.
    input.value = "";
    if (files.length > 0) void upload(files);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <label
          className={`inline-flex items-center gap-2 border border-dashed border-neutral-500 px-4 py-3 focus-within:outline focus-within:outline-offset-2 focus-within:outline-white ${is_running ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-white"}`}
        >
          <FolderUpIcon strokeWidth={1.5} size={20} aria-hidden />
          <span className="font-medium underline">
            Choose the archive folder
          </span>
          <input
            type="file"
            multiple
            disabled={is_running}
            className="sr-only"
            // Picks a folder and everything in it. Not in React's types.
            ref={(input) => input?.setAttribute("webkitdirectory", "")}
            onChange={(event) => pick(event.currentTarget)}
          />
        </label>
        <label
          className={`inline-flex items-center gap-2 border border-dashed border-neutral-500 px-4 py-3 focus-within:outline focus-within:outline-offset-2 focus-within:outline-white ${is_running ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-white"}`}
        >
          <FileUpIcon strokeWidth={1.5} size={20} aria-hidden />
          <span className="font-medium underline">Choose files</span>
          <input
            type="file"
            multiple
            disabled={is_running}
            className="sr-only"
            onChange={(event) => pick(event.currentTarget)}
          />
        </label>
      </div>
      <p className="text-sm text-neutral-300">
        The folder is the newsletter-archive repository: its HTML pages, and the
        images they use from public/. Or choose some pages with their images.
        Pages up to {formatBytes(NEWSLETTER_PAGE_MAX_BYTES)}, images up to{" "}
        {formatBytes(NEWSLETTER_IMAGE_MAX_BYTES)}.
      </p>

      {progress && (
        <div className="flex items-center gap-4 border border-neutral-700 p-3">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-sm" aria-live="polite">
              {progress.step === "reading" && "Reading the pages…"}
              {progress.step === "images" && "Uploading images…"}
              {progress.step === "pages" && "Uploading pages…"}{" "}
              <span className="tabular-nums opacity-80">
                {NUMBER.format(progress.done)} of{" "}
                {NUMBER.format(progress.total)}
              </span>
            </p>
            <div
              role="progressbar"
              aria-label="Upload progress"
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
              className="h-1 w-full bg-neutral-700"
            >
              <div
                className="h-full bg-white transition-[width]"
                style={{
                  width: `${progress.total ? (progress.done / progress.total) * 100 : 100}%`,
                }}
              />
            </div>
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              stopped.current = true;
            }}
          >
            <SquareIcon strokeWidth={1.5} size={16} aria-hidden />
            Stop
          </Button>
        </div>
      )}

      {outcome && <OutcomePanel outcome={outcome} />}
    </div>
  );
}

/** What an upload did: counts, then anything that needs a look. */
function OutcomePanel({ outcome }: { outcome: Outcome }) {
  const count = (status: PageResult["status"]) =>
    outcome.pages.filter((page) => page.result.status === status).length;
  const unlinked = outcome.pages.filter((page) => !page.result.linked);
  const missing = outcome.pages.filter(
    (page) => page.result.missingImages.length > 0,
  );
  const has_problems = outcome.failed.length > 0;

  return (
    <div
      role="status"
      className={`flex flex-col gap-3 border p-3 ${has_problems ? "border-rose-300" : "border-neutral-700"}`}
    >
      <p className="font-medium">
        {outcome.stopped ? "Stopped. " : ""}
        {plural(count("added"), "page", "pages")} added,{" "}
        {NUMBER.format(count("replaced"))} replaced,{" "}
        {NUMBER.format(count("unchanged"))} unchanged
        {has_problems &&
          `, ${plural(outcome.failed.length, "file", "files")} failed`}
        .
      </p>
      {outcome.failed.length > 0 && (
        <details open>
          <summary className="cursor-pointer text-sm font-medium">
            Failed
          </summary>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {outcome.failed.map((item) => (
              <li key={`${item.file}:${item.error}`}>
                <span className="font-medium">{item.file}</span>: {item.error}
              </li>
            ))}
          </ul>
        </details>
      )}
      {unlinked.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            {plural(unlinked.length, "page isn't", "pages aren't")} linked to a
            newsletter record
          </summary>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {unlinked.map(({ file, result }) => (
              <li key={file}>
                <Link
                  to="/dashboard/newsletters/$copyId"
                  params={{ copyId: result.copy.id }}
                  className="underline hover:text-white"
                >
                  {result.copy.title}
                </Link>{" "}
                ({file})
              </li>
            ))}
          </ul>
        </details>
      )}
      {missing.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            {plural(missing.length, "page is", "pages are")} missing images
          </summary>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {missing.map(({ file, result }) => (
              <li key={file}>
                <span className="font-medium">{file}</span>:{" "}
                {result.missingImages.join(", ")}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

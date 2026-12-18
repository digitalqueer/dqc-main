import { useConfirm } from "@dqc/ui/AlertDialog";
import Button from "@dqc/ui/Button";
import Main from "@dqc/ui/Main";
import { useToast } from "@dqc/ui/Toast";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLinkIcon, Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { NewsletterUploader } from "@/components/NewsletterUploader";
import { pageTitle } from "@/lib/app";
import { formatBytes } from "@/lib/imports";
import {
  formatSentOn,
  NEWSLETTER_ARCHIVE_PATH,
  newsletterPath,
} from "@/lib/newsletters";
import {
  deleteUnusedNewsletterImages,
  getNewsletterArchive,
} from "@/server/functions/newsletters.functions";

export const Route = createFileRoute("/_authenticated/dashboard/newsletters/")({
  loader: () => getNewsletterArchive(),
  head: () => ({ meta: [{ title: pageTitle("Newsletters") }] }),
  component: RouteComponent,
});

type CopyItem = Awaited<
  ReturnType<typeof getNewsletterArchive>
>["copies"][number];

const NUMBER = new Intl.NumberFormat("en-US");
const plural = (count: number, one: string, many: string) =>
  `${NUMBER.format(count)} ${count === 1 ? one : many}`;

const LINK_CLASSES =
  "underline hover:text-white focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border border-neutral-700 p-3">
      <dt className="text-sm text-neutral-300">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function CopyRow({ copy }: { copy: CopyItem }) {
  return (
    <li className="flex items-center gap-4 border border-neutral-700 p-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate">
          <Link
            to="/dashboard/newsletters/$copyId"
            params={{ copyId: copy.id }}
            className={`font-medium ${LINK_CLASSES}`}
          >
            {copy.title}
          </Link>
        </p>
        <p className="text-sm text-neutral-300">
          {formatSentOn(copy.sentOn)} ·{" "}
          {plural(copy.imageCount, "image", "images")} ·{" "}
          {formatBytes(copy.byteSize)}
          {!copy.newsletterUrl && (
            <span className="text-yellow-200"> · Not linked to a record</span>
          )}
          {copy.missingImages.length > 0 && (
            <span className="text-yellow-200">
              {" "}
              · {plural(copy.missingImages.length, "image", "images")} missing
            </span>
          )}
        </p>
      </div>
      <a
        href={newsletterPath(copy.slug)}
        target="_blank"
        rel="noreferrer"
        aria-label={`Read ${copy.title} (opens in a new tab)`}
        title="Read it"
        className="p-2 hover:text-white focus-visible:outline-1 focus-visible:outline-white"
      >
        <ExternalLinkIcon strokeWidth={1.5} size={16} aria-hidden />
      </a>
    </li>
  );
}

function RouteComponent() {
  const { overview, copies, records, setup } = Route.useLoaderData();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const delete_unused = useServerFn(deleteUnusedNewsletterImages);
  const unlinked = copies.filter((copy) => !copy.newsletterUrl);

  const remove_unused = async () => {
    const confirmed = await confirm({
      title: `Delete ${plural(overview.unusedImages, "unused image", "unused images")}?`,
      description:
        "No newsletter in the archive shows them. They're deleted from storage; uploading a page that uses one adds it back.",
      confirm_label: "Delete images",
      is_destructive: true,
    });
    if (!confirmed) return;
    try {
      const { deleted } = await delete_unused();
      toast.success({
        title: `Deleted ${plural(deleted, "image", "images")}`,
      });
    } catch (error) {
      toast.danger({
        title: "Couldn't delete the images",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      await router.invalidate();
    }
  };

  return (
    <Main>
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold">Newsletters</h2>
        <div className="-mt-2 flex flex-col gap-2 text-sm text-neutral-300">
          <p>
            Copies of TFP's newsletters as Mailchimp archived them, which anyone
            can read at{" "}
            <a href={NEWSLETTER_ARCHIVE_PATH} className={LINK_CLASSES}>
              {NEWSLETTER_ARCHIVE_PATH}
            </a>
            . Each page is cleaned as it's uploaded: Mailchimp's archive bar,
            scripts and subscribers' ids come out, its fonts and images are
            served from here, and it's linked to its newsletter record by its
            Mailchimp campaign.
          </p>
          <p>
            Uploading a page again replaces it and keeps its title, date,
            address and record. Images are kept once each, and only sent if
            they're new.
          </p>
        </div>
        <dl className="grid gap-2 sm:grid-cols-3">
          <Fact label="Copies">
            {NUMBER.format(overview.copies)}
            <span className="text-sm text-neutral-300">
              {" "}
              · {formatBytes(overview.copyBytes)}
            </span>
          </Fact>
          <Fact label="Linked to records">
            {NUMBER.format(overview.linked)} of{" "}
            {plural(overview.records, "record", "records")}
          </Fact>
          <Fact label="Images">
            {NUMBER.format(overview.images)}
            <span className="text-sm text-neutral-300">
              {" "}
              · {formatBytes(overview.imageBytes)}
            </span>
          </Fact>
        </dl>
        {overview.unusedImages > 0 && (
          <div className="flex flex-wrap items-center gap-4 border border-yellow-200 p-3 text-sm">
            <p className="flex-1">
              {plural(overview.unusedImages, "image isn't", "images aren't")}{" "}
              shown by any newsletter ({formatBytes(overview.unusedImageBytes)}
              ), left by an upload that stopped partway or a page that changed.
            </p>
            <Button variant="ghost" onClick={() => void remove_unused()}>
              <Trash2Icon strokeWidth={1.5} size={16} aria-hidden />
              Delete them
            </Button>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h3 className="text-xl font-semibold">Upload</h3>
        {setup.can_upload ? (
          <NewsletterUploader on_finished={() => router.invalidate()} />
        ) : (
          <p className="border border-yellow-200 p-3 text-sm">
            File storage isn't configured yet, so newsletters can't be uploaded.
            Set {setup.missing_storage.join(", ")} on the server (see the
            README).
          </p>
        )}
      </section>

      {(unlinked.length > 0 || records.length > 0) && (
        <section className="flex flex-col gap-4">
          <h3 className="text-xl font-semibold">To link</h3>
          <p className="-mt-2 text-sm text-neutral-300">
            A copy whose page doesn't name the campaign of any newsletter record
            isn't linked to one, and the API's newsletters don't link to it.
            Open it to pick its record.
          </p>
          {unlinked.length > 0 && (
            <div className="flex flex-col gap-2">
              <h4 className="font-medium">
                {plural(unlinked.length, "copy", "copies")} without a record
              </h4>
              <ul className="flex flex-col gap-2">
                {unlinked.map((copy) => (
                  <CopyRow key={copy.id} copy={copy} />
                ))}
              </ul>
            </div>
          )}
          {records.length > 0 && (
            <div className="flex flex-col gap-2">
              <h4 className="font-medium">
                {plural(records.length, "record", "records")} without a copy
              </h4>
              <ul className="flex flex-col gap-2">
                {records.map((record) => (
                  <li
                    key={record.url}
                    className="flex flex-col gap-1 border border-neutral-700 p-2"
                  >
                    <p className="font-medium">{formatSentOn(record.sentOn)}</p>
                    {record.headlines && record.headlines.length > 0 && (
                      <p className="text-sm text-neutral-300">
                        {record.headlines.join(" · ")}
                      </p>
                    )}
                    <a
                      href={record.url}
                      target="_blank"
                      rel="noreferrer"
                      className={`truncate text-sm ${LINK_CLASSES}`}
                    >
                      {record.url}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className="flex flex-col gap-4">
        <h3 className="text-xl font-semibold">Copies</h3>
        {copies.length === 0 ? (
          <p className="text-neutral-300 italic">No newsletters yet</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {copies.map((copy) => (
              <CopyRow key={copy.id} copy={copy} />
            ))}
          </ul>
        )}
      </section>
    </Main>
  );
}

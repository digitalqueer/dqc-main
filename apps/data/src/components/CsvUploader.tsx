import Button from "@dqc/ui/Button";
import { cn } from "@dqc/ui/utils";
import { useServerFn } from "@tanstack/react-start";
import { FileUpIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  CSV_ACCEPT,
  formatBytes,
  IMPORT_MAX_BYTES,
  uploadProblem,
} from "@/lib/imports";
import {
  cancelImportUpload,
  completeImportUpload,
  createImportUpload,
} from "@/server/functions/imports.functions";

interface Upload {
  key: number;
  file: File;
  status: "waiting" | "uploading" | "checking" | "error";
  /** 0 to 1, while uploading. */
  progress: number;
  error?: string;
}

/**
 * PUTs the file to its presigned URL. XHR rather than fetch, for upload
 * progress. Content-Type must match what the URL was signed for.
 */
function putFile(
  url: string,
  file: File,
  content_type: string,
  on_progress: (progress: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", content_type);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) on_progress(event.loaded / event.total);
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(
            new Error(`Storage refused the file (HTTP ${request.status}).`),
          );
    // A CORS rejection looks like a network error to the page.
    request.onerror = () =>
      reject(
        new Error(
          "Couldn't reach storage. If this keeps happening, check the bucket's CORS settings.",
        ),
      );
    request.send(file);
  });
}

function statusLabel(upload: Upload) {
  switch (upload.status) {
    case "waiting":
      return "Waiting";
    case "uploading":
      return `${Math.round(upload.progress * 100)}%`;
    case "checking":
      return "Checking…";
    case "error":
      return "Failed";
  }
}

interface CsvUploaderProps {
  disabled?: boolean;
  /** Called after each file is uploaded and checked. */
  on_uploaded: (file: { id: string; name: string }) => Promise<void>;
}

/**
 * Pick or drop CSV files to upload, one after another. Files go straight
 * from the browser to the bucket; the server hands out the URLs, then checks
 * that each file is CSV it can read (and discards it, saying why, if not).
 */
export function CsvUploader({ disabled, on_uploaded }: CsvUploaderProps) {
  const create_upload = useServerFn(createImportUpload);
  const complete_upload = useServerFn(completeImportUpload);
  const cancel_upload = useServerFn(cancelImportUpload);
  const [uploads, set_uploads] = useState<Upload[]>([]);
  const [is_dragging, set_is_dragging] = useState(false);
  const next_key = useRef(0);
  const queue = useRef<Upload[]>([]);
  const is_running = useRef(false);
  // Uploads outlive the render that started them; always use the latest.
  const latest = useRef({
    create_upload,
    complete_upload,
    cancel_upload,
    on_uploaded,
  });
  useEffect(() => {
    latest.current = {
      create_upload,
      complete_upload,
      cancel_upload,
      on_uploaded,
    };
  });

  const patch = (key: number, changes: Partial<Upload>) =>
    set_uploads((list) =>
      list.map((upload) =>
        upload.key === key ? { ...upload, ...changes } : upload,
      ),
    );
  const dismiss = (key: number) =>
    set_uploads((list) => list.filter((upload) => upload.key !== key));

  const run = async (upload: Upload) => {
    const { create_upload, complete_upload, cancel_upload } = latest.current;
    let pending_id: string | null = null;
    let id: string;
    patch(upload.key, { status: "uploading", progress: 0 });
    try {
      const created = await create_upload({
        data: { fileName: upload.file.name, byteSize: upload.file.size },
      });
      pending_id = created.id;
      await putFile(
        created.upload_url,
        upload.file,
        created.content_type,
        (progress) => patch(upload.key, { progress }),
      );
      patch(upload.key, { status: "checking", progress: 1 });
      ({ id } = await complete_upload({ data: { id: created.id } }));
    } catch (error) {
      if (pending_id) {
        void cancel_upload({ data: { id: pending_id } }).catch(() => undefined);
      }
      patch(upload.key, {
        status: "error",
        error: error instanceof Error ? error.message : "The upload failed.",
      });
      return;
    }
    dismiss(upload.key);
    await latest.current.on_uploaded({ id, name: upload.file.name });
  };

  const drain = async () => {
    if (is_running.current) return;
    is_running.current = true;
    try {
      for (
        let next = queue.current.shift();
        next;
        next = queue.current.shift()
      ) {
        await run(next);
      }
    } finally {
      is_running.current = false;
    }
  };

  const add_files = (files: Iterable<File>) => {
    const added = [...files].map((file): Upload => {
      const problem = uploadProblem(file);
      return {
        key: next_key.current++,
        file,
        status: problem ? "error" : "waiting",
        progress: 0,
        error: problem ?? undefined,
      };
    });
    set_uploads((list) => [...list, ...added]);
    queue.current.push(
      ...added.filter((upload) => upload.status === "waiting"),
    );
    void drain();
  };

  const in_progress = uploads.filter((upload) => upload.status !== "error");
  const failed = uploads.length - in_progress.length;

  return (
    <div className="flex flex-col gap-2">
      <label
        onDragOver={(event) => {
          if (disabled) return;
          event.preventDefault();
          set_is_dragging(true);
        }}
        onDragLeave={() => set_is_dragging(false)}
        onDrop={(event) => {
          if (disabled) return;
          event.preventDefault();
          set_is_dragging(false);
          add_files(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 border border-dashed p-8 text-center transition-colors",
          "focus-within:outline focus-within:outline-offset-2 focus-within:outline-white",
          is_dragging ? "border-white bg-neutral-800" : "border-neutral-600",
          disabled
            ? "cursor-not-allowed opacity-60"
            : "cursor-pointer hover:border-white",
        )}
      >
        <FileUpIcon strokeWidth={1.5} size={24} aria-hidden />
        <span>
          <span className="font-medium underline">Choose CSV files</span> or
          drop them here
        </span>
        <span className="text-sm opacity-80">
          UTF-8, with a header row, up to {formatBytes(IMPORT_MAX_BYTES)} each
        </span>
        <input
          type="file"
          multiple
          accept={CSV_ACCEPT}
          disabled={disabled}
          className="sr-only"
          onChange={(event) => {
            add_files(event.currentTarget.files ?? []);
            // Lets the same file be picked again after a failure.
            event.currentTarget.value = "";
          }}
        />
      </label>

      {/* Announces progress; each file's row shows it visually. */}
      <p aria-live="polite" className="sr-only">
        {in_progress.length > 0 &&
          `Uploading ${in_progress.length} ${in_progress.length === 1 ? "file" : "files"}…`}
        {in_progress.length > 0 && failed > 0 && " "}
        {failed > 0 &&
          `${failed} ${failed === 1 ? "upload" : "uploads"} failed.`}
      </p>

      {uploads.length > 0 && (
        <ul className="flex flex-col gap-2">
          {uploads.map((upload) => (
            <li
              key={upload.key}
              className="flex items-center gap-4 border border-neutral-700 p-2"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="truncate text-sm">
                  <span className="font-medium">{upload.file.name}</span>{" "}
                  <span className="opacity-80">
                    {formatBytes(upload.file.size)}
                  </span>
                </p>
                {upload.status === "error" ? (
                  <p className="text-sm text-rose-300">{upload.error}</p>
                ) : (
                  <div
                    role="progressbar"
                    aria-label={`Uploading ${upload.file.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(upload.progress * 100)}
                    className="h-1 w-full bg-neutral-700"
                  >
                    <div
                      className="h-full bg-white transition-[width]"
                      style={{ width: `${upload.progress * 100}%` }}
                    />
                  </div>
                )}
              </div>
              <span aria-hidden className="text-sm tabular-nums opacity-80">
                {statusLabel(upload)}
              </span>
              {upload.status === "error" && (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Dismiss ${upload.file.name}`}
                  title="Dismiss"
                  onClick={() => dismiss(upload.key)}
                >
                  <XIcon strokeWidth={1.5} size={16} aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

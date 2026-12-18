import { useConfirm } from "@dqc/ui/AlertDialog";
import Button from "@dqc/ui/Button";
import Link from "@dqc/ui/Link";
import { LocalTime } from "@dqc/ui/LocalTime";
import Main from "@dqc/ui/Main";
import { useToast } from "@dqc/ui/Toast";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2Icon } from "lucide-react";
import { CsvUploader } from "@/components/CsvUploader";
import { pageTitle } from "@/lib/app";
import { formatBytes } from "@/lib/imports";
import {
  deleteImportFile,
  getImports,
} from "@/server/functions/imports.functions";

export const Route = createFileRoute("/_authenticated/dashboard/imports/")({
  loader: () => getImports(),
  head: () => ({ meta: [{ title: pageTitle("Imports") }] }),
  component: RouteComponent,
});

type FileItem = Awaited<ReturnType<typeof getImports>>["files"][number];

const NUMBER = new Intl.NumberFormat("en-US");
const plural = (count: number, one: string, many: string) =>
  `${NUMBER.format(count)} ${count === 1 ? one : many}`;

function RouteComponent() {
  const { files, setup } = Route.useLoaderData();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const delete_file = useServerFn(deleteImportFile);

  const remove = async (file: FileItem) => {
    const confirmed = await confirm({
      title: `Delete ${file.fileName}?`,
      description:
        "It's deleted from storage. What it imported stays, and its imports stay in the log.",
      confirm_label: "Delete file",
      is_destructive: true,
    });
    if (!confirmed) return;
    try {
      await delete_file({ data: { id: file.id } });
      toast.success({ title: `Deleted ${file.fileName}` });
    } catch (error) {
      toast.danger({
        title: `Couldn't delete ${file.fileName}`,
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      await router.invalidate();
    }
  };

  return (
    <Main>
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold">Imports</h2>
        <p className="-mt-2 text-sm text-neutral-300">
          Upload a CSV file, then import it into the data platform: pick where
          it goes and which of its columns fills each field. A check shows what
          an import would change before anything is written.
        </p>
        {setup.can_upload ? (
          <CsvUploader
            on_uploaded={async (file) => {
              toast.success({ title: `Uploaded ${file.name}` });
              await router.invalidate();
            }}
          />
        ) : (
          <p className="border border-yellow-200 p-3 text-sm">
            File storage isn't configured yet, so files can't be uploaded. Set{" "}
            {setup.missing_storage.join(", ")} on the server (see the README).
          </p>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h3 className="text-xl font-semibold">Files</h3>
        {files.length === 0 ? (
          <p className="text-neutral-300 italic">No files yet</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {files.map((file) => (
              <li
                key={file.id}
                className="flex items-center gap-4 border border-neutral-700 p-2"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="truncate font-medium">{file.fileName}</p>
                  <p className="text-sm text-neutral-300">
                    {plural(file.rowCount, "row", "rows")},{" "}
                    {plural(file.columnCount, "column", "columns")},{" "}
                    {formatBytes(file.byteSize)} · Uploaded by{" "}
                    {file.uploadedBy ?? "someone who's since left"}{" "}
                    <LocalTime date={file.createdAt} />
                  </p>
                </div>
                <Link
                  to="/dashboard/imports/$fileId"
                  params={{ fileId: file.id }}
                  aria-label={`Import ${file.fileName}`}
                >
                  Import…
                </Link>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${file.fileName}`}
                  title="Delete"
                  onClick={() => void remove(file)}
                >
                  <Trash2Icon strokeWidth={1.5} size={16} aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Main>
  );
}

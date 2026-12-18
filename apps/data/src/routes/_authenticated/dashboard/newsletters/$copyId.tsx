import { useConfirm } from "@dqc/ui/AlertDialog";
import { Form } from "@dqc/ui/Form";
import { useAppForm } from "@dqc/ui/form";
import { LocalTime } from "@dqc/ui/LocalTime";
import Main from "@dqc/ui/Main";
import { useToast } from "@dqc/ui/Toast";
import {
  createFileRoute,
  notFound,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLinkIcon } from "lucide-react";
import type { ReactNode } from "react";
import * as z from "zod";
import { pageTitle } from "@/lib/app";
import { formatBytes } from "@/lib/imports";
import {
  formatSentOn,
  NEWSLETTER_ARCHIVE_PATH,
  newsletterCopyIdSchema,
  newsletterCopyUpdateSchema,
  newsletterPath,
} from "@/lib/newsletters";
import {
  deleteNewsletterCopy,
  getNewsletterCopy,
  updateNewsletterCopy,
} from "@/server/functions/newsletters.functions";

export const Route = createFileRoute(
  "/_authenticated/dashboard/newsletters/$copyId",
)({
  staticData: { breadcrumb: Breadcrumb },
  loader: ({ params }) => {
    if (!newsletterCopyIdSchema.safeParse({ id: params.copyId }).success) {
      throw notFound();
    }
    return getNewsletterCopy({ data: { id: params.copyId } });
  },
  head: ({ loaderData }) => ({
    meta: [{ title: pageTitle(loaderData?.copy.title ?? "Newsletter") }],
  }),
  component: RouteComponent,
});

function Breadcrumb(): string {
  return Route.useLoaderData().copy.title;
}

/** The form's values: the record is its link, or "" for none. */
const detailsSchema = newsletterCopyUpdateSchema
  .omit({ id: true, newsletterUrl: true })
  .extend({ record: z.string() });
type Details = z.infer<typeof detailsSchema>;

const NUMBER = new Intl.NumberFormat("en-US");
const plural = (count: number, one: string, many: string) =>
  `${NUMBER.format(count)} ${count === 1 ? one : many}`;

const LINK_CLASSES =
  "underline hover:text-white focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-neutral-300">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

function RouteComponent() {
  const { copy, records } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const update = useServerFn(updateNewsletterCopy);
  const remove = useServerFn(deleteNewsletterCopy);

  const defaults: Details = {
    title: copy.title,
    sentOn: copy.sentOn,
    slug: copy.slug,
    record: copy.newsletterUrl ?? "",
  };
  const form = useAppForm({
    defaultValues: defaults,
    validators: { onChange: detailsSchema },
    onSubmit: async ({ value }) => {
      try {
        await update({
          data: {
            id: copy.id,
            title: value.title,
            sentOn: value.sentOn,
            slug: value.slug,
            newsletterUrl: value.record || null,
          },
        });
        toast.success({ title: "Saved" });
        await router.invalidate();
      } catch (error) {
        toast.danger({
          title: "Couldn't save",
          description: error instanceof Error ? error.message : undefined,
        });
      }
    },
  });

  const record_options = [
    { value: "", label: "None" },
    ...records.map((record) => ({
      value: record.url,
      label: `${formatSentOn(record.sentOn)}${record.headlines?.[0] ? ` · ${record.headlines[0]}` : ""}`,
    })),
  ];

  const delete_copy = async () => {
    const confirmed = await confirm({
      title: `Delete ${copy.title}?`,
      description:
        "Its page leaves the archive, along with any image no other newsletter shows. Uploading the page again adds it back.",
      confirm_label: "Delete newsletter",
      is_destructive: true,
    });
    if (!confirmed) return;
    try {
      await remove({ data: { id: copy.id } });
      toast.success({ title: `Deleted ${copy.title}` });
      await navigate({ to: "/dashboard/newsletters" });
    } catch (error) {
      toast.danger({
        title: `Couldn't delete ${copy.title}`,
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const public_path = newsletterPath(copy.slug);

  return (
    <Main>
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-semibold">{copy.title}</h2>
          <a
            href={public_path}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex items-center gap-1 self-start text-sm ${LINK_CLASSES}`}
          >
            {public_path}
            <ExternalLinkIcon strokeWidth={1.5} size={14} aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
        <dl className="grid gap-3 border border-neutral-700 p-3 sm:grid-cols-2">
          <Fact label="Uploaded from">{copy.fileName}</Fact>
          <Fact label="Size">
            {formatBytes(copy.byteSize)}, with{" "}
            {plural(copy.imageCount, "image", "images")}
          </Fact>
          <Fact label="On Mailchimp">
            {copy.mailchimpUrl ? (
              <a
                href={copy.mailchimpUrl}
                target="_blank"
                rel="noreferrer"
                className={LINK_CLASSES}
              >
                {copy.mailchimpUrl}
              </a>
            ) : (
              "Not named on the page"
            )}{" "}
            <span className="text-sm text-neutral-300">
              (campaign {copy.campaignId})
            </span>
          </Fact>
          <Fact label="Last uploaded">
            By {copy.uploadedBy ?? "someone who's since left"}{" "}
            <LocalTime date={copy.updatedAt} />
          </Fact>
          {copy.missingImages.length > 0 && (
            <div className="sm:col-span-2">
              <Fact label="Missing images">
                <p className="text-sm">
                  The page points to{" "}
                  {plural(copy.missingImages.length, "image", "images")} that
                  wasn't uploaded with it, so it shows without them. Upload the
                  page again with the images to add them.
                </p>
                <ul className="mt-1 list-disc pl-5 text-sm text-neutral-300">
                  {copy.missingImages.map((path) => (
                    <li key={path} className="break-all">
                      {path}
                    </li>
                  ))}
                </ul>
              </Fact>
            </div>
          )}
        </dl>
      </section>

      <section className="flex flex-col gap-4">
        <h3 className="text-xl font-semibold">Details</h3>
        <form.AppForm>
          <Form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              form.handleSubmit();
            }}
          >
            <div className="flex flex-col gap-2 pb-4">
              <form.AppField name="title">
                {(field) => <field.TextField label="Title" />}
              </form.AppField>
              <form.AppField name="sentOn">
                {(field) => (
                  <field.TextField
                    label="Sent"
                    type="date"
                    description="Shown at the top of the page and in the archive's list."
                  />
                )}
              </form.AppField>
              <form.AppField name="slug">
                {(field) => (
                  <field.TextField
                    label="Address"
                    description={`Where it's read: ${NEWSLETTER_ARCHIVE_PATH}/… Changing it breaks links to the old address.`}
                    autoComplete="off"
                  />
                )}
              </form.AppField>
              <form.AppField name="record">
                {(field) => (
                  <field.SelectField
                    label="Newsletter record"
                    options={record_options}
                  />
                )}
              </form.AppField>
            </div>
            <form.FormActions
              submit_label="Save"
              on_cancel={() => form.reset(defaults)}
              on_delete={delete_copy}
            />
          </Form>
        </form.AppForm>
      </section>

      <section className="flex flex-col gap-4">
        <h3 className="text-xl font-semibold">Preview</h3>
        <iframe
          // The query keeps the browser from showing a cached version.
          src={`${public_path}?v=${copy.updatedAt.getTime()}`}
          title={`${copy.title}, as readers see it`}
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          loading="lazy"
          className="h-[80vh] w-full border border-neutral-700 bg-white"
        />
      </section>
    </Main>
  );
}

import { Link as TanstackLink } from "@tanstack/react-router";
import { ArrowRightIcon } from "lucide-react";
import Link from "@/components/_ui/Link";
import type { PageBlockOf, PageData } from "@/lib/pages";

/**
 * The first few active projects, in the order set on the admin Projects page,
 * under a heading that links to /projects. A project without a published page
 * links to /projects instead.
 */
export function ProjectListBlock({
  block,
  data,
}: {
  block: PageBlockOf<"project_list">;
  data: PageData;
}) {
  return (
    <>
      <h3>
        <TanstackLink to="/projects" className="no-underline">
          {block.heading.trim()}
        </TanstackLink>
      </h3>

      {data.projects.slice(0, block.limit).map((project) => (
        <div
          key={project.id}
          className="mt-6 mb-2 flex items-center justify-between gap-2"
        >
          <h4 className="m-0! inline-block font-bold">
            {project.hasPublishedPage ? (
              <TanstackLink
                to="/projects/$slug"
                params={{ slug: project.id }}
                className="rounded-none no-underline"
              >
                {project.name}
              </TanstackLink>
            ) : (
              project.name
            )}
          </h4>

          <Link
            to={project.hasPublishedPage ? "/projects/$slug" : "/projects"}
            params={{ slug: project.id }}
            className="m-0!"
          >
            <span>View Project</span>
            <ArrowRightIcon strokeWidth={1.5} className="size-4" aria-hidden />
          </Link>
        </div>
      ))}
    </>
  );
}

import type { ComponentProps } from "react";
import { cn } from "./utils";

export default function Prose({
  className,
  children,
  ...props
}: ComponentProps<"section">) {
  return (
    <section
      className={cn("prose prose-neutral prose-invert max-w-none", className)}
      {...props}
    >
      {children}
    </section>
  );
}

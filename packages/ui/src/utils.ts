import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export type Prettify<T> = {
  [K in keyof T]: T[K];
} & {};

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** A path without its trailing slash (except the root's). */
export function withoutTrailingSlash(path: string) {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

export function closeDialog(id: string) {
  const element = document.querySelector<HTMLDialogElement>(`dialog#${id}`);
  if (element) element.requestClose();
}

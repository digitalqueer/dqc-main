import datatype_font from "@dqc/ui/fonts/datatype/Datatype.woff2?url";

/**
 * A head link that fetches the Datatype font (the charts') with the page,
 * rather than once its styles are read: charts stay blank until it's in.
 */
export const datatypeFontPreload = {
  rel: "preload",
  href: datatype_font,
  as: "font",
  type: "font/woff2",
  crossOrigin: "anonymous",
} as const;

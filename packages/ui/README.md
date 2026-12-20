# @dqc/ui

DQC's look, shared by every app. It holds the components (buttons, dialogs, toasts, menus, layout, form fields), the TanStack Form hook the forms are built with, the base stylesheet (Tailwind, the typography plugin, the theme), the Nudica fonts, charts drawn with the Datatype font, and the table the data platform's datasets are shown in.

## Using it in an app

1. **Depend on it** with `"@dqc/ui": "workspace:*"`. Also add its peers from the catalog: `react`, `react-dom`, `@tanstack/react-router`, `@tanstack/react-form-start` and `tailwindcss`. The app needs Tailwind's Vite plugin, `@tailwindcss/vite`, too.
2. **Import the stylesheet first** in the app's own CSS, then add the app's rules:

   ```css
   @import "@dqc/ui/styles.css";

   .app-only-rule { … }
   ```

   The stylesheet brings in Tailwind, the typography plugin, the fonts (Datatype's included) and the theme. It also tells Tailwind to scan this package's components, so their classes are generated. Tailwind finds the app's own files from the app.

3. **Import components by file name**, as in `import Button from "@dqc/ui/Button";` or `import Dialog from "@dqc/ui/Dialog";`.

## What it exports

| Import                   | What it is                                                                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@dqc/ui/<Component>`    | One component per file in `src/`: `Button`, `Link`, `Dialog`, `AlertDialog`, `Toast`, `Dropdown`, `Main`, `Breadcrumbs`, `Turnstile` and more              |
| `@dqc/ui/form`           | `useAppForm` and `withForm`, with the field components (`TextField`, `TextAreaField`, `SelectField`) and `Form`, `FormActions`                             |
| `@dqc/ui/useFormFieldId` | A field's element id, unique within its form (`{formId}__{name}`)                                                                                          |
| `@dqc/ui/utils`          | `cn` (class names, merged by tailwind-merge), `closeDialog`, `withoutTrailingSlash` and the `Prettify` type                                                |
| `@dqc/ui/styles.css`     | The base stylesheet (see above)                                                                                                                            |
| `@dqc/ui/Datatype`       | Charts drawn with the Datatype font: `DatatypeSparkline` and `DatatypeBarChart`, and the `datatypeLevel` and `niceCeiling` helpers (see [Charts](#charts)) |
| `@dqc/ui/DatasetTable`   | A page of a dataset's rows as a table, how its cells read (`formatCell`, `formatDate`), and `UpdatedDate` (see [Dataset tables](#dataset-tables))          |
| `@dqc/ui/fonts/<file>`   | The font files. The site's share cards import a Nudica one with `?base64` to draw text on the server, and its dashboard preloads `datatype/Datatype.woff2` |

`Turnstile` is Cloudflare's check that a visitor is human, for public forms: the site's contact form and the sign-in page's email form. Give it the site key and the form's `action`. It hands each token to `on_token`, and `reset()` on its `ref` asks for a new one, which a form needs after each send, since a token works once.

`Main` shows the page's breadcrumbs. A route sets its crumb in `staticData.breadcrumb`, and [`Breadcrumbs.tsx`](src/Breadcrumbs.tsx) adds those options to TanStack Router's types. Any app that imports it gets them.

## Dataset tables

[`DatasetTable.tsx`](src/DatasetTable.tsx) shows rows from DQC's data platform, typed by [`@dqc/data-contract`](../data-contract/README.md): the site's Table blocks, and the data platform's own dataset pages. `DatasetTable` renders the `columns` and `rows` it's given, and the page around it does the paging: the site's blocks load pages with server functions, and the data platform's pages are links (`?page=`). It's styled by the typography plugin, so render it inside `<Prose>`.

- **Cells** (`formatCell`): dates read as "Mar 4, 2024" (`formatDate`, in UTC, so the server and the browser agree), lists are joined with commas, numbers get separators, http and https links show their host and path and open in a new tab, and no value is a dash ("None" to screen readers).
- **Long text** (over 120 characters, e.g. a bill's summary) is cut to three lines, with Show more for the rest; screen readers read all of it. A new `page` starts its rows over, closed again.
- **Widths:** short values stay on one line, and longer text wraps no narrower than 14rem (20rem for long text), so a narrow screen scrolls the table sideways rather than squeezing every column. The table scrolls in its own focusable region, and the page doesn't.
- **Screen readers** get a caption (e.g. "Bills, page 2 of 8") and each row's first cell as its header. `is_loading` dims the table and marks it busy while the next page loads.
- **`UpdatedDate`** shows a dataset's `updatedAt` as a date in the reader's time zone (in UTC until the page hydrates).

## Charts

[Datatype](https://github.com/franktisellano/datatype) is a font whose ligatures draw charts: `{b:40}` is a bar 40% of full height, `{l:10,40,25}` a line through those points, `{p:30}` a pie. Values are whole numbers from 0 to 100; anything else is printed as typed. [`Datatype.tsx`](src/Datatype.tsx) turns figures into that text:

- **`DatatypeSparkline`** draws a line through `values`, for a trend beside a figure. It has no axes. Values are oldest first; a `null` (no value that day) is crossed by a straight line from the value before to the value after, and nulls at either end start the line later or end it sooner.
- **`DatatypeBarChart`** draws a bar per datum on a scale from zero to a round number (`niceCeiling`), with a dashed line at the top labeled with it. Hovering a bar, or focusing the chart and using the arrow keys, shows its figure; **Show the numbers** opens them all as a table.

Both fill their container's width. A chart's height is its font size and the font's width axis (`font-stretch`, 50% to 150%) sets how wide each bar or step is, so each picks a width-axis setting for its shape and then the font size that fits the container (`.datatype-fit` in [`datatype.css`](src/datatype.css), with container query units). A bar chart in a container narrower than 30rem draws taller bars where its bar count allows. The sizes they use were measured from Datatype 1.3.0; a new version of the font may need them measured again. Browsers keep `font-stretch` in quarter percents, so the charts only pick quarter-percent settings: worked out for 55.1% but drawn at 55%, a line's pieces wouldn't meet.

`{l:…}` takes at most 20 points, so a longer line is drawn in pieces. The pieces overlap by one step and each is cut off halfway along it, so where they meet you see one straight step rather than two line ends.

They take their color from the text: `text-chart` (the theme's `--color-chart`, a blue) for a chart's one series, and `text-chart-highlight` for the bar under the pointer. The `datatype` utility class sets text in the font with the ligatures on, so any element can draw one.

The font is [`fonts/datatype/Datatype.woff2`](fonts/datatype), version 1.3.0, under the SIL Open Font License ([`OFL.txt`](fonts/datatype/OFL.txt); its letters come from IBM Plex Mono, see [`NOTICE.txt`](fonts/datatype/NOTICE.txt)). It's `font-display: block`, so a chart stays blank while the font loads rather than showing its text.

## How it's built

It isn't built. `exports` points at the TypeScript and CSS source, and each app's Vite build compiles the package along with the app's own files. There's no `dist` folder to keep in step. `pnpm typecheck` checks the package on its own.

The fonts are referenced from [`nudica.css`](src/nudica.css) and [`datatype.css`](src/datatype.css) by relative paths. An app's build copies them into its `/assets/` folder with hashed names, and they're served with long-lived cache headers.

The form hook's file is called `formHook.ts`, not `form.ts`, because `Form.tsx` sits beside it. macOS's file system ignores case, so the two names would collide.

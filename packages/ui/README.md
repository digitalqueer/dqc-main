# @dqc/ui

DQC's look, shared by every app. It holds the components (buttons, dialogs, toasts, menus, layout, form fields), the TanStack Form hook the forms are built with, the base stylesheet (Tailwind, the typography plugin, the theme) and the Nudica fonts.

## Using it in an app

1. **Depend on it** with `"@dqc/ui": "workspace:*"`. Also add its peers from the catalog: `react`, `react-dom`, `@tanstack/react-router`, `@tanstack/react-form-start` and `tailwindcss`. The app needs Tailwind's Vite plugin, `@tailwindcss/vite`, too.
2. **Import the stylesheet first** in the app's own CSS, then add the app's rules:

   ```css
   @import "@dqc/ui/styles.css";

   .app-only-rule { … }
   ```

   The stylesheet brings in Tailwind, the typography plugin, the fonts and the theme. It also tells Tailwind to scan this package's components, so their classes are generated. Tailwind finds the app's own files from the app.

3. **Import components by file name**, as in `import Button from "@dqc/ui/Button";` or `import Dialog from "@dqc/ui/Dialog";`.

## What it exports

| Import                   | What it is                                                                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `@dqc/ui/<Component>`    | One component per file in `src/`: `Button`, `Link`, `Dialog`, `AlertDialog`, `Toast`, `Dropdown`, `Main`, `Breadcrumbs`, `Turnstile` and more |
| `@dqc/ui/form`           | `useAppForm` and `withForm`, with the field components (`TextField`, `TextAreaField`, `SelectField`) and `Form`, `FormActions`                |
| `@dqc/ui/useFormFieldId` | A field's element id, unique within its form (`{formId}__{name}`)                                                                             |
| `@dqc/ui/utils`          | `cn` (class names, merged by tailwind-merge), `closeDialog`, `withoutTrailingSlash` and the `Prettify` type                                   |
| `@dqc/ui/styles.css`     | The base stylesheet (see above)                                                                                                               |
| `@dqc/ui/fonts/<file>`   | The Nudica font files. The site's share cards import one with `?base64` to draw text on the server                                            |

`Turnstile` is Cloudflare's check that a visitor is human, for public forms: the site's contact form and the sign-in page's email form. Give it the site key and the form's `action`. It hands each token to `on_token`, and `reset()` on its `ref` asks for a new one, which a form needs after each send, since a token works once.

`Main` shows the page's breadcrumbs. A route sets its crumb in `staticData.breadcrumb`, and [`Breadcrumbs.tsx`](src/Breadcrumbs.tsx) adds those options to TanStack Router's types. Any app that imports it gets them.

## How it's built

It isn't built. `exports` points at the TypeScript and CSS source, and each app's Vite build compiles the package along with the app's own files. There's no `dist` folder to keep in step. `pnpm typecheck` checks the package on its own.

The fonts are referenced from [`nudica.css`](src/nudica.css) by relative paths. An app's build copies them into its `/assets/` folder with hashed names, and they're served with long-lived cache headers.

The form hook's file is called `formHook.ts`, not `form.ts`, because `Form.tsx` sits beside it. macOS's file system ignores case, so the two names would collide.

// Client-safe: what the API keys page sends to the server, and the choices it
// offers.
import * as z from "zod";

/** The longest a key's name can be (the plugin's maximumNameLength). */
export const API_KEY_NAME_MAX_LENGTH = 60;

/** How long a new key lasts, in days, or "never". */
export const API_KEY_EXPIRIES = ["never", "30", "90", "365"] as const;

export const API_KEY_EXPIRY_LABELS: Record<
  (typeof API_KEY_EXPIRIES)[number],
  string
> = {
  never: "Never",
  "30": "In 30 days",
  "90": "In 90 days",
  "365": "In a year",
};

export const newApiKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter what the key is for")
    .max(
      API_KEY_NAME_MAX_LENGTH,
      `Keep it under ${API_KEY_NAME_MAX_LENGTH} characters`,
    ),
  expires: z.enum(API_KEY_EXPIRIES),
});
export type NewApiKeyInput = z.input<typeof newApiKeySchema>;

export const apiKeyIdSchema = z.object({ id: z.string().min(1).max(64) });

import { z } from "zod";

/**
 * Centralized, validated access to environment variables.
 *
 * OAuth credentials are optional so the app can boot for the search/lookup
 * endpoints without GitHub configured; Auth.js itself reads AUTH_* directly.
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  // Optional direct (unpooled) connection used only by Prisma migrations
  // (see prisma.config.ts). Not used by the app runtime.
  DIRECT_URL: z.string().optional(),
  AUTH_SECRET: z.string().min(1).optional(),
  AUTH_GITHUB_ID: z.string().optional(),
  AUTH_GITHUB_SECRET: z.string().optional(),
  MUSICBRAINZ_CONTACT: z
    .string()
    .min(1, "MUSICBRAINZ_CONTACT is required (email or URL for the User-Agent)"),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
    .join("\n");
  throw new Error(`Invalid environment variables:\n${issues}`);
}

export const env = parsed.data;

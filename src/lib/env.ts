import { z } from "zod";

/** Thrown when required environment variables are missing or malformed. Carries names only, never values. */
export class EnvError extends Error {
  readonly variables: readonly string[];

  constructor(variables: readonly string[]) {
    super(`Missing or invalid environment variables: ${variables.join(", ")}`);
    this.name = "EnvError";
    this.variables = variables;
  }
}

type Source = Readonly<Record<string, string | undefined>>;

function parse<T extends z.ZodType>(schema: T, source: Source): z.output<T> {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const names = new Set(result.error.issues.map((issue) => String(issue.path[0] ?? "unknown")));
  throw new EnvError([...names]);
}

const PASSPHRASE_MIN_LENGTH = 8;

const authSchema = z
  .object({
    BOARD_PASSPHRASE: z.string().min(PASSPHRASE_MIN_LENGTH),
    SESSION_SECRET: z.string().min(32),
  })
  .transform((env) => ({ passphrase: env.BOARD_PASSPHRASE, sessionSecret: env.SESSION_SECRET }));

const dbSchema = z
  .object({ DATABASE_URL: z.string().min(1) })
  .transform((env) => ({ databaseUrl: env.DATABASE_URL }));

const serviceAccountSchema = z.object({
  client_email: z.string().min(1),
  private_key: z.string().min(1),
});

/** One id, or several separated by commas. Blanks and repeats are dropped. */
const calendarIdsSchema = z
  .string()
  .transform((text) => [...new Set(text.split(",").map((id) => id.trim()).filter((id) => id !== ""))])
  .refine((ids) => ids.length > 0);

const googleSchema = z
  .object({
    GOOGLE_SERVICE_ACCOUNT_KEY: z.string().transform((text, ctx) => {
      try {
        return serviceAccountSchema.parse(JSON.parse(text));
      } catch {
        ctx.addIssue({ code: "custom", message: "not a service account key" });
        return z.NEVER;
      }
    }),
    GOOGLE_CALENDAR_ID: calendarIdsSchema,
  })
  .transform((env) => ({ serviceAccount: env.GOOGLE_SERVICE_ACCOUNT_KEY, calendarIds: env.GOOGLE_CALENDAR_ID }));

export type AuthEnv = z.output<typeof authSchema>;
export type DbEnv = z.output<typeof dbSchema>;
export type GoogleEnv = z.output<typeof googleSchema>;

/** Each group is parsed on its own so a missing calendar key cannot break unlocking or saving presses. */
export const loadAuthEnv = (source: Source = process.env): AuthEnv => parse(authSchema, source);
export const loadDbEnv = (source: Source = process.env): DbEnv => parse(dbSchema, source);
export const loadGoogleEnv = (source: Source = process.env): GoogleEnv => parse(googleSchema, source);

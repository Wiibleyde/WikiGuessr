import { z } from "zod";

const optional = z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(1).optional(),
);

const envSchema = z
    .object({
        NODE_ENV: z
            .enum(["development", "test", "production"])
            .default("development"),
        PORT: z.coerce.number().int().min(1).max(65535).default(3001),
        DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
        APP_URL: z.url(),
        BETTER_AUTH_URL: z.url(),
        BETTER_AUTH_SECRET: z.string().min(32),
        DISCORD_CLIENT_ID: optional,
        DISCORD_CLIENT_SECRET: optional,
        GAME_TIMEZONE: z.string().default("Europe/Paris"),
        EMBEDDINGS_PATH: z.string().default("data/fr-embeddings.bin"),
        VAPID_PUBLIC_KEY: optional,
        VAPID_PRIVATE_KEY: optional,
        VAPID_SUBJECT: z
            .string()
            .regex(/^(mailto:|https:\/\/)/, "mailto: or https:// URL expected")
            .default("mailto:nathan@bonnell.fr"),
        REMINDER_TIME: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM expected")
            .default("09:00"),
    })
    .superRefine((env, ctx) => {
        const hasId = env.DISCORD_CLIENT_ID !== undefined;
        const hasSecret = env.DISCORD_CLIENT_SECRET !== undefined;
        if (hasId !== hasSecret) {
            ctx.addIssue({
                code: "custom",
                path: [hasId ? "DISCORD_CLIENT_SECRET" : "DISCORD_CLIENT_ID"],
                message:
                    "set both DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET, or neither",
            });
        } else if (!hasId && env.NODE_ENV === "production") {
            ctx.addIssue({
                code: "custom",
                path: ["DISCORD_CLIENT_ID"],
                message: "Discord sign-in is required in production",
            });
        }
        const hasPublic = env.VAPID_PUBLIC_KEY !== undefined;
        const hasPrivate = env.VAPID_PRIVATE_KEY !== undefined;
        if (hasPublic !== hasPrivate) {
            ctx.addIssue({
                code: "custom",
                path: [hasPublic ? "VAPID_PRIVATE_KEY" : "VAPID_PUBLIC_KEY"],
                message:
                    "set both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, or neither",
            });
        }
    });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
    const result = envSchema.safeParse(source);
    if (result.success) return result.data;
    const problems = result.error.issues
        .map(
            (issue) =>
                `  ${issue.path.join(".") || "(root)"}: ${issue.message}`,
        )
        .join("\n");
    throw new Error(
        `Invalid API environment, see apps/api/.env.example:\n${problems}`,
    );
}

let cached: Env | undefined;

export function getEnv(): Env {
    cached ??= parseEnv(process.env);
    return cached;
}

import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { username } from "better-auth/plugins/username";
import { db } from "@/infrastructure/database";
function createAuth() { return betterAuth({
  appName: "Chico Boy Barber Supply",
  database: prismaAdapter(db, { provider: "postgresql" }),
  plugins: [username({ displayUsername: false })],
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 6, maxPasswordLength: 128 },
  session: { expiresIn: 60 * 60 * 8, updateAge: 60 * 60, cookieCache: { enabled: false } },
  rateLimit: { enabled: true, storage: "database", window: 60, max: 30,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-in/username": { window: 60, max: 5 },
    } },
  user: { additionalFields: { active: { type: "boolean", defaultValue: true, input: false } } },
  advanced: { useSecureCookies: process.env.NODE_ENV === "production" && process.env.LOCAL_DEVELOPMENT !== "1" },
}); }
let instance: ReturnType<typeof createAuth> | undefined;
export function getAuth() { return instance ??= createAuth(); }

import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    // Учётные записи создаёт только админ
    disableSignUp: true,
    minPasswordLength: 8,
  },
  user: {
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "EMPLOYEE" },
      locale: { type: "string", input: false, defaultValue: "ru" },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: { enabled: true, window: 60, max: 30 },
  databaseHooks: {
    session: {
      create: {
        // Уволенный сотрудник не может войти
        before: async (s) => {
          const [e] = await db
            .select({ isActive: schema.employee.isActive })
            .from(schema.employee)
            .where(eq(schema.employee.userId, s.userId));
          if (e && !e.isActive) return false;
        },
      },
    },
  },
  plugins: [username(), nextCookies()],
});

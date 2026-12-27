import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { passengerProfiles, passwordResets, sessions, users } from "@/db/schema";
import { audit, body, data, failure, run } from "@/lib/api";
import { createSession, destroySession, getCurrentUser, hashPassword, hashToken, HttpError, rateLimit, requireUser, safeUser, verifyPassword } from "@/lib/auth";

const credentials = z.object({ email: z.string().email().max(160).transform((v) => v.toLowerCase()), password: z.string().min(8).max(128) });
const registration = credentials.extend({ firstName: z.string().trim().min(2).max(60), lastName: z.string().trim().min(2).max(60), phone: z.string().trim().min(7).max(24) });
const passwordRule = z.string().min(8).max(128).regex(/[A-Z]/, "Include an uppercase letter.").regex(/[a-z]/, "Include a lowercase letter.").regex(/[0-9]/, "Include a number.");

type Context = { params: Promise<{ action: string }> };

export async function POST(request: Request, context: Context) {
  const { action } = await context.params;
  return run(async () => {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
    if (action === "register") {
      rateLimit(`register:${ip}`, 6, 300_000);
      const input = registration.extend({ password: passwordRule }).parse(await request.json());
      const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
      if (existing.length) throw new HttpError(409, "ACCOUNT_EXISTS", "An account already uses this email address.");
      const created = await db.transaction(async (tx) => {
        const { password, ...account } = input;
        const rows = await tx.insert(users).values({ ...account, passwordHash: await hashPassword(password), role: "PASSENGER" }).returning();
        await tx.insert(passengerProfiles).values({ userId: rows[0].id });
        return rows[0];
      });
      await createSession(created.id, request);
      await audit(created.id, "REGISTER", "USER", created.id, undefined, request);
      return data({ user: safeUser(created) }, 201);
    }
    if (action === "login") {
      const input = credentials.parse(await request.json());
      rateLimit(`login:${ip}:${input.email}`, 8, 300_000);
      const found = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
      const user = found[0];
      if (!user || !(await verifyPassword(input.password, user.passwordHash))) throw new HttpError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
      if (user.status !== "ACTIVE") throw new HttpError(403, "ACCOUNT_INACTIVE", "This account is not active. Contact STTS administration.");
      await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
      await createSession(user.id, request);
      await audit(user.id, "LOGIN", "SESSION", undefined, undefined, request);
      return data({ user: safeUser(user) });
    }
    if (action === "logout") {
      const user = await getCurrentUser();
      await destroySession();
      if (user) await audit(user.id, "LOGOUT", "SESSION", undefined, undefined, request);
      return data({ loggedOut: true });
    }
    if (action === "password-reset") {
      const input = z.object({ mode: z.enum(["request", "confirm"]), email: z.string().email().optional(), token: z.string().optional(), password: passwordRule.optional() }).parse(await request.json());
      if (input.mode === "request") {
        rateLimit(`reset:${ip}`, 5, 300_000);
        if (!input.email) throw new HttpError(422, "EMAIL_REQUIRED", "Enter the account email address.");
        const email = input.email.toLowerCase();
        const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
        let developmentToken: string | undefined;
        if (found[0]) {
          const token = randomBytes(32).toString("base64url");
          await db.insert(passwordResets).values({ userId: found[0].id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3_600_000) });
          if (process.env.NODE_ENV !== "production") developmentToken = token;
        }
        return data({ message: "If the account exists, a reset request has been created.", developmentToken });
      }
      if (!input.token || !input.password) throw new HttpError(422, "RESET_DETAILS_REQUIRED", "Reset token and new password are required.");
      const rows = await db.select().from(passwordResets).where(and(eq(passwordResets.tokenHash, hashToken(input.token)), gt(passwordResets.expiresAt, new Date()), isNull(passwordResets.usedAt))).limit(1);
      if (!rows[0]) throw new HttpError(400, "INVALID_RESET_TOKEN", "This reset token is invalid or has expired.");
      await db.transaction(async (tx) => {
        await tx.update(users).set({ passwordHash: await hashPassword(input.password!), updatedAt: new Date() }).where(eq(users.id, rows[0].userId));
        await tx.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, rows[0].id));
        await tx.delete(sessions).where(eq(sessions.userId, rows[0].userId));
      });
      return data({ reset: true });
    }
    return failure(404, "UNKNOWN_ACTION", "Authentication action not found.");
  });
}

export async function GET(_request: Request, context: Context) {
  const { action } = await context.params;
  return run(async () => {
    if (action !== "profile") return failure(404, "UNKNOWN_ACTION", "Authentication action not found.");
    const user = await requireUser();
    return data({ user: safeUser(user) });
  });
}

export async function PATCH(request: Request, context: Context) {
  const { action } = await context.params;
  return run(async () => {
    if (action !== "profile") return failure(404, "UNKNOWN_ACTION", "Authentication action not found.");
    const user = await requireUser();
    const input = await body(request, z.object({ firstName: z.string().trim().min(2).max(60), lastName: z.string().trim().min(2).max(60), phone: z.string().trim().min(7).max(24), currentPassword: z.string().optional(), newPassword: passwordRule.optional() }));
    if (input.newPassword && (!input.currentPassword || !(await verifyPassword(input.currentPassword, user.passwordHash)))) throw new HttpError(422, "PASSWORD_INCORRECT", "Current password is required to set a new password.");
    const updated = await db.update(users).set({ firstName: input.firstName, lastName: input.lastName, phone: input.phone, ...(input.newPassword ? { passwordHash: await hashPassword(input.newPassword) } : {}), updatedAt: new Date() }).where(eq(users.id, user.id)).returning();
    await audit(user.id, "UPDATE_PROFILE", "USER", user.id, { passwordChanged: Boolean(input.newPassword) }, request);
    return data({ user: safeUser(updated[0]) });
  });
}

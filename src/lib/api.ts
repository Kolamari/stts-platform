import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { HttpError } from "@/lib/auth";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";

export function data<T>(payload: T, status = 200) {
  return NextResponse.json({ success: true, data: payload }, { status });
}

export function failure(status: number, code: string, message: string) {
  return NextResponse.json({ success: false, error: { code, message } }, { status });
}

export async function body<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON", "A valid JSON request body is required.");
  }
  return schema.parse(input);
}

export async function run<T>(operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof HttpError) return failure(error.status, error.code, error.message);
    if (error instanceof ZodError) {
      return failure(422, "VALIDATION_ERROR", error.issues[0]?.message ?? "Please check the submitted information.");
    }
    if (typeof error === "object" && error && "code" in error && error.code === "23505") {
      return failure(409, "DUPLICATE_RECORD", "A record with these unique details already exists.");
    }
    console.error("STTS request error", error);
    return failure(500, "INTERNAL_ERROR", "The request could not be completed. Please try again.");
  }
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const protocol = request.headers.get("x-forwarded-proto") ?? (host?.includes("localhost") ? "http" : "https");
  if (origin !== `${protocol}://${host}`) {
    throw new HttpError(403, "CSRF_REJECTED", "Cross-origin requests are not accepted.");
  }
}

export async function audit(
  userId: string | null,
  action: string,
  entity: string,
  entityId?: string,
  metadata?: Record<string, unknown>,
  request?: Request,
) {
  await db.insert(auditLogs).values({
    userId,
    action,
    entity,
    entityId,
    metadata,
    ipAddress: request?.headers.get("x-forwarded-for")?.split(",")[0] ?? null,
  });
}

export function pageParams(url: URL) {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") ?? 20) || 20));
  return { page, pageSize, offset: (page - 1) * pageSize, search: url.searchParams.get("search")?.trim() ?? "" };
}

export const money = (value: string | number) => Math.round(Number(value) * 100) / 100;

"use client";

export class ApiClientError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/v1${path}`, { ...options, headers: { "Content-Type": "application/json", ...options.headers }, credentials: "same-origin", cache: "no-store" });
  const payload = await response.json().catch(() => null) as { success: boolean; data?: T; error?: { code: string; message: string } } | null;
  if (!response.ok || !payload?.success) throw new ApiClientError(response.status, payload?.error?.code ?? "NETWORK_ERROR", payload?.error?.message ?? "The service could not be reached. Online verification is unavailable.");
  return payload.data as T;
}

export const json = (method: string, value?: unknown): RequestInit => ({ method, ...(value === undefined ? {} : { body: JSON.stringify(value) }) });

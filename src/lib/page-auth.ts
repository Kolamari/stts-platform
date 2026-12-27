import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import type { Role, SessionUser } from "@/types";

export async function pageUser(role: Role, basePath: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(basePath)}`);
  if (user.role !== role) redirect(user.role === "PASSENGER" ? "/app" : user.role === "INSPECTOR" ? "/inspector" : user.role === "OPERATOR" ? "/operator" : user.role === "ADMIN" ? "/admin" : "/management");
  return { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, phone: user.phone, role: user.role, status: user.status, lastLoginAt: user.lastLoginAt?.toISOString() ?? null };
}

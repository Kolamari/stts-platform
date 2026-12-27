import { audit, data, run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";
import { createAdminRecord, listAdminRecords, resourceConfig, type AdminResource } from "@/lib/admin";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ resource: string }> };
function resourceKey(resource: string) {
  if (!(resource in resourceConfig)) throw new HttpError(404, "RESOURCE_NOT_FOUND", "Administration resource not found.");
  return resource as AdminResource;
}

export async function GET(request: Request, context: Context) {
  return run(async () => {
    await requireUser(["ADMIN"]);
    const { resource } = await context.params;
    return data(await listAdminRecords(resourceKey(resource), new URL(request.url)));
  });
}

export async function POST(request: Request, context: Context) {
  return run(async () => {
    const user = await requireUser(["ADMIN"]);
    const { resource } = await context.params;
    const key = resourceKey(resource);
    const input = await request.json();
    const record = await createAdminRecord(key, input);
    await audit(user.id, "CREATE", key.toUpperCase(), String(record.id ?? ""), { resource: key }, request);
    return data({ record }, 201);
  });
}

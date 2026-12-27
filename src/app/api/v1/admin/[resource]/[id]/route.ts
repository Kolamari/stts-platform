import { audit, data, run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";
import { deactivateAdminRecord, resourceConfig, updateAdminRecord, type AdminResource } from "@/lib/admin";

type Context = { params: Promise<{ resource: string; id: string }> };
function resourceKey(resource: string) {
  if (!(resource in resourceConfig)) throw new HttpError(404, "RESOURCE_NOT_FOUND", "Administration resource not found.");
  return resource as AdminResource;
}

export async function PATCH(request: Request, context: Context) {
  return run(async () => {
    const user = await requireUser(["ADMIN"]);
    const { resource, id } = await context.params;
    const key = resourceKey(resource);
    const result = await updateAdminRecord(key, id, await request.json());
    await audit(user.id, "UPDATE", key.toUpperCase(), id, { resource: key }, request);
    return data(result);
  });
}

export async function DELETE(request: Request, context: Context) {
  return run(async () => {
    const user = await requireUser(["ADMIN"]);
    const { resource, id } = await context.params;
    const key = resourceKey(resource);
    const result = await deactivateAdminRecord(key, id);
    await audit(user.id, "DEACTIVATE", key.toUpperCase(), id, { resource: key }, request);
    return data(result);
  });
}

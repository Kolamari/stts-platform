import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { systemSettings } from "@/db/schema";

export async function numericSetting(key: string, fallback: number, minimum: number, maximum: number) {
  const rows = await db.select().from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
  const value = Number(rows[0]?.value);
  return Number.isFinite(value) && value >= minimum && value <= maximum ? value : fallback;
}

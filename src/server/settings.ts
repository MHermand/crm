import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { parseSettings, SETTINGS_DEFAULTS, type SettingsKey } from "@/lib/settings";

export async function getSettings<K extends SettingsKey>(key: K): Promise<(typeof SETTINGS_DEFAULTS)[K]> {
  const db = await getDb();
  const [row] = await db
    .select({ value: schema.settings.value })
    .from(schema.settings)
    .where(eq(schema.settings.key, key))
    .limit(1);
  return parseSettings(key, row?.value);
}

export async function saveSettings<K extends SettingsKey>(key: K, value: (typeof SETTINGS_DEFAULTS)[K]): Promise<void> {
  const db = await getDb();
  const clean = parseSettings(key, value);
  await db
    .insert(schema.settings)
    .values({ key, value: clean })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: clean, updatedAt: new Date() } });
}

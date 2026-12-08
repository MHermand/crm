import { eq } from "drizzle-orm";
import type { Db } from "./index";
import * as schema from "./schema";

/**
 * LES RÉGLAGES DE DÉPART, posés une seule fois (marqueur `seed_version`) :
 * si vous supprimez ensuite tous les badges, ils ne reviennent pas.
 */
const SEED_VERSION = 1;

export const DEFAULT_BADGES = [
  { label: "Décideur", icon: "crown", color: "violet", description: "Signe ou valide l'achat" },
  { label: "Champion", icon: "gem", color: "cyan", description: "Porte le projet en interne" },
  { label: "Budget validé", icon: "wallet", color: "emerald", description: "Le budget est identifié" },
  { label: "Besoin confirmé", icon: "target", color: "blue", description: "Le besoin est clair et daté" },
  { label: "Prioritaire", icon: "flame", color: "orange", description: "À traiter en premier" },
];

export async function seedDefaults(db: Db): Promise<void> {
  const [marker] = await db
    .select({ value: schema.settings.value })
    .from(schema.settings)
    .where(eq(schema.settings.key, "seed_version"))
    .limit(1);
  if (marker && Number(marker.value) >= SEED_VERSION) return;

  await db.transaction(async (tx) => {
    const existing = await tx.select({ id: schema.badges.id }).from(schema.badges).limit(1);
    if (existing.length === 0) {
      await tx.insert(schema.badges).values(DEFAULT_BADGES.map((b, i) => ({ ...b, position: i })));
    }
    await tx
      .insert(schema.settings)
      .values({ key: "seed_version", value: SEED_VERSION })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value: SEED_VERSION } });
  });
}

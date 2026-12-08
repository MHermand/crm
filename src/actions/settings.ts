"use server";

import { revalidatePath } from "next/cache";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { BADGE_COLOR_KEYS } from "@/lib/badge-colors";
import { BADGE_ICON_KEYS } from "@/lib/badge-icons";
import { visioSchema, workspaceSchema, type VisioSettings, type WorkspaceSettings } from "@/lib/settings";
import { requireUser } from "@/server/auth";
import { disconnect } from "@/server/google";
import { saveSettings } from "@/server/settings";
import { fail, ok, type ActionResult } from "./result";

function refreshAll() {
  // Le nom de l'espace et les badges apparaissent partout : on rafraîchit tout.
  revalidatePath("/", "layout");
}

export async function saveWorkspace(input: WorkspaceSettings): Promise<ActionResult> {
  try {
    await requireUser();
    const parsed = workspaceSchema.safeParse(input);
    if (!parsed.success) return fail("Nom d'espace invalide.");
    await saveSettings("workspace", parsed.data);
    refreshAll();
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

export async function saveVisio(input: VisioSettings): Promise<ActionResult> {
  try {
    await requireUser();
    const strict = z.object({
      titleTemplate: z.string().trim().min(1, "Le titre de l'invitation ne peut pas être vide.").max(200),
      messageTemplate: z.string().max(5000, "Le message est trop long (5 000 caractères au plus)."),
      durationMinutes: z.number().int().min(5, "Durée minimale : 5 minutes.").max(480, "Durée maximale : 8 heures."),
      addMeetLink: z.boolean(),
    });
    const parsed = strict.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message);
    await saveSettings("visio", visioSchema.parse(parsed.data));
    revalidatePath("/parametres");
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

const badgeSchema = z.object({
  label: z.string().trim().min(1, "Donnez un nom au badge.").max(40, "Nom trop long (40 caractères au plus)."),
  icon: z.string().refine((v) => BADGE_ICON_KEYS.includes(v), "Icône inconnue."),
  color: z.string().refine((v) => (BADGE_COLOR_KEYS as string[]).includes(v), "Couleur inconnue."),
  description: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .transform((v) => v || null),
});

export type BadgeInput = z.input<typeof badgeSchema>;

export async function createBadge(input: BadgeInput): Promise<ActionResult<{ id: string }>> {
  try {
    await requireUser();
    const parsed = badgeSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message);
    const db = await getDb();
    const existing = await db.select({ position: schema.badges.position }).from(schema.badges);
    const position = existing.reduce((m, b) => Math.max(m, b.position), -1) + 1;
    const [badge] = await db
      .insert(schema.badges)
      .values({ ...parsed.data, position })
      .returning({ id: schema.badges.id });
    refreshAll();
    return ok({ id: badge.id });
  } catch (err) {
    return fail(err);
  }
}

export async function updateBadge(badgeId: string, input: BadgeInput): Promise<ActionResult> {
  try {
    await requireUser();
    const parsed = badgeSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message);
    const db = await getDb();
    await db.update(schema.badges).set(parsed.data).where(eq(schema.badges.id, z.uuid().parse(badgeId)));
    refreshAll();
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

/** Supprime le badge ET le retire de toutes les fiches qui le portaient. */
export async function deleteBadge(badgeId: string): Promise<ActionResult> {
  try {
    await requireUser();
    const db = await getDb();
    await db.delete(schema.badges).where(eq(schema.badges.id, z.uuid().parse(badgeId)));
    refreshAll();
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

export async function moveBadge(badgeId: string, direction: "up" | "down"): Promise<ActionResult> {
  try {
    await requireUser();
    const db = await getDb();
    await db.transaction(async (tx) => {
      const list = await tx
        .select({ id: schema.badges.id })
        .from(schema.badges)
        .orderBy(asc(schema.badges.position), asc(schema.badges.createdAt));
      const i = list.findIndex((b) => b.id === badgeId);
      const j = direction === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      for (const [position, b] of list.entries()) {
        await tx.update(schema.badges).set({ position }).where(eq(schema.badges.id, b.id));
      }
    });
    refreshAll();
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

export async function disconnectGoogle(): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await disconnect(user.id);
    revalidatePath("/parametres");
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Badge, Interaction, Lead } from "@/db/schema";

export type LeadWithBadges = Lead & { badgeIds: string[] };

export async function listBadges(): Promise<Badge[]> {
  const db = await getDb();
  return db.select().from(schema.badges).orderBy(asc(schema.badges.position), asc(schema.badges.createdAt));
}

async function badgeIdsByLead(leadIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (leadIds.length === 0) return map;
  const db = await getDb();
  const rows = await db
    .select({ leadId: schema.leadBadges.leadId, badgeId: schema.leadBadges.badgeId })
    .from(schema.leadBadges)
    .where(inArray(schema.leadBadges.leadId, leadIds));
  for (const r of rows) map.set(r.leadId, [...(map.get(r.leadId) ?? []), r.badgeId]);
  return map;
}

/**
 * Toutes les fiches, les plus récemment touchées d'abord. Le filtrage et la
 * recherche se font ensuite dans le navigateur : instantané jusqu'à quelques
 * milliers de fiches, ce qui couvre l'usage visé.
 */
export async function listLeads(): Promise<LeadWithBadges[]> {
  const db = await getDb();
  const rows = await db.select().from(schema.leads).orderBy(desc(schema.leads.updatedAt)).limit(5000);
  const badges = await badgeIdsByLead(rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, badgeIds: badges.get(r.id) ?? [] }));
}

export async function getLead(id: string): Promise<{ lead: LeadWithBadges; interactions: (Interaction & { authorName: string | null })[] } | null> {
  const db = await getDb();
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, id)).limit(1);
  if (!lead) return null;
  const badges = await badgeIdsByLead([id]);
  const rows = await db
    .select({ interaction: schema.interactions, authorName: schema.users.name })
    .from(schema.interactions)
    .leftJoin(schema.users, eq(schema.users.id, schema.interactions.createdBy))
    .where(eq(schema.interactions.leadId, id))
    .orderBy(desc(schema.interactions.occurredAt), desc(schema.interactions.createdAt));
  return {
    lead: { ...lead, badgeIds: badges.get(id) ?? [] },
    interactions: rows.map((r) => ({ ...r.interaction, authorName: r.authorName })),
  };
}

/** Les sources déjà utilisées, pour les suggestions du formulaire. */
export async function listSources(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.selectDistinct({ source: schema.leads.source }).from(schema.leads);
  return rows
    .map((r) => r.source?.trim())
    .filter((s): s is string => Boolean(s))
    .sort((a, b) => a.localeCompare(b, "fr"));
}

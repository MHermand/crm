"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { leadInputSchema, type LeadInput } from "@/lib/lead-input";
import { isLeadStatus } from "@/lib/pipeline";
import { requireUser } from "@/server/auth";
import { fail, ok, type ActionResult } from "./result";

const id = z.uuid();

function refresh(leadId?: string) {
  revalidatePath("/crm");
  if (leadId) revalidatePath(`/crm/${leadId}`);
}

export async function createLead(input: LeadInput): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireUser();
    const parsed = leadInputSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message);
    const db = await getDb();
    const [lead] = await db
      .insert(schema.leads)
      .values({ ...parsed.data, ownerId: user.id })
      .returning({ id: schema.leads.id });
    refresh();
    return ok({ id: lead.id });
  } catch (err) {
    return fail(err);
  }
}

export async function updateLead(leadId: string, input: LeadInput): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const parsed = leadInputSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message);
    const db = await getDb();
    const { status, ...fields } = parsed.data;
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ status: schema.leads.status })
        .from(schema.leads)
        .where(eq(schema.leads.id, id.parse(leadId)))
        .limit(1);
      if (!current) throw new Error("Fiche introuvable.");
      await tx.update(schema.leads).set({ ...fields, status, updatedAt: new Date() }).where(eq(schema.leads.id, leadId));
      // Un changement d'étape fait depuis le formulaire laisse sa trace dans
      // l'historique, comme depuis le kanban.
      if (current.status !== status) {
        await tx.insert(schema.interactions).values({
          leadId,
          type: "statut",
          statusBefore: current.status,
          statusAfter: status,
          createdBy: user.id,
        });
      }
    });
    refresh(leadId);
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

export async function setLeadStatus(leadId: string, status: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (!isLeadStatus(status)) return fail("Étape inconnue.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ status: schema.leads.status })
        .from(schema.leads)
        .where(eq(schema.leads.id, id.parse(leadId)))
        .limit(1);
      if (!current) throw new Error("Fiche introuvable.");
      if (current.status === status) return;
      await tx.update(schema.leads).set({ status, updatedAt: new Date() }).where(eq(schema.leads.id, leadId));
      await tx.insert(schema.interactions).values({
        leadId,
        type: "statut",
        statusBefore: current.status,
        statusAfter: status,
        createdBy: user.id,
      });
    });
    refresh(leadId);
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

export async function deleteLead(leadId: string): Promise<ActionResult> {
  try {
    await requireUser();
    const db = await getDb();
    await db.delete(schema.leads).where(eq(schema.leads.id, id.parse(leadId)));
    refresh();
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

export async function toggleLeadBadge(leadId: string, badgeId: string, active: boolean): Promise<ActionResult> {
  try {
    await requireUser();
    const db = await getDb();
    const lead = id.parse(leadId);
    const badge = id.parse(badgeId);
    if (active) {
      await db.insert(schema.leadBadges).values({ leadId: lead, badgeId: badge }).onConflictDoNothing();
    } else {
      await db
        .delete(schema.leadBadges)
        .where(and(eq(schema.leadBadges.leadId, lead), eq(schema.leadBadges.badgeId, badge)));
    }
    await db.update(schema.leads).set({ updatedAt: new Date() }).where(eq(schema.leads.id, lead));
    refresh(lead);
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

export async function updateLeadNotes(leadId: string, notes: string): Promise<ActionResult> {
  try {
    await requireUser();
    const db = await getDb();
    await db
      .update(schema.leads)
      .set({ notes: notes.trim() ? notes.slice(0, 20000) : null, updatedAt: new Date() })
      .where(eq(schema.leads.id, id.parse(leadId)));
    refresh(leadId);
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

/** « Fait » sur la prochaine action : elle disparaît de la fiche et entre
 *  dans l'historique comme une ligne de suivi. */
export async function completeNextAction(leadId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [lead] = await tx
        .select({ nextAction: schema.leads.nextAction, nextActionAt: schema.leads.nextActionAt })
        .from(schema.leads)
        .where(eq(schema.leads.id, id.parse(leadId)))
        .limit(1);
      if (!lead) throw new Error("Fiche introuvable.");
      if (!lead.nextAction && !lead.nextActionAt) return;
      await tx
        .update(schema.leads)
        .set({ nextAction: null, nextActionAt: null, updatedAt: new Date() })
        .where(eq(schema.leads.id, leadId));
      await tx.insert(schema.interactions).values({
        leadId,
        type: "suivi",
        comment: `Fait : ${lead.nextAction ?? "action prévue"}`,
        createdBy: user.id,
      });
    });
    refresh(leadId);
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

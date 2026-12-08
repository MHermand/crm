"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { buildMeetingEvent, buildReminderEvent } from "@/lib/google-event";
import { countsAsContact, isManualInteractionType } from "@/lib/interactions";
import { isLeadStatus } from "@/lib/pipeline";
import { requireUser } from "@/server/auth";
import { createEvent, getConnection } from "@/server/google";
import { getSettings } from "@/server/settings";
import { fail, ok, type ActionResult } from "./result";

const isoDate = z
  .string()
  .optional()
  .nullable()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: "custom", message: "Date invalide." });
      return z.NEVER;
    }
    return d;
  });

const interactionSchema = z.object({
  leadId: z.uuid(),
  /** Vide quand on ne fait que planifier : la ligne devient un « Suivi ». */
  type: z.string().optional().nullable(),
  comment: z.string().trim().max(10000).optional().nullable(),
  occurredAt: isoDate,
  statusAfter: z.string().optional().nullable(),
  nextAction: z.string().trim().max(500).optional().nullable(),
  nextActionAt: isoDate,
  durationMinutes: z.number().int().min(5).max(480).optional().nullable(),
  addReminder: z.boolean().optional(),
  addMeeting: z.boolean().optional(),
  /** Le fuseau du navigateur : la date de l'invitation s'écrit dans le sien. */
  timeZone: z.string().max(64).optional(),
});

export type InteractionInput = z.input<typeof interactionSchema>;

export async function addInteraction(input: InteractionInput): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireUser();
    const parsed = interactionSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message);
    const v = parsed.data;

    const nextAction = v.nextAction || null;
    const type = v.type || (nextAction || v.nextActionAt ? "suivi" : "");
    if (!isManualInteractionType(type)) return fail("Choisissez un type d'échange, ou renseignez une prochaine action.");
    if ((v.addReminder || v.addMeeting) && !v.nextActionAt) {
      return fail("Choisissez la date et l'heure du rendez-vous pour l'ajouter à Google Agenda.");
    }

    const db = await getDb();
    const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, v.leadId)).limit(1);
    if (!lead) return fail("Fiche introuvable.");
    if (v.addMeeting && !lead.email) return fail("Ajoutez l'email du lead à sa fiche pour lui envoyer l'invitation visio.");
    if ((v.addReminder || v.addMeeting) && !(await getConnection(user.id))) {
      return fail("Google Agenda n'est pas connecté : reliez votre compte dans les Paramètres.");
    }

    const statusAfter = v.statusAfter && isLeadStatus(v.statusAfter) && v.statusAfter !== lead.status ? v.statusAfter : null;
    const occurredAt = v.occurredAt ?? new Date();

    const interaction = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(schema.interactions)
        .values({
          leadId: lead.id,
          type,
          comment: v.comment || null,
          occurredAt,
          statusBefore: statusAfter ? lead.status : null,
          statusAfter,
          nextAction,
          nextActionAt: v.nextActionAt,
          createdBy: user.id,
        })
        .returning();

      const lastInteractionAt =
        countsAsContact(type) && (!lead.lastInteractionAt || occurredAt > lead.lastInteractionAt)
          ? occurredAt
          : lead.lastInteractionAt;
      // La prochaine action de la fiche n'est remplacée que si on en écrit
      // une nouvelle : noter un appel ne doit pas effacer la relance prévue.
      const planned = nextAction || v.nextActionAt;
      await tx
        .update(schema.leads)
        .set({
          ...(statusAfter ? { status: statusAfter } : {}),
          lastInteractionAt,
          ...(planned ? { nextAction: nextAction ?? (v.addMeeting ? "Visio" : "Relance"), nextActionAt: v.nextActionAt } : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.leads.id, lead.id));
      return row;
    });

    // ── Google Agenda : APRÈS l'enregistrement, et sans le bloquer. ─────
    // Un agenda qui refuse ne doit pas faire perdre l'échange qu'on vient de
    // noter : l'erreur revient en avertissement.
    const warnings: string[] = [];
    if (v.nextActionAt && (v.addReminder || v.addMeeting)) {
      const origin = await requestOrigin();
      const links: Partial<typeof schema.interactions.$inferInsert> = {};

      if (v.addReminder) {
        try {
          const recent = await db
            .select({ type: schema.interactions.type, occurredAt: schema.interactions.occurredAt, comment: schema.interactions.comment })
            .from(schema.interactions)
            .where(eq(schema.interactions.leadId, lead.id))
            .orderBy(desc(schema.interactions.occurredAt))
            .limit(10);
          const event = buildReminderEvent({
            lead,
            start: v.nextActionAt,
            durationMinutes: v.durationMinutes,
            nextAction,
            recent: recent.filter((r) => r.type !== "statut"),
            leadUrl: `${origin}/crm/${lead.id}`,
            timeZone: v.timeZone,
          });
          links.googleReminderUrl = (await createEvent(user.id, event, false)).htmlLink;
        } catch (err) {
          warnings.push(`Rappel non créé : ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      if (v.addMeeting) {
        try {
          const [visio, workspace] = await Promise.all([getSettings("visio"), getSettings("workspace")]);
          const event = buildMeetingEvent({
            lead,
            start: v.nextActionAt,
            durationMinutes: v.durationMinutes,
            visio,
            workspaceName: workspace.name,
            me: { name: user.name, email: user.email },
            timeZone: v.timeZone,
            requestId: randomUUID(),
          });
          const created = await createEvent(user.id, event, true);
          links.googleMeetingUrl = created.htmlLink;
          links.meetUrl = created.meetUrl;
        } catch (err) {
          warnings.push(`Invitation visio non envoyée : ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      if (Object.keys(links).length) {
        await db.update(schema.interactions).set(links).where(eq(schema.interactions.id, interaction.id));
      }
    }

    revalidatePath("/crm");
    revalidatePath(`/crm/${lead.id}`);
    return ok({ id: interaction.id }, warnings);
  } catch (err) {
    return fail(err);
  }
}

export async function deleteInteraction(interactionId: string): Promise<ActionResult> {
  try {
    await requireUser();
    const db = await getDb();
    const [row] = await db
      .delete(schema.interactions)
      .where(eq(schema.interactions.id, z.uuid().parse(interactionId)))
      .returning({ leadId: schema.interactions.leadId });
    if (row) {
      // Le « dernier échange » de la fiche se recalcule sur ce qui reste.
      const remaining = await db
        .select({ type: schema.interactions.type, occurredAt: schema.interactions.occurredAt })
        .from(schema.interactions)
        .where(eq(schema.interactions.leadId, row.leadId))
        .orderBy(desc(schema.interactions.occurredAt));
      const last = remaining.find((r) => countsAsContact(r.type));
      await db
        .update(schema.leads)
        .set({ lastInteractionAt: last?.occurredAt ?? null, updatedAt: new Date() })
        .where(eq(schema.leads.id, row.leadId));
      revalidatePath("/crm");
      revalidatePath(`/crm/${row.leadId}`);
    }
    return ok(null);
  } catch (err) {
    return fail(err);
  }
}

async function requestOrigin(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

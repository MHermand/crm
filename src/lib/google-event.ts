import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { interactionLabel } from "./interactions";
import { leadDisplayName } from "./lead-name";
import type { VisioSettings } from "./settings";
import { renderTemplate, templateValues, type TemplateContext } from "./templates";

/**
 * LE CONTENU DES ÉVÉNEMENTS GOOGLE AGENDA — pur, sans réseau : ce qui part à
 * l'API Calendar se construit et se teste ici.
 *
 * Deux sortes d'événements, comme dans le hub d'origine :
 * - le RAPPEL, posé dans votre seul agenda, qui résume la fiche ;
 * - la VISIO, une invitation envoyée au lead, avec le message des Paramètres
 *   et (au choix) un lien Google Meet.
 */

export interface EventLead {
  firstName?: string | null;
  lastName?: string | null;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  linkedinUrl?: string | null;
}

export interface GoogleEventBody {
  summary: string;
  description: string;
  start: { dateTime: string; timeZone?: string };
  end: { dateTime: string; timeZone?: string };
  attendees?: { email: string }[];
  conferenceData?: {
    createRequest: { requestId: string; conferenceSolutionKey: { type: "hangoutsMeet" } };
  };
  reminders?: { useDefault: boolean };
}

function window(start: Date, durationMinutes: number, timeZone?: string) {
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  return {
    start: { dateTime: start.toISOString(), ...(timeZone ? { timeZone } : {}) },
    end: { dateTime: end.toISOString(), ...(timeZone ? { timeZone } : {}) },
  };
}

export interface MeetingInput {
  lead: EventLead;
  start: Date;
  durationMinutes?: number | null;
  visio: VisioSettings;
  workspaceName: string;
  me: { name: string; email: string };
  timeZone?: string;
  /** Identifiant unique de la demande de lien Meet (idempotence côté Google). */
  requestId: string;
}

export function buildMeetingEvent(input: MeetingInput): GoogleEventBody {
  if (!input.lead.email) throw new Error("Le lead n'a pas d'adresse email : impossible de l'inviter.");
  const duration = input.durationMinutes ?? input.visio.durationMinutes;
  const ctx: TemplateContext = {
    lead: input.lead,
    start: input.start,
    durationMinutes: duration,
    workspaceName: input.workspaceName,
    me: input.me,
    timeZone: input.timeZone,
  };
  const values = templateValues(ctx);
  const summary = renderTemplate(input.visio.titleTemplate, values).trim() || `Visio avec ${leadDisplayName(input.lead)}`;
  return {
    summary,
    description: renderTemplate(input.visio.messageTemplate, values).trim(),
    ...window(input.start, duration, input.timeZone),
    attendees: [{ email: input.lead.email }],
    ...(input.visio.addMeetLink
      ? {
          conferenceData: {
            createRequest: { requestId: input.requestId, conferenceSolutionKey: { type: "hangoutsMeet" } },
          },
        }
      : {}),
  };
}

export interface ReminderInput {
  lead: EventLead;
  start: Date;
  durationMinutes?: number | null;
  nextAction?: string | null;
  recent?: { type: string; occurredAt: Date | string; comment?: string | null }[];
  leadUrl?: string;
  timeZone?: string;
}

export function buildReminderEvent(input: ReminderInput): GoogleEventBody {
  const name = leadDisplayName(input.lead);
  const lines: string[] = [];

  const contact = [
    input.lead.email && `Email : ${input.lead.email}`,
    input.lead.phone && `Téléphone : ${input.lead.phone}`,
    input.lead.linkedinUrl && `LinkedIn : ${input.lead.linkedinUrl}`,
  ].filter(Boolean) as string[];
  if (contact.length) lines.push("── Coordonnées ──", ...contact, "");

  if (input.nextAction) lines.push("── À faire ──", input.nextAction, "");

  const recent = (input.recent ?? []).slice(0, 3);
  if (recent.length) {
    lines.push("── Derniers échanges ──");
    for (const r of recent) {
      const d = format(new Date(r.occurredAt), "dd/MM/yyyy", { locale: fr });
      const c = r.comment ? ` — ${r.comment.length > 80 ? `${r.comment.slice(0, 80)}…` : r.comment}` : "";
      lines.push(`• ${d} · ${interactionLabel(r.type)}${c}`);
    }
    lines.push("");
  }

  if (input.leadUrl) lines.push(`Fiche CRM : ${input.leadUrl}`);

  const title = input.nextAction ? `${name} — ${input.nextAction}` : name;
  return {
    summary: `[Suivi] ${title}`,
    description: lines.join("\n").trim(),
    ...window(input.start, input.durationMinutes ?? 30, input.timeZone),
    reminders: { useDefault: true },
  };
}

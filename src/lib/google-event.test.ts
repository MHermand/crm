import { describe, expect, it } from "vitest";
import { buildMeetingEvent, buildReminderEvent } from "./google-event";
import { DEFAULT_VISIO } from "./settings";

const lead = { firstName: "Camille", lastName: "Martin", company: "Exemple SAS", email: "camille@example.com", phone: "06 00 00 00 00" };
const start = new Date("2026-12-10T13:30:00Z");

describe("buildMeetingEvent", () => {
  const event = buildMeetingEvent({
    lead,
    start,
    visio: DEFAULT_VISIO,
    workspaceName: "Acme",
    me: { name: "Max", email: "max@example.com" },
    timeZone: "Europe/Paris",
    requestId: "req-1",
  });

  it("invite le lead avec le message des Paramètres", () => {
    expect(event.summary).toBe("Acme × Exemple SAS");
    expect(event.description).toContain("Bonjour Camille,");
    expect(event.description).toContain("jeudi 10 décembre à 14:30 (30 min)");
    expect(event.description.endsWith("Max")).toBe(true);
    expect(event.attendees).toEqual([{ email: "camille@example.com" }]);
  });

  it("pose la durée par défaut et le lien Meet", () => {
    expect(new Date(event.end.dateTime).getTime() - start.getTime()).toBe(30 * 60_000);
    expect(event.conferenceData?.createRequest.conferenceSolutionKey.type).toBe("hangoutsMeet");
  });

  it("n'ajoute pas de Meet si on l'a désactivé, et respecte une durée choisie", () => {
    const e = buildMeetingEvent({
      lead,
      start,
      durationMinutes: 60,
      visio: { ...DEFAULT_VISIO, addMeetLink: false },
      workspaceName: "Acme",
      me: { name: "Max", email: "max@example.com" },
      requestId: "req-2",
    });
    expect(e.conferenceData).toBeUndefined();
    expect(new Date(e.end.dateTime).getTime() - start.getTime()).toBe(60 * 60_000);
  });

  it("refuse un lead sans email", () => {
    expect(() =>
      buildMeetingEvent({ lead: { ...lead, email: null }, start, visio: DEFAULT_VISIO, workspaceName: "A", me: { name: "M", email: "m@x.fr" }, requestId: "r" }),
    ).toThrow(/email/);
  });
});

describe("buildReminderEvent", () => {
  it("résume la fiche sans inviter personne", () => {
    const e = buildReminderEvent({
      lead,
      start,
      nextAction: "Envoyer la proposition",
      recent: [{ type: "appel", occurredAt: "2026-12-01T10:00:00Z", comment: "Intéressée" }],
      leadUrl: "http://localhost:3000/crm/abc",
    });
    expect(e.summary).toBe("[Suivi] Camille Martin — Envoyer la proposition");
    expect(e.attendees).toBeUndefined();
    expect(e.description).toContain("Téléphone : 06 00 00 00 00");
    expect(e.description).toContain("01/12/2026 · Appel — Intéressée");
    expect(e.description).toContain("Fiche CRM : http://localhost:3000/crm/abc");
  });
});

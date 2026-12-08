/**
 * GOOGLE AGENDA, DE BOUT EN BOUT, SANS GOOGLE : une vraie base (PGlite en
 * mémoire), les vraies actions, et un `fetch` simulé qui répond comme les API
 * OAuth et Calendar. On vérifie ce que l'app ENVOIE à Google et ce qu'elle
 * fait de la réponse.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Map([["host", "crm.test"], ["x-forwarded-proto", "https"]]),
}));

const testUser = { id: "", email: "moi@example.com", name: "Alex Testeur" };
vi.mock("@/server/auth", () => ({ requireUser: async () => testUser }));

process.env.PGLITE_DIR = "memory://";
process.env.GOOGLE_CLIENT_ID = "client-id-test";
process.env.GOOGLE_CLIENT_SECRET = "client-secret-test";
delete process.env.APP_URL;

const { getDb, schema } = await import("@/db");
const { eq } = await import("drizzle-orm");
const google = await import("./google");
const { decrypt } = await import("./secret");
const { addInteraction } = await import("@/actions/interactions");

function idToken(email: string) {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${part({ alg: "none" })}.${part({ email })}.sig`;
}

type Call = { url: string; init?: RequestInit };
let calls: Call[] = [];

function mockFetch(handler: (url: string, init?: RequestInit) => { status?: number; body: unknown }) {
  calls = [];
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const { status = 200, body } = handler(url, init);
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  });
}

let leadId = "";

beforeAll(async () => {
  const db = await getDb();
  const [user] = await db
    .insert(schema.users)
    .values({ email: testUser.email, name: testUser.name, passwordHash: "x" })
    .returning();
  testUser.id = user.id;
  const [lead] = await db
    .insert(schema.leads)
    .values({ firstName: "Camille", lastName: "Martin", company: "Exemple SAS", email: "camille@example.com" })
    .returning();
  leadId = lead.id;
});

afterEach(() => vi.unstubAllGlobals());

describe("connexion Google", () => {
  it("demande l'accès hors ligne à l'agenda, avec l'adresse de retour de l'app", () => {
    const url = new URL(google.authorizationUrl("https://crm.test", "etat-123", "moi@example.com"));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("client_id")).toBe("client-id-test");
    expect(url.searchParams.get("redirect_uri")).toBe("https://crm.test/api/google/callback");
    expect(url.searchParams.get("scope")).toContain("https://www.googleapis.com/auth/calendar.events");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("state")).toBe("etat-123");
  });

  it("refuse une connexion sans droit sur l'agenda", async () => {
    mockFetch(() => ({ body: { access_token: "at", expires_in: 3600, refresh_token: "rt", scope: "openid email" } }));
    await expect(google.completeConnection(testUser.id, "code", "https://crm.test")).rejects.toThrow(/agenda/);
  });

  it("échange le code et range le jeton chiffré", async () => {
    mockFetch(() => ({
      body: {
        access_token: "access-1",
        expires_in: 3600,
        refresh_token: "refresh-secret",
        id_token: idToken("moi.google@example.com"),
        scope: "openid email https://www.googleapis.com/auth/calendar.events",
      },
    }));
    const email = await google.completeConnection(testUser.id, "code-abc", "https://crm.test");
    expect(email).toBe("moi.google@example.com");

    const body = new URLSearchParams(String(calls[0].init?.body));
    expect(calls[0].url).toBe("https://oauth2.googleapis.com/token");
    expect(body.get("code")).toBe("code-abc");
    expect(body.get("grant_type")).toBe("authorization_code");

    const db = await getDb();
    const [row] = await db.select().from(schema.googleAccounts).where(eq(schema.googleAccounts.userId, testUser.id));
    expect(row.refreshToken).not.toContain("refresh-secret");
    expect(decrypt(row.refreshToken)).toBe("refresh-secret");
    expect(await google.getConnection(testUser.id)).toEqual({ email: "moi.google@example.com", calendarId: "primary" });
  });
});

describe("interaction avec rappel et visio", () => {
  it("crée les deux événements et garde leurs liens dans l'historique", async () => {
    let n = 0;
    mockFetch((url) => {
      n += 1;
      return {
        body: {
          id: `evt-${n}`,
          htmlLink: `https://calendar.google.com/event?eid=${n}`,
          ...(url.includes("conferenceDataVersion") ? { hangoutLink: "https://meet.google.com/abc-defg-hij" } : {}),
        },
      };
    });

    const res = await addInteraction({
      leadId,
      type: "appel",
      comment: "Intéressée",
      statusAfter: "qualifie",
      nextAction: "Démo",
      nextActionAt: "2026-12-10T13:30:00.000Z",
      durationMinutes: 45,
      addReminder: true,
      addMeeting: true,
      timeZone: "Europe/Paris",
    });
    expect(res).toMatchObject({ ok: true });
    expect(res.ok && res.warnings).toBeFalsy();

    // Le jeton d'accès obtenu à la connexion est réutilisé : pas de rafraîchissement.
    expect(calls).toHaveLength(2);
    const [reminder, meeting] = calls;
    expect(reminder.url).toContain("/calendars/primary/events?sendUpdates=none");
    expect(meeting.url).toContain("sendUpdates=all");
    expect(meeting.url).toContain("conferenceDataVersion=1");
    expect((meeting.init?.headers as Record<string, string>).Authorization).toBe("Bearer access-1");

    const event = JSON.parse(String(meeting.init?.body));
    expect(event.attendees).toEqual([{ email: "camille@example.com" }]);
    expect(event.summary).toBe("Mon CRM × Exemple SAS");
    expect(event.description).toContain("jeudi 10 décembre à 14:30 (45 min)");
    expect(event.description).toContain("Alex Testeur");
    expect(event.start).toEqual({ dateTime: "2026-12-10T13:30:00.000Z", timeZone: "Europe/Paris" });
    expect(event.end.dateTime).toBe("2026-12-10T14:15:00.000Z");

    const reminderBody = JSON.parse(String(reminder.init?.body));
    expect(reminderBody.attendees).toBeUndefined();
    expect(reminderBody.description).toContain("Fiche CRM : https://crm.test/crm/");

    const db = await getDb();
    const [interaction] = await db.select().from(schema.interactions).where(eq(schema.interactions.leadId, leadId));
    expect(interaction.googleReminderUrl).toBe("https://calendar.google.com/event?eid=1");
    expect(interaction.googleMeetingUrl).toBe("https://calendar.google.com/event?eid=2");
    expect(interaction.meetUrl).toBe("https://meet.google.com/abc-defg-hij");

    const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
    expect(lead.status).toBe("qualifie");
    expect(lead.nextAction).toBe("Démo");
    expect(lead.lastInteractionAt).not.toBeNull();
  });

  it("garde l'échange même si Google refuse, et le dit", async () => {
    mockFetch(() => ({ status: 403, body: { error: { message: "Calendar usage limits exceeded." } } }));
    const res = await addInteraction({
      leadId,
      type: "email",
      nextAction: "Relance",
      nextActionAt: "2026-12-12T09:00:00.000Z",
      addMeeting: true,
    });
    expect(res.ok).toBe(true);
    expect(res.ok && res.warnings?.[0]).toMatch(/Invitation visio non envoyée : Google Agenda : Calendar usage limits exceeded/);
    const db = await getDb();
    const rows = await db.select().from(schema.interactions).where(eq(schema.interactions.leadId, leadId));
    expect(rows.filter((r) => r.type === "email")).toHaveLength(1);
  });

  it("refuse une visio pour un lead sans email, avant d'écrire quoi que ce soit", async () => {
    const db = await getDb();
    const [noEmail] = await db.insert(schema.leads).values({ company: "Sans Email SARL" }).returning();
    const res = await addInteraction({ leadId: noEmail.id, nextAction: "Visio", nextActionAt: "2026-12-12T09:00:00.000Z", addMeeting: true });
    expect(res).toEqual({ ok: false, error: expect.stringMatching(/email du lead/) });
    const rows = await db.select().from(schema.interactions).where(eq(schema.interactions.leadId, noEmail.id));
    expect(rows).toHaveLength(0);
  });
});

describe("déconnexion", () => {
  it("révoque le jeton chez Google et l'efface", async () => {
    mockFetch(() => ({ body: {} }));
    await google.disconnect(testUser.id);
    expect(calls[0].url).toBe("https://oauth2.googleapis.com/revoke");
    expect(new URLSearchParams(String(calls[0].init?.body)).get("token")).toBe("refresh-secret");
    expect(await google.getConnection(testUser.id)).toBeNull();
  });
});

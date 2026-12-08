import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { GoogleEventBody } from "@/lib/google-event";
import { decrypt, encrypt } from "./secret";

/**
 * GOOGLE AGENDA, SANS INTERMÉDIAIRE : OAuth 2.0 et l'API Calendar appelés
 * directement, avec `fetch`. Chaque utilisateur relie SON compte Google dans
 * les Paramètres ; on garde son jeton de rafraîchissement (chiffré) pour créer
 * les événements dans son agenda.
 *
 * Le seul droit demandé est `calendar.events` : créer et modifier des
 * événements. L'app ne lit ni vos mails ni vos contacts.
 */

const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.events"];
const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke";
const CALENDAR_API = "https://www.googleapis.com/calendar/v3";

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** L'adresse de retour à déclarer dans la console Google Cloud. */
export function redirectUri(origin: string): string {
  const base = (process.env.APP_URL || origin).replace(/\/$/, "");
  return `${base}/api/google/callback`;
}

export function authorizationUrl(origin: string, state: string, loginHint?: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: SCOPES.join(" "),
    // `offline` + `consent` : Google renvoie un jeton de rafraîchissement,
    // sans lequel la connexion expirerait au bout d'une heure.
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  if (loginHint) params.set("login_hint", loginHint);
  return `${AUTH_ENDPOINT}?${params}`;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  id_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      ...body,
    }),
    cache: "no-store",
  });
  const json = (await res.json()) as TokenResponse;
  if (!res.ok || json.error) {
    throw new Error(json.error_description || json.error || `Google a refusé la demande (${res.status}).`);
  }
  return json;
}

/** L'email du compte Google, lu dans l'id_token reçu directement de Google. */
function emailFromIdToken(idToken?: string): string | null {
  if (!idToken) return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

/** Échange le code reçu au retour de Google et enregistre la connexion. */
export async function completeConnection(userId: string, code: string, origin: string): Promise<string> {
  const tokens = await tokenRequest({
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri(origin),
  });
  if (!tokens.refresh_token) {
    throw new Error("Google n'a pas fourni d'accès durable. Retirez l'accès de l'app dans votre compte Google, puis reconnectez-vous.");
  }
  if (!tokens.scope?.includes("calendar.events")) {
    throw new Error("L'accès à l'agenda n'a pas été accordé : cochez la case Google Agenda lors de la connexion.");
  }
  const email = emailFromIdToken(tokens.id_token) ?? "compte Google";
  const db = await getDb();
  const values = { userId, email, refreshToken: encrypt(tokens.refresh_token), connectedAt: new Date() };
  await db
    .insert(schema.googleAccounts)
    .values(values)
    .onConflictDoUpdate({
      target: schema.googleAccounts.userId,
      set: { email, refreshToken: values.refreshToken, connectedAt: values.connectedAt },
    });
  accessCache.set(userId, { token: tokens.access_token, expiresAt: Date.now() + (tokens.expires_in - 60) * 1000 });
  return email;
}

export async function getConnection(userId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ email: schema.googleAccounts.email, calendarId: schema.googleAccounts.calendarId })
    .from(schema.googleAccounts)
    .where(eq(schema.googleAccounts.userId, userId))
    .limit(1);
  return row ?? null;
}

export async function disconnect(userId: string): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .select({ refreshToken: schema.googleAccounts.refreshToken })
    .from(schema.googleAccounts)
    .where(eq(schema.googleAccounts.userId, userId))
    .limit(1);
  if (row) {
    // Révoquer chez Google aussi : best-effort, la suppression locale suffit
    // à ce que l'app n'y accède plus.
    try {
      await fetch(REVOKE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: decrypt(row.refreshToken) }),
      });
    } catch {
      /* ignoré */
    }
  }
  await db.delete(schema.googleAccounts).where(eq(schema.googleAccounts.userId, userId));
  accessCache.delete(userId);
}

// Jetons d'accès (1 h) gardés en mémoire : inutile de les stocker en base.
const accessCache = new Map<string, { token: string; expiresAt: number }>();

async function accessToken(userId: string): Promise<{ token: string; calendarId: string }> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.googleAccounts)
    .where(eq(schema.googleAccounts.userId, userId))
    .limit(1);
  if (!row) throw new Error("Google Agenda n'est pas connecté. Reliez votre compte dans les Paramètres.");
  const cached = accessCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) return { token: cached.token, calendarId: row.calendarId };
  try {
    const tokens = await tokenRequest({ refresh_token: decrypt(row.refreshToken), grant_type: "refresh_token" });
    accessCache.set(userId, { token: tokens.access_token, expiresAt: Date.now() + (tokens.expires_in - 60) * 1000 });
    return { token: tokens.access_token, calendarId: row.calendarId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`La connexion Google a expiré ou a été retirée (${msg}). Reconnectez-la dans les Paramètres.`);
  }
}

export interface CreatedEvent {
  id: string;
  htmlLink: string;
  meetUrl: string | null;
}

/**
 * Crée un événement dans l'agenda de l'utilisateur. `notifyAttendees` envoie
 * l'invitation par email aux invités (la visio) ; un rappel n'en a pas.
 */
export async function createEvent(userId: string, body: GoogleEventBody, notifyAttendees: boolean): Promise<CreatedEvent> {
  const { token, calendarId } = await accessToken(userId);
  const params = new URLSearchParams({ sendUpdates: notifyAttendees ? "all" : "none" });
  if (body.conferenceData) params.set("conferenceDataVersion", "1");
  const res = await fetch(`${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events?${params}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ? `Google Agenda : ${json.error.message}` : `Google Agenda a refusé l'événement (${res.status}).`);
  }
  const meet = (json.conferenceData?.entryPoints ?? []).find((e: { entryPointType?: string }) => e.entryPointType === "video");
  return { id: json.id, htmlLink: json.htmlLink, meetUrl: json.hangoutLink ?? meet?.uri ?? null };
}

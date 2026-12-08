import { headers } from "next/headers";
import { count } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { SettingsView } from "@/components/settings/SettingsView";
import { requireUser } from "@/server/auth";
import { getConnection, googleConfigured, redirectUri } from "@/server/google";
import { listBadges } from "@/server/queries";
import { getSettings } from "@/server/settings";

export const metadata = { title: "Paramètres" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const params = await searchParams;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");

  const db = await getDb();
  const [workspace, visio, connection, badges, usage] = await Promise.all([
    getSettings("workspace"),
    getSettings("visio"),
    getConnection(user.id),
    listBadges(),
    db.select({ badgeId: schema.leadBadges.badgeId, n: count() }).from(schema.leadBadges).groupBy(schema.leadBadges.badgeId),
  ]);

  return (
    <SettingsView
      workspace={workspace}
      visio={visio}
      badges={badges}
      badgeUsage={Object.fromEntries(usage.map((u) => [u.badgeId, u.n]))}
      google={{
        configured: googleConfigured(),
        connectedEmail: connection?.email ?? null,
        redirectUri: redirectUri(`${proto}://${host}`),
      }}
      me={{ name: user.name, email: user.email }}
      flash={params.google ? { status: params.google, message: params.message } : null}
    />
  );
}

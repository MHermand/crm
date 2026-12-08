import { notFound } from "next/navigation";
import { z } from "zod";
import { LeadDetail } from "@/components/crm/LeadDetail";
import { leadDisplayName } from "@/lib/lead-name";
import { requireUser } from "@/server/auth";
import { getConnection, googleConfigured } from "@/server/google";
import { getLead, listBadges, listSources } from "@/server/queries";
import { getSettings } from "@/server/settings";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return { title: "Fiche" };
  const data = await getLead(id);
  return { title: data ? leadDisplayName(data.lead) : "Fiche introuvable" };
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireUser();
  const [data, badges, sources, connection, visio, workspace] = await Promise.all([
    getLead(id),
    listBadges(),
    listSources(),
    getConnection(user.id),
    getSettings("visio"),
    getSettings("workspace"),
  ]);
  if (!data) notFound();
  return (
    <LeadDetail
      lead={data.lead}
      interactions={data.interactions}
      badges={badges}
      sources={sources}
      google={{ configured: googleConfigured(), connectedEmail: connection?.email ?? null }}
      visio={visio}
      workspaceName={workspace.name}
      me={{ name: user.name, email: user.email }}
    />
  );
}

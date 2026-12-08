import { CrmBoard } from "@/components/crm/CrmBoard";
import { listBadges, listLeads, listSources } from "@/server/queries";

export const metadata = { title: "Pipeline" };

export default async function CrmPage() {
  const [leads, badges, sources] = await Promise.all([listLeads(), listBadges(), listSources()]);
  return <CrmBoard leads={leads} badges={badges} sources={sources} />;
}

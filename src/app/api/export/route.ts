import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { listBadges, listLeads } from "@/server/queries";
import { stageLabel } from "@/lib/pipeline";
import { toCsv } from "@/lib/csv";

/** Export de toutes les fiches en CSV (séparateur « ; », ouvrable dans Excel). */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const [leads, badges] = await Promise.all([listLeads(), listBadges()]);
  const badgeLabel = new Map(badges.map((b) => [b.id, b.label]));
  const csv = toCsv(
    ["Prénom", "Nom", "Email", "Téléphone", "Entreprise", "Fonction", "Ville", "Source", "Étape", "Qualification", "Prochaine action", "Date prochaine action", "Dernier échange", "LinkedIn", "Site web", "Notes", "Créé le"],
    leads.map((l) => [
      l.firstName, l.lastName, l.email, l.phone, l.company, l.jobTitle, l.city, l.source,
      stageLabel(l.status),
      l.badgeIds.map((id) => badgeLabel.get(id)).filter(Boolean).join(", "),
      l.nextAction, l.nextActionAt, l.lastInteractionAt, l.linkedinUrl, l.website, l.notes, l.createdAt,
    ]),
  );
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leads-${date}.csv"`,
    },
  });
}

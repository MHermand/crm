export interface NamedLead {
  firstName?: string | null;
  lastName?: string | null;
  company?: string | null;
  email?: string | null;
}

/** « Jean Dupont », sinon l'entreprise, sinon l'email. */
export function leadDisplayName(lead: NamedLead): string {
  const name = [lead.firstName, lead.lastName].map((s) => s?.trim()).filter(Boolean).join(" ");
  return name || lead.company?.trim() || lead.email?.trim() || "Sans nom";
}

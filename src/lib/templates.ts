import { format } from "date-fns";
import { fr } from "date-fns/locale";

/**
 * LES VARIABLES DES MESSAGES (titre et texte de l'invitation visio).
 *
 * `{{prenom}}` est remplacé par la valeur ; `{{entreprise|nom_complet}}`
 * prend la première valeur non vide de la liste ; une variable inconnue reste
 * telle quelle, pour qu'une faute de frappe se voie dans l'aperçu au lieu de
 * disparaître.
 */
export const TEMPLATE_VARIABLES = [
  { key: "prenom", label: "Prénom du lead" },
  { key: "nom", label: "Nom du lead" },
  { key: "nom_complet", label: "Prénom et nom du lead" },
  { key: "entreprise", label: "Entreprise du lead" },
  { key: "date", label: "Date du rendez-vous (mardi 9 décembre)" },
  { key: "heure", label: "Heure du rendez-vous (14:30)" },
  { key: "duree", label: "Durée (30 min)" },
  { key: "espace", label: "Nom de votre espace" },
  { key: "mon_nom", label: "Votre nom" },
  { key: "mon_email", label: "Votre email" },
] as const;

export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number]["key"];

export interface TemplateContext {
  lead: { firstName?: string | null; lastName?: string | null; company?: string | null };
  start?: Date | null;
  durationMinutes?: number | null;
  workspaceName?: string | null;
  me?: { name?: string | null; email?: string | null };
  /** Fuseau d'affichage de la date et de l'heure. */
  timeZone?: string;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** La date « vue » dans un fuseau donné, pour que le serveur (souvent en UTC)
 *  écrive la même heure que celle choisie par l'utilisateur. */
function inTimeZone(date: Date, timeZone?: string): Date {
  if (!timeZone) return date;
  const local = new Date(date.toLocaleString("en-US", { timeZone }));
  return Number.isNaN(local.getTime()) ? date : local;
}

export function templateValues(ctx: TemplateContext): Record<TemplateVariable, string> {
  const first = ctx.lead.firstName?.trim() ?? "";
  const last = ctx.lead.lastName?.trim() ?? "";
  const start = ctx.start ? inTimeZone(ctx.start, ctx.timeZone) : null;
  return {
    prenom: first,
    nom: last,
    nom_complet: [first, last].filter(Boolean).join(" "),
    entreprise: ctx.lead.company?.trim() ?? "",
    date: start ? format(start, "EEEE d MMMM", { locale: fr }) : "",
    heure: start ? format(start, "HH:mm") : "",
    duree: ctx.durationMinutes ? formatDuration(ctx.durationMinutes) : "",
    espace: ctx.workspaceName?.trim() ?? "",
    mon_nom: ctx.me?.name?.trim() ?? "",
    mon_email: ctx.me?.email?.trim() ?? "",
  };
}

const TOKEN = /\{\{\s*([a-z_|\s]+?)\s*\}\}/g;

export function renderTemplate(template: string, values: Record<string, string>): string {
  return template.replace(TOKEN, (whole, expr: string) => {
    const keys = expr.split("|").map((k) => k.trim());
    if (!keys.every((k) => k in values)) return whole;
    for (const k of keys) if (values[k]) return values[k];
    return "";
  });
}

/** Les variables écrites dans un modèle mais inconnues (fautes de frappe). */
export function unknownVariables(template: string): string[] {
  const known = new Set<string>(TEMPLATE_VARIABLES.map((v) => v.key));
  const found = new Set<string>();
  for (const m of template.matchAll(TOKEN)) {
    for (const k of m[1].split("|").map((s) => s.trim())) if (!known.has(k)) found.add(k);
  }
  return [...found];
}

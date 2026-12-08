/**
 * LES TYPES D'INTERACTION qu'on peut saisir à la main. `statut` n'en fait pas
 * partie : c'est la ligne que l'app écrit d'elle-même quand l'étape d'une
 * fiche change sans échange (glisser-déposer dans le kanban, sélecteur).
 */
export const INTERACTION_TYPES = [
  { value: "appel", label: "Appel" },
  { value: "email", label: "Email" },
  { value: "visio", label: "Visio" },
  { value: "rendez_vous", label: "Rendez-vous" },
  { value: "message", label: "Message" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "note", label: "Note" },
] as const;

export type InteractionType = (typeof INTERACTION_TYPES)[number]["value"] | "statut" | "suivi";

const LABELS: Record<string, string> = {
  ...Object.fromEntries(INTERACTION_TYPES.map((t) => [t.value, t.label])),
  statut: "Changement d'étape",
  suivi: "Suivi",
};

export function interactionLabel(type: string): string {
  return LABELS[type] ?? type;
}

const MANUAL = new Set<string>([...INTERACTION_TYPES.map((t) => t.value), "suivi"]);

export function isManualInteractionType(value: unknown): value is InteractionType {
  return typeof value === "string" && MANUAL.has(value);
}

/** Les types qui comptent comme un échange (la colonne « Dernier échange »). */
export function countsAsContact(type: string): boolean {
  return type !== "statut" && type !== "suivi" && type !== "note";
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Jours entiers écoulés depuis une date ; jamais négatif ; null sans date. */
export function daysSince(date: Date | string | null | undefined, now: number = Date.now()): number | null {
  if (!date) return null;
  const t = new Date(date).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now - t) / MS_PER_DAY));
}

/** « — », « Aujourd'hui », « 3 j », « +90 j ». */
export function lastContactLabel(date: Date | string | null | undefined, now: number = Date.now()): string {
  const d = daysSince(date, now);
  if (d === null) return "—";
  if (d === 0) return "Aujourd'hui";
  if (d > 90) return "+90 j";
  return `${d} j`;
}

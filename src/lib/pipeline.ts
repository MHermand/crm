/**
 * LES ÉTAPES DU PIPELINE — la seule liste, d'où dérivent le kanban, les
 * tuiles, les filtres et les sélecteurs. Pour adapter le CRM à un autre
 * métier, c'est ici qu'on renomme ou qu'on ajoute une étape (la valeur
 * `value` est ce qui est stocké en base : ne la changez pas sur des données
 * existantes sans migration).
 */
export const PIPELINE_STAGES = [
  { value: "nouveau", label: "Nouveau", inFunnel: true },
  { value: "contacte", label: "Contacté", inFunnel: true },
  { value: "qualifie", label: "Qualifié", inFunnel: true },
  { value: "opportunite", label: "Opportunité", inFunnel: true },
  { value: "client", label: "Client", inFunnel: true },
  { value: "perdu", label: "Perdu", inFunnel: false },
] as const;

export type LeadStatus = (typeof PIPELINE_STAGES)[number]["value"];

export const DEFAULT_STATUS: LeadStatus = "nouveau";

/** Les classes de chaque étape, écrites en entier pour que Tailwind les voie. */
export const STAGE_STYLES: Record<LeadStatus, { dot: string; badge: string; border: string }> = {
  nouveau: {
    dot: "bg-slate-400",
    badge: "bg-slate-100 text-slate-700",
    border: "border-t-slate-300",
  },
  contacte: {
    dot: "bg-sky-500",
    badge: "bg-sky-100 text-sky-700",
    border: "border-t-sky-400",
  },
  qualifie: {
    dot: "bg-blue-500",
    badge: "bg-blue-100 text-blue-700",
    border: "border-t-blue-400",
  },
  opportunite: {
    dot: "bg-indigo-500",
    badge: "bg-indigo-100 text-indigo-700",
    border: "border-t-indigo-400",
  },
  client: {
    dot: "bg-emerald-500",
    badge: "bg-emerald-100 text-emerald-700",
    border: "border-t-emerald-400",
  },
  perdu: {
    dot: "bg-rose-500",
    badge: "bg-rose-100 text-rose-700",
    border: "border-t-rose-400",
  },
};

const VALUES = new Set<string>(PIPELINE_STAGES.map((s) => s.value));

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === "string" && VALUES.has(value);
}

export function stageLabel(value: string | null | undefined): string {
  return PIPELINE_STAGES.find((s) => s.value === value)?.label ?? value ?? "—";
}

/** Une valeur inconnue (ancienne donnée, import) retombe sur le style neutre. */
export function stageStyle(value: string | null | undefined) {
  return isLeadStatus(value) ? STAGE_STYLES[value] : STAGE_STYLES.nouveau;
}

/**
 * Le compte par étape, dans l'ordre du pipeline, avec la part de chaque
 * étape dans le total des fiches.
 */
export function countByStage(statuses: readonly string[]) {
  const total = statuses.length;
  const counts = new Map<string, number>();
  for (const s of statuses) counts.set(s, (counts.get(s) ?? 0) + 1);
  return PIPELINE_STAGES.map((stage) => {
    const count = counts.get(stage.value) ?? 0;
    return {
      ...stage,
      count,
      share: total === 0 ? 0 : Math.round((count / total) * 100),
    };
  });
}

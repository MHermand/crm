/**
 * LES COULEURS PROPOSÉES pour les badges. Chaque classe est écrite en entier :
 * Tailwind ne génère que ce qu'il lit tel quel dans le code.
 */
export const BADGE_COLORS = {
  slate: { label: "Ardoise", icon: "text-slate-500", soft: "bg-slate-50 border-slate-200 text-slate-700", swatch: "bg-slate-500" },
  red: { label: "Rouge", icon: "text-red-500", soft: "bg-red-50 border-red-200 text-red-700", swatch: "bg-red-500" },
  orange: { label: "Orange", icon: "text-orange-500", soft: "bg-orange-50 border-orange-200 text-orange-700", swatch: "bg-orange-500" },
  amber: { label: "Ambre", icon: "text-amber-500", soft: "bg-amber-50 border-amber-200 text-amber-700", swatch: "bg-amber-500" },
  green: { label: "Vert", icon: "text-green-600", soft: "bg-green-50 border-green-200 text-green-700", swatch: "bg-green-600" },
  emerald: { label: "Émeraude", icon: "text-emerald-500", soft: "bg-emerald-50 border-emerald-200 text-emerald-700", swatch: "bg-emerald-500" },
  teal: { label: "Sarcelle", icon: "text-teal-500", soft: "bg-teal-50 border-teal-200 text-teal-700", swatch: "bg-teal-500" },
  cyan: { label: "Cyan", icon: "text-cyan-500", soft: "bg-cyan-50 border-cyan-200 text-cyan-700", swatch: "bg-cyan-500" },
  sky: { label: "Ciel", icon: "text-sky-500", soft: "bg-sky-50 border-sky-200 text-sky-700", swatch: "bg-sky-500" },
  blue: { label: "Bleu", icon: "text-blue-500", soft: "bg-blue-50 border-blue-200 text-blue-700", swatch: "bg-blue-500" },
  indigo: { label: "Indigo", icon: "text-indigo-500", soft: "bg-indigo-50 border-indigo-200 text-indigo-700", swatch: "bg-indigo-500" },
  violet: { label: "Violet", icon: "text-violet-500", soft: "bg-violet-50 border-violet-200 text-violet-700", swatch: "bg-violet-500" },
  purple: { label: "Pourpre", icon: "text-purple-500", soft: "bg-purple-50 border-purple-200 text-purple-700", swatch: "bg-purple-500" },
  pink: { label: "Rose", icon: "text-pink-500", soft: "bg-pink-50 border-pink-200 text-pink-700", swatch: "bg-pink-500" },
  rose: { label: "Framboise", icon: "text-rose-500", soft: "bg-rose-50 border-rose-200 text-rose-700", swatch: "bg-rose-500" },
} as const;

export type BadgeColor = keyof typeof BADGE_COLORS;

export const BADGE_COLOR_KEYS = Object.keys(BADGE_COLORS) as BadgeColor[];

export function badgeColor(key: string) {
  return BADGE_COLORS[key as BadgeColor] ?? BADGE_COLORS.slate;
}

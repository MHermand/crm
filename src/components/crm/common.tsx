"use client";

import { createElement } from "react";
import type { Badge } from "@/db/schema";
import { badgeColor } from "@/lib/badge-colors";
import { badgeIcon } from "@/lib/badge-icons";
import { stageLabel, stageStyle } from "@/lib/pipeline";
import { cn, initials } from "@/lib/utils";

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const style = stageStyle(status);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", style.badge, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      {stageLabel(status)}
    </span>
  );
}

/** L'icône d'un badge, d'après sa clé dans le catalogue. */
export function BadgeGlyph({ icon, className, label }: { icon: string; className?: string; label?: string }) {
  return createElement(badgeIcon(icon), { className, "aria-label": label, "aria-hidden": label ? undefined : true });
}

/** Les badges d'une fiche, en icônes colorées (libellé au survol). */
export function BadgeIcons({ ids, badges, className }: { ids: string[]; badges: Badge[]; className?: string }) {
  const active = badges.filter((b) => ids.includes(b.id));
  if (active.length === 0) return null;
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {active.map((b) => (
        <span key={b.id} title={b.label} className="inline-flex">
          <BadgeGlyph icon={b.icon} label={b.label} className={cn("h-3.5 w-3.5", badgeColor(b.color).icon)} />
        </span>
      ))}
    </span>
  );
}

const TINTS = [
  "bg-indigo-100 text-indigo-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-teal-100 text-teal-700",
  "bg-amber-100 text-amber-800",
  "bg-rose-100 text-rose-700",
];

export function LeadAvatar({
  id,
  parts,
  className,
}: {
  id: string;
  parts: (string | null | undefined)[];
  className?: string;
}) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997;
  return (
    <span
      aria-hidden
      className={cn("inline-grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold", TINTS[h % TINTS.length], className)}
    >
      {initials(parts)}
    </span>
  );
}

export { leadDisplayName as leadName } from "@/lib/lead-name";

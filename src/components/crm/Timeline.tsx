"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  CalendarCheck,
  CircleCheck,
  ExternalLink,
  Mail,
  MessageCircle,
  Phone,
  StickyNote,
  Trash2,
  Video,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { deleteInteraction } from "@/actions/interactions";
import type { Interaction } from "@/db/schema";
import { formatFull, formatWhen } from "@/lib/format";
import { interactionLabel } from "@/lib/interactions";
import { cn } from "@/lib/utils";
import { StatusPill } from "./common";

function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.5h4v11H3v-11Zm7 0h3.8v1.6h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1v5.35h-4v-4.74c0-1.13-.02-2.59-1.58-2.59-1.58 0-1.82 1.23-1.82 2.5v4.83h-4v-11Z" />
    </svg>
  );
}

const ICONS: Record<string, LucideIcon | typeof LinkedinIcon> = {
  appel: Phone,
  email: Mail,
  visio: Video,
  rendez_vous: CalendarCheck,
  message: MessageCircle,
  linkedin: LinkedinIcon,
  note: StickyNote,
  statut: ArrowRightLeft,
  suivi: CircleCheck,
};

export type TimelineItem = Interaction & { authorName: string | null };

export function Timeline({ items }: { items: TimelineItem[] }) {
  if (items.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Aucun échange pour l&apos;instant. Ajoutez la première interaction pour démarrer l&apos;historique.
      </p>
    );
  }
  return (
    <ol className="relative space-y-1">
      {items.map((item, i) => (
        <TimelineRow key={item.id} item={item} last={i === items.length - 1} />
      ))}
    </ol>
  );
}

function TimelineRow({ item, last }: { item: TimelineItem; last: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const Icon = ICONS[item.type] ?? StickyNote;
  const system = item.type === "statut";

  function remove() {
    if (!window.confirm("Supprimer cette ligne de l'historique ? Les événements Google déjà créés restent dans l'agenda.")) return;
    startTransition(async () => {
      const res = await deleteInteraction(item.id);
      if (!res.ok) toast.error(res.error);
      else router.refresh();
    });
  }

  return (
    <li className={cn("group relative flex gap-3 pb-4", pending && "opacity-50")}>
      {!last && <span className="absolute left-[15px] top-9 bottom-0 w-px bg-border" aria-hidden />}
      <span
        className={cn(
          "relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border",
          system ? "bg-muted text-muted-foreground" : "bg-accent text-accent-foreground",
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm">
            <span className="font-semibold">{interactionLabel(item.type)}</span>
            <span className="text-muted-foreground" title={formatFull(item.occurredAt)}>
              {" "}
              · {formatWhen(item.occurredAt)}
              {item.authorName && ` · ${item.authorName}`}
            </span>
          </p>
          <button
            type="button"
            onClick={remove}
            className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-destructive focus:opacity-100 group-hover:opacity-100"
            title="Supprimer"
            aria-label="Supprimer cette ligne"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {item.statusAfter && (
          <div className="mt-1.5 flex items-center gap-1.5">
            {item.statusBefore && <StatusPill status={item.statusBefore} />}
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            <StatusPill status={item.statusAfter} />
          </div>
        )}

        {item.comment && <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{item.comment}</p>}

        {(item.nextAction || item.nextActionAt) && (
          <p className="mt-1.5 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Prochaine action :</span> {item.nextAction}
            {item.nextActionAt && ` · ${formatWhen(item.nextActionAt)}`}
          </p>
        )}

        {(item.googleReminderUrl || item.googleMeetingUrl || item.meetUrl) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {item.googleReminderUrl && <ExtLink href={item.googleReminderUrl}>Rappel dans l&apos;agenda</ExtLink>}
            {item.googleMeetingUrl && <ExtLink href={item.googleMeetingUrl}>Invitation visio</ExtLink>}
            {item.meetUrl && <ExtLink href={item.meetUrl}>Rejoindre Meet</ExtLink>}
          </div>
        )}
      </div>
    </li>
  );
}

function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs font-medium text-primary hover:bg-accent"
    >
      {children}
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  ArrowLeft,
  Award,
  Building2,
  CalendarClock,
  Check,
  ContactRound,
  Ellipsis,
  Globe,
  History,
  Mail,
  MapPin,
  Megaphone,
  NotebookPen,
  Pencil,
  Phone,
  Plus,
  Settings,
  Trash2,
  Briefcase,
  Video,
  Link2,
} from "lucide-react";
import { toast } from "sonner";
import { completeNextAction, deleteLead, setLeadStatus, toggleLeadBadge, updateLeadNotes } from "@/actions/leads";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { Textarea } from "@/components/ui/field";
import type { Badge } from "@/db/schema";
import { badgeColor } from "@/lib/badge-colors";
import { formatFull, formatWhen, isOverdue } from "@/lib/format";
import { lastContactLabel } from "@/lib/interactions";
import { PIPELINE_STAGES, stageStyle } from "@/lib/pipeline";
import type { VisioSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import type { LeadWithBadges } from "@/server/queries";
import { BadgeGlyph, LeadAvatar, leadName } from "./common";
import { InteractionForm, type GoogleState } from "./InteractionForm";
import { LeadFormDialog } from "./LeadFormDialog";
import { Timeline, type TimelineItem } from "./Timeline";

export function LeadDetail({
  lead,
  interactions,
  badges,
  sources,
  google,
  visio,
  workspaceName,
  me,
}: {
  lead: LeadWithBadges;
  interactions: TimelineItem[];
  badges: Badge[];
  sources: string[];
  google: GoogleState;
  visio: VisioSettings;
  workspaceName: string;
  me: { name: string; email: string };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [panel, setPanel] = useState<null | "interaction" | "visio">(null);
  const [editing, setEditing] = useState(false);
  // L'étape choisie s'affiche tout de suite, avant la réponse du serveur.
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const status = pendingStatus ?? lead.status;

  function changeStatus(next: string) {
    setPendingStatus(next);
    startTransition(async () => {
      const res = await setLeadStatus(lead.id, next);
      if (!res.ok) toast.error(res.error);
      else router.refresh();
      setPendingStatus(null);
    });
  }

  function remove() {
    if (!window.confirm(`Supprimer définitivement la fiche « ${leadName(lead)} » et tout son historique ?`)) return;
    startTransition(async () => {
      const res = await deleteLead(lead.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Fiche supprimée");
      router.push("/crm");
    });
  }

  const style = stageStyle(status);
  const subtitle = [lead.jobTitle, lead.firstName || lead.lastName ? lead.company : null].filter(Boolean).join(" · ");

  return (
    <div className="space-y-6">
      <Link href="/crm" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Pipeline
      </Link>

      {/* En-tête : qui, où en est-on, et les deux gestes du quotidien */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <LeadAvatar
            id={lead.id}
            parts={[lead.firstName, lead.lastName].some(Boolean) ? [lead.firstName, lead.lastName] : [lead.company]}
            className="h-12 w-12 text-sm"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{leadName(lead)}</h1>
              <label className={cn("relative inline-flex items-center rounded-full", style.badge)}>
                <span className={cn("pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full", style.dot)} />
                <select
                  value={status}
                  onChange={(e) => changeStatus(e.target.value)}
                  disabled={pending}
                  aria-label="Étape du pipeline"
                  className="cursor-pointer appearance-none rounded-full bg-transparent py-1 pl-6 pr-3 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {PIPELINE_STAGES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {subtitle && <p className="mt-0.5 truncate text-sm text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setPanel("visio")}>
            <Video /> Planifier une visio
          </Button>
          <Button onClick={() => setPanel("interaction")}>
            <Plus /> Ajouter une interaction
          </Button>
          <Dropdown>
            <DropdownTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Plus d'actions">
                <Ellipsis />
              </Button>
            </DropdownTrigger>
            <DropdownContent>
              <DropdownItem onSelect={() => setEditing(true)}>
                <Pencil /> Modifier la fiche
              </DropdownItem>
              <DropdownSeparator />
              <DropdownItem destructive onSelect={remove}>
                <Trash2 /> Supprimer la fiche
              </DropdownItem>
            </DropdownContent>
          </Dropdown>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-6">
          <NextActionCard lead={lead} onPlan={() => setPanel("interaction")} />
          <ContactCard lead={lead} onEdit={() => setEditing(true)} />
          <QualificationCard leadId={lead.id} activeIds={lead.badgeIds} badges={badges} />
          <NotesCard leadId={lead.id} notes={lead.notes ?? ""} />
        </div>
        <Panel
          icon={History}
          title={`Historique (${interactions.length})`}
          action={
            <Button size="sm" variant="ghost" onClick={() => setPanel("interaction")}>
              <Plus /> Ajouter
            </Button>
          }
        >
          <Timeline items={interactions} />
        </Panel>
      </div>

      <Dialog open={panel !== null} onOpenChange={(o) => !o && setPanel(null)}>
        {panel && (
          <DialogContent
            side="right"
            title={panel === "visio" ? "Planifier une visio" : "Nouvelle interaction"}
            description={leadName(lead)}
          >
            <InteractionForm
              key={panel}
              lead={lead}
              google={google}
              visio={visio}
              workspaceName={workspaceName}
              me={me}
              preset={panel === "visio" ? "visio" : undefined}
              onSaved={() => setPanel(null)}
            />
          </DialogContent>
        )}
      </Dialog>

      <LeadFormDialog lead={lead} sources={sources} open={editing} onOpenChange={setEditing} />
    </div>
  );
}

function NextActionCard({ lead, onPlan }: { lead: LeadWithBadges; onPlan: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const has = Boolean(lead.nextAction || lead.nextActionAt);
  const late = isOverdue(lead.nextActionAt);

  function done() {
    startTransition(async () => {
      const res = await completeNextAction(lead.id);
      if (!res.ok) toast.error(res.error);
      else {
        toast.success("Action marquée comme faite");
        router.refresh();
      }
    });
  }

  return (
    <Panel icon={CalendarClock} title="Prochaine action" className={cn(late && "border-destructive/40")}>
      {has ? (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium">{lead.nextAction}</p>
            {lead.nextActionAt && (
              <p className={cn("mt-0.5 text-sm", late ? "font-semibold text-destructive" : "text-muted-foreground")} title={formatFull(lead.nextActionAt)}>
                {formatWhen(lead.nextActionAt)}
                {late && " · en retard"}
              </p>
            )}
          </div>
          <Button size="sm" variant="outline" onClick={done} disabled={pending}>
            <Check /> Fait
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">Aucune action prévue.</p>
          <Button size="sm" variant="outline" onClick={onPlan}>
            <Plus /> Planifier
          </Button>
        </div>
      )}
      <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">Dernier échange : {lastContactLabel(lead.lastInteractionAt)}</p>
    </Panel>
  );
}

function ContactCard({ lead, onEdit }: { lead: LeadWithBadges; onEdit: () => void }) {
  const rows: { icon: React.ComponentType<{ className?: string }>; label: string; value: string | null; href?: string; external?: boolean }[] = [
    { icon: Mail, label: "Email", value: lead.email, href: lead.email ? `mailto:${lead.email}` : undefined },
    { icon: Phone, label: "Téléphone", value: lead.phone, href: lead.phone ? `tel:${lead.phone.replace(/\s/g, "")}` : undefined },
    { icon: Building2, label: "Entreprise", value: lead.company },
    { icon: Briefcase, label: "Fonction", value: lead.jobTitle },
    { icon: MapPin, label: "Ville", value: lead.city },
    { icon: Megaphone, label: "Source", value: lead.source },
    { icon: Link2, label: "LinkedIn", value: lead.linkedinUrl ? lead.linkedinUrl.replace(/^https?:\/\/(www\.)?/, "") : null, href: lead.linkedinUrl ?? undefined, external: true },
    { icon: Globe, label: "Site web", value: lead.website ? lead.website.replace(/^https?:\/\/(www\.)?/, "") : null, href: lead.website ?? undefined, external: true },
  ];
  return (
    <Panel
      icon={ContactRound}
      title="Coordonnées"
      action={
        <Button size="sm" variant="ghost" onClick={onEdit}>
          <Pencil /> Modifier
        </Button>
      }
    >
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {rows.map(({ icon: Icon, label, value, href, external }) => (
          <div key={label} className="flex min-w-0 items-start gap-2.5">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <dt className="sr-only">{label}</dt>
              <dd className="truncate text-sm" title={value ?? undefined}>
                {value ? (
                  href ? (
                    <a href={href} className="text-primary hover:underline" {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                      {value}
                    </a>
                  ) : (
                    value
                  )
                ) : (
                  <span className="text-muted-foreground">{label} —</span>
                )}
              </dd>
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">Fiche créée le {formatFull(lead.createdAt)}</p>
    </Panel>
  );
}

/**
 * LA QUALIFICATION : les badges définis dans les Paramètres, posés ou retirés
 * d'un clic. Plein quand il est posé, en contour sinon.
 */
function QualificationCard({ leadId, activeIds, badges }: { leadId: string; activeIds: string[]; badges: Badge[] }) {
  const router = useRouter();
  // Les clics en cours, affichés avant la réponse du serveur.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [, startTransition] = useTransition();
  const isOn = (id: string) => overrides[id] ?? activeIds.includes(id);

  function toggle(badge: Badge) {
    const on = !isOn(badge.id);
    setOverrides((o) => ({ ...o, [badge.id]: on }));
    startTransition(async () => {
      const res = await toggleLeadBadge(leadId, badge.id, on);
      if (!res.ok) toast.error(res.error);
      else router.refresh();
      setOverrides((o) => {
        const rest = { ...o };
        delete rest[badge.id];
        return rest;
      });
    });
  }

  return (
    <Panel
      icon={Award}
      title="Qualification"
      action={
        <Link href="/parametres#qualification" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          <Settings className="h-3.5 w-3.5" /> Configurer
        </Link>
      }
    >
      {badges.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucun badge défini.{" "}
          <Link href="/parametres#qualification" className="font-medium text-primary hover:underline">
            Créer des badges
          </Link>
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {badges.map((b) => {
            const on = isOn(b.id);
            const color = badgeColor(b.color);
            return (
              <button
                key={b.id}
                type="button"
                aria-pressed={on}
                title={b.description ?? b.label}
                onClick={() => toggle(b)}
                className={cn(
                  "flex h-9 min-w-0 items-center gap-2 rounded-lg border px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? cn(color.soft, "font-semibold") : "bg-card font-medium text-muted-foreground hover:border-primary/30 hover:text-foreground",
                )}
              >
                <BadgeGlyph icon={b.icon} className={cn("h-4 w-4 shrink-0", color.icon, !on && "opacity-50")} />
                <span className="truncate">{b.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

function NotesCard({ leadId, notes }: { leadId: string; notes: string }) {
  const [value, setValue] = useState(notes);
  const [saved, setSaved] = useState(notes);
  const [pending, startTransition] = useTransition();
  // Les notes changées ailleurs (autre onglet) remplacent la saisie affichée.
  const [prevNotes, setPrevNotes] = useState(notes);
  if (notes !== prevNotes) {
    setPrevNotes(notes);
    setValue(notes);
    setSaved(notes);
  }

  function save() {
    if (value === saved) return;
    startTransition(async () => {
      const res = await updateLeadNotes(leadId, value);
      if (!res.ok) toast.error(res.error);
      else {
        setSaved(value);
        toast.success("Notes enregistrées");
      }
    });
  }

  return (
    <Panel icon={NotebookPen} title="Notes" action={pending ? <span className="text-xs text-muted-foreground">Enregistrement…</span> : null}>
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        rows={5}
        placeholder="Contexte, besoins, personnes clés… (enregistré automatiquement)"
        aria-label="Notes"
      />
    </Panel>
  );
}

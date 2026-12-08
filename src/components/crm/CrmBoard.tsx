"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Download, Kanban, Plus, Search, Table2, X } from "lucide-react";
import { toast } from "sonner";
import { setLeadStatus } from "@/actions/leads";
import { Button, buttonClasses } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import type { Badge } from "@/db/schema";
import { isOverdue, formatWhen } from "@/lib/format";
import { daysSince, lastContactLabel } from "@/lib/interactions";
import { countByStage, PIPELINE_STAGES, stageStyle } from "@/lib/pipeline";
import { cn } from "@/lib/utils";
import type { LeadWithBadges } from "@/server/queries";
import { BadgeIcons, LeadAvatar, leadName, StatusPill } from "./common";
import { LeadFormDialog } from "./LeadFormDialog";

type View = "table" | "kanban";
type SortKey = "updated" | "name" | "lastContact" | "nextAction";

function normalize(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function CrmBoard({ leads: initial, badges, sources }: { leads: LeadWithBadges[]; badges: Badge[]; sources: string[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Les étapes changées par glisser-déposer, affichées tout de suite, avant
  // même la réponse du serveur.
  const [moved, setMoved] = useState<Record<string, string>>({});
  const leads = useMemo(
    () => initial.map((l) => (moved[l.id] && moved[l.id] !== l.status ? { ...l, status: moved[l.id] } : l)),
    [initial, moved],
  );

  const [view, setView] = useState<View>("table");
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<string | null>(null);
  const [badge, setBadge] = useState("");
  const [onlyDue, setOnlyDue] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "updated", dir: -1 });

  const tiles = useMemo(() => countByStage(leads.map((l) => l.status)), [leads]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    const now = new Date();
    const list = leads.filter((l) => {
      if (stage && view === "table" && l.status !== stage) return false;
      if (badge && !l.badgeIds.includes(badge)) return false;
      if (onlyDue && !(l.nextActionAt && isOverdue(l.nextActionAt, now))) return false;
      if (!q) return true;
      return normalize([l.firstName, l.lastName, l.company, l.email, l.phone, l.city, l.source].filter(Boolean).join(" ")).includes(q);
    });
    const val = (l: LeadWithBadges): number | string => {
      switch (sort.key) {
        case "name":
          return normalize(leadName(l));
        case "lastContact":
          return daysSince(l.lastInteractionAt) ?? Number.MAX_SAFE_INTEGER;
        case "nextAction":
          return l.nextActionAt ? new Date(l.nextActionAt).getTime() : Number.MAX_SAFE_INTEGER;
        default:
          return -new Date(l.updatedAt).getTime();
      }
    };
    return [...list].sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * (sort.key === "updated" ? 1 : sort.dir);
    });
  }, [leads, query, stage, badge, onlyDue, sort, view]);

  function moveLead(id: string, status: string) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.status === status) return;
    setMoved((m) => ({ ...m, [id]: status }));
    startTransition(async () => {
      const res = await setLeadStatus(id, status);
      if (!res.ok) {
        toast.error(res.error);
        setMoved((m) => ({ ...m, [id]: lead.status }));
        return;
      }
      router.refresh();
    });
  }

  const filtersOn = Boolean(query || badge || onlyDue || stage);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pipeline</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {leads.length} fiche{leads.length > 1 ? "s" : ""} · cliquez une étape pour filtrer
          </p>
        </div>
        <div className="flex gap-2">
          <a href="/api/export" className={buttonClasses("outline")}>
            <Download /> Exporter
          </a>
          <LeadFormDialog
            sources={sources}
            trigger={
              <Button>
                <Plus /> Nouveau lead
              </Button>
            }
          />
        </div>
      </div>

      {/* Les tuiles du pipeline */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => {
          const active = stage === t.value;
          return (
            <button
              key={t.value}
              type="button"
              onClick={() => {
                setStage(active ? null : t.value);
                setView("table");
              }}
              aria-pressed={active}
              aria-label={`${t.label} : ${t.count} fiche${t.count > 1 ? "s" : ""}`}
              className={cn(
                "rounded-xl border border-t-4 bg-card p-4 text-left shadow-sm transition-all hover:shadow-md",
                stageStyle(t.value).border,
                active && "ring-2 ring-primary",
                !t.inFunnel && "opacity-80",
              )}
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{t.count}</p>
              <p className="text-xs text-muted-foreground">{t.share} % des fiches</p>
            </button>
          );
        })}
      </div>

      {/* Recherche, filtres, vue */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un nom, une entreprise, un email, un téléphone…"
            className="pl-9"
            aria-label="Rechercher"
          />
        </div>
        <div className="w-52">
          <Select value={badge} onChange={(e) => setBadge(e.target.value)} aria-label="Filtrer par badge">
            <option value="">Toutes les qualifications</option>
            {badges.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </Select>
        </div>
        <Button variant={onlyDue ? "primary" : "outline"} onClick={() => setOnlyDue((v) => !v)} aria-pressed={onlyDue}>
          Relances en retard
        </Button>
        {filtersOn && (
          <Button
            variant="ghost"
            onClick={() => {
              setQuery("");
              setBadge("");
              setOnlyDue(false);
              setStage(null);
            }}
          >
            <X /> Effacer
          </Button>
        )}
        <div className="ml-auto inline-flex rounded-lg border bg-card p-0.5">
          {(
            [
              { v: "table", label: "Tableau", icon: Table2 },
              { v: "kanban", label: "Kanban", icon: Kanban },
            ] as const
          ).map(({ v, label, icon: Icon }) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium",
                view === v ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      {leads.length === 0 ? (
        <EmptyState sources={sources} />
      ) : view === "table" ? (
        <LeadTable leads={filtered} badges={badges} sort={sort} onSort={setSort} />
      ) : (
        <LeadKanban leads={filtered} badges={badges} onMove={moveLead} />
      )}
    </div>
  );
}

function EmptyState({ sources }: { sources: string[] }) {
  return (
    <div className="rounded-xl border border-dashed bg-card px-6 py-16 text-center">
      <p className="text-base font-medium">Aucune fiche pour l&apos;instant</p>
      <p className="mt-1 text-sm text-muted-foreground">Créez votre premier lead pour démarrer le pipeline.</p>
      <div className="mt-5">
        <LeadFormDialog
          sources={sources}
          trigger={
            <Button>
              <Plus /> Nouveau lead
            </Button>
          }
        />
      </div>
    </div>
  );
}

function SortHeader({
  label,
  k,
  sort,
  onSort,
  className,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; dir: 1 | -1 };
  onSort: (s: { key: SortKey; dir: 1 | -1 }) => void;
  className?: string;
}) {
  const active = sort.key === k;
  return (
    <th className={cn("px-4 py-3 font-semibold", className)}>
      <button
        type="button"
        onClick={() => onSort(active && sort.dir === 1 ? { key: k, dir: -1 } : active ? { key: "updated", dir: -1 } : { key: k, dir: 1 })}
        className="inline-flex items-center gap-1 hover:text-foreground"
      >
        {label}
        {active && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );
}

function LeadTable({
  leads,
  badges,
  sort,
  onSort,
}: {
  leads: LeadWithBadges[];
  badges: Badge[];
  sort: { key: SortKey; dir: 1 | -1 };
  onSort: (s: { key: SortKey; dir: 1 | -1 }) => void;
}) {
  const router = useRouter();
  const now = new Date();
  if (leads.length === 0) {
    return <p className="rounded-xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground">Aucune fiche ne correspond à ces filtres.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <SortHeader label="Lead" k="name" sort={sort} onSort={onSort} />
            <th className="px-4 py-3 font-semibold">Étape</th>
            <th className="px-4 py-3 font-semibold">Qualification</th>
            <th className="px-4 py-3 font-semibold">Source</th>
            <SortHeader label="Dernier échange" k="lastContact" sort={sort} onSort={onSort} />
            <SortHeader label="Prochaine action" k="nextAction" sort={sort} onSort={onSort} />
          </tr>
        </thead>
        <tbody className="divide-y">
          {leads.map((l) => {
            const late = isOverdue(l.nextActionAt, now);
            return (
              <tr
                key={l.id}
                onClick={() => router.push(`/crm/${l.id}`)}
                className="cursor-pointer transition-colors hover:bg-muted/50"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <LeadAvatar id={l.id} parts={[l.firstName, l.lastName].some(Boolean) ? [l.firstName, l.lastName] : [l.company]} />
                    <div className="min-w-0">
                      <Link href={`/crm/${l.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                        {leadName(l)}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {[l.jobTitle, l.firstName || l.lastName ? l.company : null].filter(Boolean).join(" · ") || l.email || " "}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={l.status} />
                </td>
                <td className="px-4 py-3">
                  <BadgeIcons ids={l.badgeIds} badges={badges} />
                </td>
                <td className="px-4 py-3 text-muted-foreground">{l.source || "—"}</td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground" title={l.lastInteractionAt ? new Date(l.lastInteractionAt).toLocaleString("fr-FR") : undefined}>
                  {lastContactLabel(l.lastInteractionAt)}
                </td>
                <td className="px-4 py-3">
                  {l.nextAction || l.nextActionAt ? (
                    <div className="min-w-0">
                      <p className="max-w-[260px] truncate">{l.nextAction}</p>
                      {l.nextActionAt && (
                        <p className={cn("text-xs", late ? "font-semibold text-destructive" : "text-muted-foreground")}>
                          {formatWhen(l.nextActionAt)}
                          {late && " · en retard"}
                        </p>
                      )}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function LeadKanban({ leads, badges, onMove }: { leads: LeadWithBadges[]; badges: Badge[]; onMove: (id: string, status: string) => void }) {
  const [over, setOver] = useState<string | null>(null);
  const now = new Date();
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {PIPELINE_STAGES.map((stage) => {
        const items = leads.filter((l) => l.status === stage.value);
        return (
          <div
            key={stage.value}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(stage.value);
            }}
            onDragLeave={() => setOver((o) => (o === stage.value ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = e.dataTransfer.getData("text/lead-id");
              if (id) onMove(id, stage.value);
            }}
            className={cn(
              "flex min-w-[160px] flex-1 flex-col rounded-xl border border-t-4 bg-muted/60 transition-colors",
              stageStyle(stage.value).border,
              over === stage.value && "bg-accent",
            )}
          >
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-sm font-semibold">{stage.label}</span>
              <span className="rounded-full bg-card px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">{items.length}</span>
            </div>
            <div className="flex min-h-[120px] flex-1 flex-col gap-2 px-2 pb-2">
              {items.map((l) => {
                const late = isOverdue(l.nextActionAt, now);
                return (
                  <Link
                    key={l.id}
                    href={`/crm/${l.id}`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/lead-id", l.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    className="block cursor-grab rounded-lg border bg-card p-3 shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium leading-snug">{leadName(l)}</p>
                      <BadgeIcons ids={l.badgeIds} badges={badges} className="pt-0.5" />
                    </div>
                    {(l.firstName || l.lastName) && l.company && <p className="mt-0.5 truncate text-xs text-muted-foreground">{l.company}</p>}
                    {(l.nextAction || l.nextActionAt) && (
                      <p className={cn("mt-2 truncate text-xs", late ? "font-semibold text-destructive" : "text-muted-foreground")}>
                        → {l.nextAction}
                        {l.nextActionAt && ` · ${formatWhen(l.nextActionAt)}`}
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Award, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createBadge, deleteBadge, moveBadge, updateBadge } from "@/actions/settings";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/field";
import type { Badge } from "@/db/schema";
import { BADGE_COLOR_KEYS, BADGE_COLORS, badgeColor } from "@/lib/badge-colors";
import { BADGE_ICONS } from "@/lib/badge-icons";
import { BadgeGlyph } from "@/components/crm/common";
import { cn } from "@/lib/utils";

/**
 * LA QUALIFICATION, CONFIGURABLE : chaque badge a un nom, une icône et une
 * couleur. Ce sont eux qu'on pose d'un clic sur une fiche, et qu'on retrouve
 * en icônes dans le tableau et le kanban.
 */
export function QualificationSection({ badges, usage }: { badges: Badge[]; usage: Record<string, number> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<Badge | "new" | null>(null);

  function run(action: () => Promise<{ ok: boolean; error?: string }>, success?: string) {
    startTransition(async () => {
      const res = await action();
      if (!res.ok) toast.error(res.error ?? "Erreur");
      else {
        if (success) toast.success(success);
        router.refresh();
      }
    });
  }

  return (
    <section id="qualification" className="scroll-mt-6">
      <Panel
        icon={Award}
        title="Qualification"
        action={
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> Ajouter un badge
          </Button>
        }
      >
        <p className="mb-4 text-sm text-muted-foreground">
          Les badges qualifient un lead d&apos;un coup d&apos;œil (décideur, budget validé…). Ils se posent d&apos;un clic sur la fiche et servent de
          filtre dans le pipeline.
        </p>
        {badges.length === 0 ? (
          <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">Aucun badge. Ajoutez-en un pour commencer.</p>
        ) : (
          <ul className={cn("divide-y rounded-lg border", pending && "opacity-60")}>
            {badges.map((b, i) => {
              const color = badgeColor(b.color);
              const n = usage[b.id] ?? 0;
              return (
                <li key={b.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className={cn("inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-[13px] font-semibold", color.soft)}>
                    <BadgeGlyph icon={b.icon} className={cn("h-4 w-4", color.icon)} />
                    {b.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    {b.description && <p className="truncate text-sm text-muted-foreground">{b.description}</p>}
                    <p className="text-xs text-muted-foreground">
                      {n} fiche{n > 1 ? "s" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <Button size="icon-sm" variant="ghost" aria-label="Monter" disabled={i === 0} onClick={() => run(() => moveBadge(b.id, "up"))}>
                      <ArrowUp />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Descendre"
                      disabled={i === badges.length - 1}
                      onClick={() => run(() => moveBadge(b.id, "down"))}
                    >
                      <ArrowDown />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Modifier ${b.label}`} onClick={() => setEditing(b)}>
                      <Pencil />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Supprimer ${b.label}`}
                      className="hover:text-destructive"
                      onClick={() => {
                        const warn = n > 0 ? ` Il sera retiré des ${n} fiche${n > 1 ? "s" : ""} qui le portent.` : "";
                        if (window.confirm(`Supprimer le badge « ${b.label} » ?${warn}`)) run(() => deleteBadge(b.id), "Badge supprimé");
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <BadgeDialog
        badge={editing === "new" ? null : editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          router.refresh();
        }}
      />
    </section>
  );
}

function BadgeDialog({ badge, open, onClose, onSaved }: { badge: Badge | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {open && (
        <DialogContent title={badge ? "Modifier le badge" : "Nouveau badge"}>
          <BadgeForm key={badge?.id ?? "new"} badge={badge} onCancel={onClose} onSaved={onSaved} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function BadgeForm({ badge, onCancel, onSaved }: { badge: Badge | null; onCancel: () => void; onSaved: () => void }) {
  const [label, setLabel] = useState(badge?.label ?? "");
  const [description, setDescription] = useState(badge?.description ?? "");
  const [icon, setIcon] = useState(badge?.icon ?? "star");
  const [color, setColor] = useState<string>(badge?.color ?? "blue");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const c = badgeColor(color);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const input = { label, description, icon, color };
          const res = badge ? await updateBadge(badge.id, input) : await createBadge(input);
          if (!res.ok) setError(res.error);
          else {
            toast.success(badge ? "Badge modifié" : "Badge créé");
            onSaved();
          }
        });
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="badge-label">Nom du badge</Label>
          <Input id="badge-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} required autoFocus />
        </div>
        <div>
          <Label>Aperçu</Label>
          <span className={cn("inline-flex h-9 max-w-full items-center gap-2 rounded-lg border px-3 text-[13px] font-semibold", c.soft)}>
            <BadgeGlyph icon={icon} className={cn("h-4 w-4 shrink-0", c.icon)} />
            <span className="truncate">{label || "Nom du badge"}</span>
          </span>
        </div>
      </div>
      <div>
        <Label htmlFor="badge-desc">Description (affichée au survol, facultative)</Label>
        <Input id="badge-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={160} />
      </div>
      <div>
        <Label>Icône</Label>
        <div className="grid grid-cols-9 gap-1.5" role="radiogroup" aria-label="Icône">
          {Object.entries(BADGE_ICONS).map(([key, { icon: I, label: name }]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={icon === key}
              aria-label={name}
              title={name}
              onClick={() => setIcon(key)}
              className={cn(
                "grid h-9 place-items-center rounded-lg border transition-colors",
                icon === key ? "border-primary bg-accent ring-2 ring-primary/30" : "bg-card hover:bg-muted",
              )}
            >
              <I className={cn("h-4 w-4", icon === key ? c.icon : "text-muted-foreground")} />
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>Couleur</Label>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur">
          {BADGE_COLOR_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={color === key}
              aria-label={BADGE_COLORS[key].label}
              title={BADGE_COLORS[key].label}
              onClick={() => setColor(key)}
              className={cn(
                "h-7 w-7 rounded-full transition-transform",
                BADGE_COLORS[key].swatch,
                color === key ? "scale-110 ring-2 ring-offset-2 ring-foreground/60" : "hover:scale-110",
              )}
            />
          ))}
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="outline" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : badge ? "Enregistrer" : "Créer le badge"}
        </Button>
      </div>
    </form>
  );
}

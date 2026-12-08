"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Bell, Clock, MessageSquareText, Video } from "lucide-react";
import { toast } from "sonner";
import { addInteraction } from "@/actions/interactions";
import { Button } from "@/components/ui/button";
import { Input, Label, SectionTitle, Select, Textarea } from "@/components/ui/field";
import type { Lead } from "@/db/schema";
import { toLocalInput } from "@/lib/format";
import { INTERACTION_TYPES } from "@/lib/interactions";
import { PIPELINE_STAGES } from "@/lib/pipeline";
import type { VisioSettings } from "@/lib/settings";
import { formatDuration, renderTemplate, templateValues } from "@/lib/templates";
import { cn } from "@/lib/utils";

export interface GoogleState {
  configured: boolean;
  connectedEmail: string | null;
}

const DURATIONS = [15, 30, 45, 60, 90, 120];

/**
 * LE FORMULAIRE D'INTERACTION, en deux temps comme dans le hub d'origine :
 * ce qui vient de se passer (l'échange), puis ce qui est prévu (le suivi),
 * avec en option un rappel dans l'agenda et une invitation visio au lead.
 */
export function InteractionForm({
  lead,
  google,
  visio,
  workspaceName,
  me,
  preset,
  onSaved,
}: {
  lead: Lead;
  google: GoogleState;
  visio: VisioSettings;
  workspaceName: string;
  me: { name: string; email: string };
  /** « visio » : ouvert depuis « Planifier une visio ». */
  preset?: "visio";
  onSaved: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState(preset === "visio" ? "" : "appel");
  const [occurredAt, setOccurredAt] = useState(toLocalInput(new Date()));
  const [statusAfter, setStatusAfter] = useState(lead.status);
  const [comment, setComment] = useState("");
  const [nextAction, setNextAction] = useState(preset === "visio" ? "Visio" : "");
  const [nextAt, setNextAt] = useState("");
  const [duration, setDuration] = useState(visio.durationMinutes);
  const [addReminder, setAddReminder] = useState(false);
  const [addMeeting, setAddMeeting] = useState(preset === "visio");
  const [error, setError] = useState<string | null>(null);

  const connected = Boolean(google.connectedEmail);
  // Ce qui partira vraiment : une case cochée mais impossible (agenda non
  // relié, lead sans email) ne doit pas faire échouer l'enregistrement.
  const wantReminder = addReminder && connected;
  const wantMeeting = addMeeting && connected && Boolean(lead.email);
  const durations = DURATIONS.includes(duration) ? DURATIONS : [...DURATIONS, duration].sort((a, b) => a - b);

  // L'aperçu de l'invitation, avec le message des Paramètres.
  const preview = useMemo(() => {
    if (!wantMeeting) return null;
    const values = templateValues({
      lead,
      start: nextAt ? new Date(nextAt) : null,
      durationMinutes: duration,
      workspaceName,
      me,
    });
    return {
      title: renderTemplate(visio.titleTemplate, values),
      message: renderTemplate(visio.messageTemplate, values),
    };
  }, [wantMeeting, lead, nextAt, duration, workspaceName, me, visio]);

  function submit() {
    setError(null);
    if ((wantReminder || wantMeeting) && !nextAt) {
      setError("Choisissez la date et l'heure du rendez-vous.");
      return;
    }
    if (!type && !nextAction.trim() && !nextAt) {
      setError("Choisissez un type d'échange, ou renseignez une prochaine action.");
      return;
    }
    startTransition(async () => {
      const res = await addInteraction({
        leadId: lead.id,
        type: type || null,
        comment: comment || null,
        occurredAt: type ? new Date(occurredAt).toISOString() : null,
        statusAfter,
        nextAction: nextAction || null,
        nextActionAt: nextAt ? new Date(nextAt).toISOString() : null,
        durationMinutes: duration,
        addReminder: wantReminder,
        addMeeting: wantMeeting,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success("Interaction enregistrée");
      if (wantMeeting && !res.warnings?.some((w) => w.startsWith("Invitation"))) toast.success("Invitation visio envoyée au lead");
      if (wantReminder && !res.warnings?.some((w) => w.startsWith("Rappel"))) toast.success("Rappel ajouté à Google Agenda");
      for (const w of res.warnings ?? []) toast.error(w, { duration: 10000 });
      onSaved();
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section>
        <SectionTitle icon={MessageSquareText}>Échange</SectionTitle>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="it-type">Type</Label>
              <Select id="it-type" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Aucun (je planifie seulement)</option>
                {INTERACTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="it-status">Étape après l&apos;échange</Label>
              <Select id="it-status" value={statusAfter} onChange={(e) => setStatusAfter(e.target.value)}>
                {PIPELINE_STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                    {s.value === lead.status ? " (actuelle)" : ""}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          {type && (
            <div>
              <Label htmlFor="it-when">Date de l&apos;échange</Label>
              <Input id="it-when" type="datetime-local" value={occurredAt} onChange={(e) => setOccurredAt(e.target.value)} />
            </div>
          )}
          <div>
            <Label htmlFor="it-comment">Commentaire</Label>
            <Textarea
              id="it-comment"
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ce qui s'est dit, les points importants…"
            />
          </div>
        </div>
      </section>

      <hr />

      <section>
        <SectionTitle icon={Clock}>Suivi</SectionTitle>
        <div className="space-y-3">
          <div>
            <Label htmlFor="it-next">Prochaine action</Label>
            <Input id="it-next" value={nextAction} onChange={(e) => setNextAction(e.target.value)} placeholder="Ex. : Envoyer la proposition" />
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <div>
              <Label htmlFor="it-next-at">Date et heure</Label>
              <Input id="it-next-at" type="datetime-local" value={nextAt} onChange={(e) => setNextAt(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="it-duration">Durée</Label>
              <Select id="it-duration" value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="w-28">
                {durations.map((d) => (
                  <option key={d} value={d}>
                    {formatDuration(d)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
            <p className="text-[12px] font-semibold text-muted-foreground">Google Agenda</p>
            {!connected ? (
              <p className="text-sm text-muted-foreground">
                {google.configured ? "Votre agenda n'est pas relié." : "Google Agenda n'est pas encore configuré."}{" "}
                <Link href="/parametres#google" className="font-medium text-primary hover:underline">
                  {google.configured ? "Connecter Google" : "Voir les Paramètres"}
                </Link>
              </p>
            ) : (
              <>
                <Toggle icon={Bell} checked={addReminder} onChange={setAddReminder} label="Ajouter un rappel dans mon agenda" />
                <Toggle
                  icon={Video}
                  checked={addMeeting}
                  onChange={setAddMeeting}
                  disabled={!lead.email}
                  label={lead.email ? `Inviter ${lead.email} en visio` : "Inviter le lead en visio (email manquant sur la fiche)"}
                />
                <p className="text-xs text-muted-foreground">Agenda de {google.connectedEmail}</p>
              </>
            )}
          </div>

          {preview && (
            <div className="rounded-lg border bg-card p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[12px] font-semibold text-muted-foreground">Aperçu de l&apos;invitation</p>
                <Link href="/parametres#visio" className="text-xs font-medium text-primary hover:underline">
                  Modifier le message
                </Link>
              </div>
              <p className="text-sm font-semibold">{preview.title}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{preview.message}</p>
              {visio.addMeetLink && <p className="mt-2 text-xs text-muted-foreground">+ lien Google Meet ajouté automatiquement</p>}
            </div>
          )}
        </div>
      </section>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Button onClick={submit} disabled={pending} className="w-full">
        {pending ? "Enregistrement…" : wantMeeting ? "Enregistrer et envoyer l'invitation" : "Enregistrer l'interaction"}
      </Button>
    </div>
  );
}

function Toggle({
  icon: Icon,
  checked,
  onChange,
  label,
  disabled,
}: {
  icon: React.ComponentType<{ className?: string }>;
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex items-center gap-2.5 text-sm", disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer")}>
      <input
        type="checkbox"
        className="h-4 w-4 accent-[var(--color-primary)]"
        checked={checked && !disabled}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <Icon className="h-4 w-4 text-primary" />
      <span>{label}</span>
    </label>
  );
}

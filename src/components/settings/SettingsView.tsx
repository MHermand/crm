"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Building, CalendarDays, CheckCircle2, Copy, Unplug, Video } from "lucide-react";
import { toast } from "sonner";
import { disconnectGoogle, saveVisio, saveWorkspace } from "@/actions/settings";
import { Button, buttonClasses } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/field";
import type { Badge } from "@/db/schema";
import type { VisioSettings, WorkspaceSettings } from "@/lib/settings";
import { TEMPLATE_VARIABLES, formatDuration, renderTemplate, templateValues, unknownVariables } from "@/lib/templates";
import { QualificationSection } from "./QualificationSection";

interface GoogleInfo {
  configured: boolean;
  connectedEmail: string | null;
  redirectUri: string;
}

export function SettingsView({
  workspace,
  visio,
  badges,
  badgeUsage,
  google,
  me,
  flash,
}: {
  workspace: WorkspaceSettings;
  visio: VisioSettings;
  badges: Badge[];
  badgeUsage: Record<string, number>;
  google: GoogleInfo;
  me: { name: string; email: string };
  flash: { status: string; message?: string } | null;
}) {
  const router = useRouter();
  // Le retour de Google arrive dans l'adresse (?google=connecte) : on
  // l'annonce une fois, puis on nettoie l'adresse.
  const shown = useRef(false);
  useEffect(() => {
    if (!flash || shown.current) return;
    shown.current = true;
    if (flash.status === "connecte") toast.success("Google Agenda est connecté");
    else if (flash.status === "non-configure") toast.error("Google n'est pas configuré sur ce serveur : voir les étapes ci-dessous.");
    else toast.error(flash.message ?? "La connexion à Google a échoué.", { duration: 10000 });
    router.replace("/parametres#google");
  }, [flash, router]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Paramètres</h1>
        <p className="mt-1 text-sm text-muted-foreground">Votre espace, Google Agenda, le message des visios et la qualification des leads.</p>
      </div>
      <WorkspaceSection workspace={workspace} />
      <GoogleSection google={google} />
      <VisioSection visio={visio} workspaceName={workspace.name} me={me} />
      <QualificationSection badges={badges} usage={badgeUsage} />
    </div>
  );
}

function WorkspaceSection({ workspace }: { workspace: WorkspaceSettings }) {
  const router = useRouter();
  const [name, setName] = useState(workspace.name);
  const [pending, startTransition] = useTransition();
  return (
    <section id="espace" className="scroll-mt-6">
      <Panel icon={Building} title="Espace">
        <form
          className="flex items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const res = await saveWorkspace({ name });
              if (!res.ok) toast.error(res.error);
              else {
                toast.success("Nom de l'espace enregistré");
                router.refresh();
              }
            });
          }}
        >
          <div className="flex-1">
            <Label htmlFor="ws-name">Nom de l&apos;espace (variable {"{{espace}}"})</Label>
            <Input id="ws-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
          </div>
          <Button type="submit" disabled={pending || name.trim() === workspace.name}>
            Enregistrer
          </Button>
        </form>
      </Panel>
    </section>
  );
}

function GoogleSection({ google }: { google: GoogleInfo }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <section id="google" className="scroll-mt-6">
      <Panel icon={CalendarDays} title="Google Agenda">
        {google.connectedEmail ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              <div>
                <p className="text-sm font-medium">Connecté à {google.connectedEmail}</p>
                <p className="text-xs text-muted-foreground">Les rappels et les invitations visio sont créés dans cet agenda.</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => {
                if (!window.confirm("Déconnecter Google Agenda ? Les événements déjà créés restent dans votre agenda.")) return;
                startTransition(async () => {
                  const res = await disconnectGoogle();
                  if (!res.ok) toast.error(res.error);
                  else {
                    toast.success("Google Agenda déconnecté");
                    router.refresh();
                  }
                });
              }}
            >
              <Unplug /> Déconnecter
            </Button>
          </div>
        ) : google.configured ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Reliez votre agenda pour créer un rappel ou envoyer une invitation visio (avec lien Meet) depuis une fiche, en un clic.
            </p>
            <a href="/api/google/connect" className={buttonClasses("primary")}>
              <GoogleMark /> Connecter Google Agenda
            </a>
          </div>
        ) : (
          <GoogleSetupSteps redirectUri={google.redirectUri} />
        )}
      </Panel>
    </section>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path fill="#fff" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.48C16.68 3.7 14.55 2.75 12 2.75 6.9 2.75 2.75 6.9 2.75 12S6.9 21.25 12 21.25c5.34 0 8.88-3.75 8.88-9.04 0-.61-.07-1.07-.15-1.53Z" />
    </svg>
  );
}

/** Pas encore de clés Google sur ce serveur : les étapes, sans jargon. */
function GoogleSetupSteps({ redirectUri }: { redirectUri: string }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">
        Google Agenda n&apos;est pas encore configuré sur ce serveur. Comptez une dizaine de minutes, une seule fois :
      </p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Dans la{" "}
          <a className="text-primary hover:underline" href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener noreferrer">
            console Google Cloud
          </a>
          , créez un projet, puis activez l&apos;API <strong>Google Calendar</strong>.
        </li>
        <li>
          Configurez l&apos;écran de consentement OAuth (type « Externe », ajoutez votre adresse comme utilisateur test), avec le droit{" "}
          <code className="rounded bg-muted px-1">calendar.events</code>.
        </li>
        <li>
          Créez un identifiant <strong>ID client OAuth</strong> de type « Application Web » avec cette URI de redirection :
          <CopyField value={redirectUri} />
        </li>
        <li>
          Copiez l&apos;ID client et le code secret dans le fichier <code className="rounded bg-muted px-1">.env.local</code> (
          <code className="rounded bg-muted px-1">GOOGLE_CLIENT_ID</code> et <code className="rounded bg-muted px-1">GOOGLE_CLIENT_SECRET</code>
          ), puis redémarrez l&apos;app.
        </li>
      </ol>
    </div>
  );
}

function CopyField({ value }: { value: string }) {
  return (
    <span className="mt-1.5 flex items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-2 py-1.5 text-xs">{value}</code>
      <Button
        size="icon-sm"
        variant="outline"
        aria-label="Copier"
        onClick={() => navigator.clipboard.writeText(value).then(() => toast.success("Copié"))}
      >
        <Copy />
      </Button>
    </span>
  );
}

const SAMPLE_LEAD = { firstName: "Camille", lastName: "Martin", company: "Exemple SAS" };

function VisioSection({ visio, workspaceName, me }: { visio: VisioSettings; workspaceName: string; me: { name: string; email: string } }) {
  const router = useRouter();
  const [title, setTitle] = useState(visio.titleTemplate);
  const [message, setMessage] = useState(visio.messageTemplate);
  const [duration, setDuration] = useState(visio.durationMinutes);
  const [meet, setMeet] = useState(visio.addMeetLink);
  const [pending, startTransition] = useTransition();
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const [focus, setFocus] = useState<"title" | "message">("message");
  const titleRef = useRef<HTMLInputElement>(null);

  const sampleStart = new Date();
  sampleStart.setDate(sampleStart.getDate() + 2);
  sampleStart.setHours(14, 30, 0, 0);
  const values = templateValues({ lead: SAMPLE_LEAD, start: sampleStart, durationMinutes: duration, workspaceName, me });
  const unknown = [...new Set([...unknownVariables(title), ...unknownVariables(message)])];
  const dirty = title !== visio.titleTemplate || message !== visio.messageTemplate || duration !== visio.durationMinutes || meet !== visio.addMeetLink;

  /** Insère {{variable}} là où se trouve le curseur, dans le dernier champ actif. */
  function insert(key: string) {
    const token = `{{${key}}}`;
    const el = focus === "title" ? titleRef.current : messageRef.current;
    const current = focus === "title" ? title : message;
    const set = focus === "title" ? setTitle : setMessage;
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    set(current.slice(0, start) + token + current.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <section id="visio" className="scroll-mt-6">
      <Panel icon={Video} title="Message des visios">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const res = await saveVisio({ titleTemplate: title, messageTemplate: message, durationMinutes: duration, addMeetLink: meet });
              if (!res.ok) toast.error(res.error);
              else {
                toast.success("Message de visio enregistré");
                router.refresh();
              }
            });
          }}
        >
          <p className="text-sm text-muted-foreground">
            C&apos;est l&apos;invitation reçue par le lead quand vous planifiez une visio depuis sa fiche. Les variables sont remplacées par les
            informations de la fiche.
          </p>
          <div>
            <Label htmlFor="visio-title">Titre de l&apos;invitation</Label>
            <Input id="visio-title" ref={titleRef} value={title} onFocus={() => setFocus("title")} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </div>
          <div>
            <Label htmlFor="visio-message">Message</Label>
            <Textarea
              id="visio-message"
              ref={messageRef}
              rows={9}
              value={message}
              onFocus={() => setFocus("message")}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={5000}
            />
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-muted-foreground">Insérer une variable</p>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_VARIABLES.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  title={v.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insert(v.key)}
                  className="rounded-md border bg-muted/60 px-2 py-1 font-mono text-xs hover:border-primary/40 hover:bg-accent"
                >
                  {`{{${v.key}}}`}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Astuce : <code>{"{{entreprise|nom_complet}}"}</code> prend l&apos;entreprise, ou à défaut le nom du lead.
            </p>
            {unknown.length > 0 && (
              <p className="mt-1.5 text-xs font-medium text-destructive">Variable inconnue : {unknown.map((u) => `{{${u}}}`).join(", ")}</p>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <Label htmlFor="visio-duration">Durée par défaut (minutes)</Label>
              <Input
                id="visio-duration"
                type="number"
                min={5}
                max={480}
                step={5}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-28"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm">
              <input type="checkbox" checked={meet} onChange={(e) => setMeet(e.target.checked)} className="h-4 w-4 accent-[var(--color-primary)]" />
              Ajouter un lien Google Meet
            </label>
          </div>

          <div className="rounded-lg border bg-muted/40 p-4">
            <p className="mb-2 text-[12px] font-semibold text-muted-foreground">
              Aperçu — pour {SAMPLE_LEAD.firstName} {SAMPLE_LEAD.lastName} ({SAMPLE_LEAD.company}), {formatDuration(duration || 0)}
            </p>
            <p className="text-sm font-semibold">{renderTemplate(title, values) || "—"}</p>
            <p className="mt-1.5 whitespace-pre-wrap text-sm text-foreground/80">{renderTemplate(message, values)}</p>
            {meet && <p className="mt-2 text-xs text-muted-foreground">+ lien Google Meet</p>}
          </div>

          <div className="flex justify-end gap-2">
            {dirty && (
              <Button
                variant="ghost"
                onClick={() => {
                  setTitle(visio.titleTemplate);
                  setMessage(visio.messageTemplate);
                  setDuration(visio.durationMinutes);
                  setMeet(visio.addMeetLink);
                }}
              >
                Annuler les modifications
              </Button>
            )}
            <Button type="submit" disabled={pending || !dirty}>
              {pending ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </form>
      </Panel>
    </section>
  );
}

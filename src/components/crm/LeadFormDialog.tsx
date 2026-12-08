"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { createLead, updateLead } from "@/actions/leads";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/field";
import type { Lead } from "@/db/schema";
import type { LeadInput } from "@/lib/lead-input";
import { DEFAULT_STATUS, PIPELINE_STAGES } from "@/lib/pipeline";

const FIELDS: { name: keyof LeadInput; label: string; type?: string; placeholder?: string; wide?: boolean }[] = [
  { name: "firstName", label: "Prénom" },
  { name: "lastName", label: "Nom" },
  { name: "email", label: "Email", type: "email" },
  { name: "phone", label: "Téléphone", type: "tel" },
  { name: "company", label: "Entreprise" },
  { name: "jobTitle", label: "Fonction" },
  { name: "city", label: "Ville" },
  { name: "source", label: "Source (acquisition)", placeholder: "Recommandation, salon…" },
  { name: "linkedinUrl", label: "LinkedIn", placeholder: "linkedin.com/in/…", wide: true },
  { name: "website", label: "Site web", placeholder: "exemple.com", wide: true },
];

/**
 * Création et modification d'une fiche, dans une même fenêtre. Sans `lead`,
 * c'est une création : on ouvre la fiche créée dans la foulée.
 */
export function LeadFormDialog({
  lead,
  sources = [],
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  lead?: Lead;
  sources?: string[];
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setError(null);
    startTransition(async () => {
      const res = lead ? await updateLead(lead.id, data) : await createLead(data);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      if (lead) {
        toast.success("Fiche mise à jour");
        router.refresh();
      } else {
        toast.success("Fiche créée");
        router.push(`/crm/${(res.data as { id: string }).id}`);
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setError(null);
      }}
    >
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent title={lead ? "Modifier la fiche" : "Nouveau lead"} className="max-w-xl">
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {FIELDS.map((f) => (
              <div key={f.name} className={f.wide ? "col-span-2" : undefined}>
                <Label htmlFor={`lead-${f.name}`}>{f.label}</Label>
                <Input
                  id={`lead-${f.name}`}
                  name={f.name}
                  type={f.type ?? "text"}
                  placeholder={f.placeholder}
                  defaultValue={(lead?.[f.name as keyof Lead] as string | null) ?? ""}
                  list={f.name === "source" ? "lead-sources" : undefined}
                  autoFocus={f.name === "firstName"}
                />
              </div>
            ))}
            <div className="col-span-2">
              <Label htmlFor="lead-status">Étape du pipeline</Label>
              <Select id="lead-status" name="status" defaultValue={lead?.status ?? DEFAULT_STATUS}>
                {PIPELINE_STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <datalist id="lead-sources">
            {sources.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Enregistrement…" : lead ? "Enregistrer" : "Créer la fiche"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

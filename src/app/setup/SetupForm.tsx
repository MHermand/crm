"use client";

import { useActionState } from "react";
import { setupAccount, type FormState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";

export function SetupForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(setupAccount, {});
  return (
    <form action={action} className="space-y-4">
      <div>
        <Label htmlFor="workspace">Nom de votre espace</Label>
        <Input id="workspace" name="workspace" placeholder="Ex. : Acme Conseil" autoFocus defaultValue={state.values?.workspace} />
      </div>
      <div>
        <Label htmlFor="name">Votre nom</Label>
        <Input id="name" name="name" autoComplete="name" required defaultValue={state.values?.name} />
      </div>
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </div>
      <div>
        <Label htmlFor="password">Mot de passe (8 caractères minimum)</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Création…" : "Créer mon espace"}
      </Button>
    </form>
  );
}

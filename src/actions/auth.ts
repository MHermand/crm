"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createSession, destroySession, hasAnyUser } from "@/server/auth";
import { hashPassword, verifyPassword } from "@/server/password";
import { saveSettings } from "@/server/settings";

export interface FormState {
  error?: string;
  /** Les champs saisis (hors mot de passe), réaffichés après une erreur :
   *  React vide le formulaire à chaque envoi. */
  values?: Record<string, string>;
}

function kept(formData: FormData, keys: string[]): Record<string, string> {
  return Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));
}

const setupSchema = z.object({
  name: z.string().trim().min(1, "Indiquez votre nom.").max(80),
  email: z.string().trim().toLowerCase().email("Adresse email invalide."),
  password: z.string().min(8, "Le mot de passe doit faire au moins 8 caractères.").max(200),
  workspace: z.string().trim().max(80).optional(),
});

/** Création du premier compte : n'est possible que sur une base vide. */
export async function setupAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  if (await hasAnyUser()) redirect("/login");
  const parsed = setupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: kept(formData, ["name", "email", "workspace"]) };
  const { name, email, password, workspace } = parsed.data;
  const db = await getDb();
  const [user] = await db
    .insert(schema.users)
    .values({ name, email, passwordHash: await hashPassword(password) })
    .returning({ id: schema.users.id });
  if (workspace) await saveSettings("workspace", { name: workspace });
  await createSession(user.id);
  redirect("/crm");
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1),
  password: z.string().min(1),
});

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  const values = kept(formData, ["email"]);
  if (!parsed.success) return { error: "Renseignez votre email et votre mot de passe.", values };
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, parsed.data.email)).limit(1);
  // Même message dans les deux cas : on ne dit pas quels emails existent.
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return { error: "Email ou mot de passe incorrect.", values };
  }
  await createSession(user.id);
  redirect("/crm");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}

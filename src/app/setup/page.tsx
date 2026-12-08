import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { hasAnyUser } from "@/server/auth";
import { SetupForm } from "./SetupForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bienvenue" };

/** Premier lancement : création du compte. Fermé dès qu'un compte existe. */
export default async function SetupPage() {
  if (await hasAnyUser()) redirect("/login");
  return (
    <AuthCard title="Bienvenue" subtitle="Créez votre compte pour commencer. Vos données restent chez vous.">
      <SetupForm />
    </AuthCard>
  );
}

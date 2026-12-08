import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { getCurrentUser, hasAnyUser } from "@/server/auth";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connexion" };

export default async function LoginPage() {
  if (!(await hasAnyUser())) redirect("/setup");
  if (await getCurrentUser()) redirect("/crm");
  return (
    <AuthCard title="Connexion" subtitle="Accédez à votre pipeline.">
      <LoginForm />
    </AuthCard>
  );
}

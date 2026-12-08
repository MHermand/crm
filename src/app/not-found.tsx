import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-lg font-semibold">Page introuvable</p>
      <p className="text-sm text-muted-foreground">Cette fiche a peut-être été supprimée.</p>
      <Link href="/crm" className="text-sm font-medium text-primary hover:underline">
        Retour au pipeline
      </Link>
    </main>
  );
}

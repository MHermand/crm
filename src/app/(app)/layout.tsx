import { requireUser } from "@/server/auth";
import { getSettings } from "@/server/settings";
import { Sidebar } from "@/components/Sidebar";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, workspace] = await Promise.all([requireUser(), getSettings("workspace")]);
  return (
    <div className="flex min-h-full">
      <Sidebar workspaceName={workspace.name} userName={user.name} userEmail={user.email} />
      <main className="min-w-0 flex-1 p-6 lg:p-8">{children}</main>
    </div>
  );
}

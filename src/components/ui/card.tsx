import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border bg-card shadow-sm", className)} {...props} />;
}

/** Une carte de la fiche : titre en capitales, icône, action à droite. */
export function Panel({
  icon: Icon,
  title,
  action,
  children,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <div className="mb-4 flex items-center justify-between gap-2 border-b pb-3">
        <div className="flex items-center gap-2">
          {Icon && <Icon className="h-4 w-4 text-primary" />}
          <h2 className="text-[11px] font-bold uppercase tracking-[.08em] text-foreground">{title}</h2>
        </div>
        {action}
      </div>
      <div className="flex flex-1 flex-col">{children}</div>
    </Card>
  );
}

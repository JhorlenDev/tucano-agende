import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex flex-wrap items-end justify-between gap-3 [.grid>&]:mb-0", className)}>
      <div className="min-w-0">
        <h1 className="font-heading text-[24px] leading-tight font-bold tracking-[-0.01em] md:text-[26px]">{title}</h1>
        {description && <p className="mt-1 text-[13.5px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ title, description, actions, children, className }: {
  title?: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={cn("surface", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 px-4 pt-4">
          <div>
            {title && <h2 className="font-heading text-[15px] font-bold tracking-[-0.01em]">{title}</h2>}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={cn("p-4", (title || actions) && "pt-3")}>{children}</div>
    </section>
  );
}

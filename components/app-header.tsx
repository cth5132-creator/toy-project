import { AppNav } from "@/components/app-nav";
import { LogoutButton } from "@/components/logout-button";
import type { DueCounts } from "@/lib/due-counts";

export function AppHeader({
  section,
  displayName,
  dueCounts,
}: {
  section: string;
  displayName: string;
  dueCounts: DueCounts;
}) {
  return (
    <header className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            갈 때 됐다
          </h1>
          <p className="text-sm text-muted-foreground">
            {section} · {displayName} 님
          </p>
        </div>
        <LogoutButton />
      </div>
      <AppNav dueCounts={dueCounts} />
    </header>
  );
}

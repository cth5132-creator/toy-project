import Link from "next/link";

import { AppNav } from "@/components/app-nav";
import { LogoutButton } from "@/components/logout-button";
import { OwnerNotice, RemovedNotice } from "@/components/removed-notice";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import type { DueCounts } from "@/lib/due-counts";
import type { ShareSummary } from "@/lib/share-summary";

export function AppHeader({
  section,
  displayName,
  dueCounts,
  share,
}: {
  section: string;
  displayName: string;
  dueCounts: DueCounts;
  share: ShareSummary;
}) {
  const sharedWith = share.members !== null && share.members > 1 ? share.members : null;
  const incoming = share.incoming ?? 0;

  return (
    <header className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            갈 때 됐다
          </h1>
          <p className="text-sm text-muted-foreground">
            {section} · {displayName} 님
            {sharedWith !== null && ` · ${sharedWith}명이 공유 중`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/share" className={buttonVariants({ variant: "outline" })}>
            공유
            {incoming > 0 && (
              <>
                <Badge variant="destructive" aria-hidden="true">
                  {incoming}
                </Badge>
                <span className="sr-only">, 받은 요청 {incoming}건</span>
              </>
            )}
          </Link>
          <LogoutButton />
        </div>
      </div>
      {share.removedBy && <RemovedNotice removedBy={share.removedBy} />}
      {share.ownerFrom && <OwnerNotice from={share.ownerFrom} />}
      <AppNav dueCounts={dueCounts} />
    </header>
  );
}

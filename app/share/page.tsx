import { redirect } from "next/navigation";

import { AppHeader } from "@/components/app-header";
import { SharePanel } from "@/components/share-panel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { loadDueCounts } from "@/lib/due-counts";
import { todayInSeoul } from "@/lib/replacement";
import {
  REQUEST_COLUMNS,
  splitRequests,
  toMember,
} from "@/lib/sharing";
import { createClient } from "@/lib/supabase/server";

export default async function SharePage() {
  const supabase = await createClient();

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/auth/login");

  const [
    { data: profile },
    membersResult,
    requestsResult,
    noticeResult,
    ownerNoticeResult,
    suppliesCount,
    vehiclesCount,
    dueCounts,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle(),
    supabase.rpc("list_member_names"),
    supabase.from("share_requests").select(REQUEST_COLUMNS),
    supabase.from("share_notices").select("removed_by_name").maybeSingle(),
    supabase.from("owner_notices").select("from_name").maybeSingle(),
    supabase.from("supplies").select("id", { count: "exact", head: true }),
    supabase.from("vehicles").select("id", { count: "exact", head: true }),
    loadDueCounts(supabase, todayInSeoul()),
  ]);

  const failed = membersResult.error || requestsResult.error;
  const members = (membersResult.data ?? []).map(toMember);
  const { sent, received } = splitRequests(requestsResult.data ?? [], userId);
  const counts =
    suppliesCount.error ||
    vehiclesCount.error ||
    suppliesCount.count === null ||
    vehiclesCount.count === null
      ? null
      : { supplies: suppliesCount.count, vehicles: vehiclesCount.count };

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
      <AppHeader
        section="공유"
        displayName={profile?.display_name || "이름 없음"}
        dueCounts={dueCounts}
        share={{
          members: membersResult.error ? null : members.length,
          incoming: requestsResult.error ? null : received.length,
          removedBy: noticeResult.error ? null : (noticeResult.data?.removed_by_name ?? null),
          ownerFrom: ownerNoticeResult.error ? null : (ownerNoticeResult.data?.from_name ?? null),
        }}
      />

      {failed ? (
        <Alert variant="destructive">
          <AlertTitle>공유 정보를 불러오지 못했습니다</AlertTitle>
          <AlertDescription>잠시 뒤 화면을 새로 고쳐 주세요.</AlertDescription>
        </Alert>
      ) : (
        <SharePanel
          members={members}
          sent={sent}
          received={received}
          counts={counts}
        />
      )}
    </main>
  );
}

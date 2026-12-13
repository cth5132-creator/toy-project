import type { createClient } from "@/lib/supabase/server";
import { REQUEST_COLUMNS, splitRequests } from "@/lib/sharing";

// 헤더에 보이는 공유 정보. 못 읽으면 null이고, 그때는 표시를 붙이지 않는다.
export type ShareSummary = {
  members: number | null;
  incoming: number | null;
  // 오너가 나를 공유에서 내보냈을 때 그 오너의 이름. 한 번 확인하면 사라진다.
  removedBy: string | null;
};

export async function loadShareSummary(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<ShareSummary> {
  const [members, requests, notice] = await Promise.all([
    supabase.rpc("list_member_names"),
    supabase.from("share_requests").select(REQUEST_COLUMNS),
    supabase.from("share_notices").select("removed_by_name").maybeSingle(),
  ]);

  return {
    members: members.error ? null : (members.data ?? []).length,
    incoming: requests.error
      ? null
      : splitRequests(requests.data ?? [], userId).received.length,
    removedBy: notice.error ? null : (notice.data?.removed_by_name ?? null),
  };
}

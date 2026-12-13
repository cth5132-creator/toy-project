import { redirect } from "next/navigation";

import { AppHeader } from "@/components/app-header";
import { SupplyList } from "@/components/supply-list";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { createClient } from "@/lib/supabase/server";
import { loadDueCounts, SUPPLY_COLUMNS } from "@/lib/due-counts";
import { todayInSeoul } from "@/lib/replacement";
import { groupRecords, RECORD_COLUMNS } from "@/lib/replacement-history";
import { loadShareSummary } from "@/lib/share-summary";
import { sortSupplies, toSupply } from "@/lib/supplies";

export default async function Home() {
  const supabase = await createClient();

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/auth/login");

  const today = todayInSeoul();

  const [
    { data: profile },
    { data: rows, error },
    recordsResult,
    dueCounts,
    share,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle(),
    supabase.from("supplies").select(SUPPLY_COLUMNS),
    supabase
      .from("replacement_records")
      .select(RECORD_COLUMNS)
      .not("supply_id", "is", null),
    loadDueCounts(supabase, today),
    loadShareSummary(supabase, userId),
  ]);

  const records = groupRecords(recordsResult.data ?? []);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
      <AppHeader
        section="집 소모품"
        displayName={profile?.display_name || "이름 없음"}
        dueCounts={dueCounts}
        share={share}
      />

      {error || recordsResult.error ? (
        <Alert variant="destructive">
          <AlertTitle>목록을 불러오지 못했습니다</AlertTitle>
          <AlertDescription>잠시 뒤 화면을 새로 고쳐 주세요.</AlertDescription>
        </Alert>
      ) : (
        <SupplyList
          supplies={sortSupplies(
            (rows ?? []).map((row) => toSupply(row, records.get(row.id))),
            today,
          )}
          today={today}
        />
      )}
    </main>
  );
}

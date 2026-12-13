import { redirect } from "next/navigation";

import { AppHeader } from "@/components/app-header";
import { VehicleList } from "@/components/vehicle-list";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  loadDueCounts,
  VEHICLE_COLUMNS,
  VEHICLE_ITEM_COLUMNS,
} from "@/lib/due-counts";
import { todayInSeoul } from "@/lib/replacement";
import { groupRecords, RECORD_COLUMNS } from "@/lib/replacement-history";
import { loadShareSummary } from "@/lib/share-summary";
import { createClient } from "@/lib/supabase/server";
import { toVehicle } from "@/lib/vehicles";

export default async function VehiclesPage() {
  const supabase = await createClient();

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/auth/login");

  const today = todayInSeoul();

  const [
    { data: profile },
    vehiclesResult,
    itemsResult,
    recordsResult,
    dueCounts,
    share,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle(),
    supabase.from("vehicles").select(VEHICLE_COLUMNS).order("created_at"),
    supabase.from("vehicle_items").select(VEHICLE_ITEM_COLUMNS),
    supabase
      .from("replacement_records")
      .select(RECORD_COLUMNS)
      .not("vehicle_item_id", "is", null),
    loadDueCounts(supabase, today),
    loadShareSummary(supabase, userId),
  ]);

  const failed =
    vehiclesResult.error || itemsResult.error || recordsResult.error;
  const items = itemsResult.data ?? [];
  const records = groupRecords(recordsResult.data ?? []);
  const vehicles = (vehiclesResult.data ?? []).map((row) =>
    toVehicle(row, items, records),
  );

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
      <AppHeader
        section="차량"
        displayName={profile?.display_name || "이름 없음"}
        dueCounts={dueCounts}
        share={share}
      />

      {failed ? (
        <Alert variant="destructive">
          <AlertTitle>차량 목록을 불러오지 못했습니다</AlertTitle>
          <AlertDescription>잠시 뒤 화면을 새로 고쳐 주세요.</AlertDescription>
        </Alert>
      ) : (
        <VehicleList vehicles={vehicles} today={today} />
      )}
    </main>
  );
}

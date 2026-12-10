import type { createClient } from "@/lib/supabase/server";
import { countDueSupplies, toSupply } from "@/lib/supplies";
import { countDueVehicleItems, toVehicle } from "@/lib/vehicles";

// 탭 이름 옆에 붙는 다가온 항목 수. 못 읽으면 null이고, 그때는 숫자를 붙이지 않는다.
export type DueCounts = { home: number | null; vehicles: number | null };

export const SUPPLY_COLUMNS =
  "id, name, status, last_changed_by_name, last_changed_at, cycle_value, cycle_unit, last_replaced_on";
export const VEHICLE_COLUMNS = "id, name, mileage, mileage_updated_by_name, mileage_updated_at";
export const VEHICLE_ITEM_COLUMNS =
  "id, vehicle_id, name, status, last_changed_by_name, last_changed_at, cycle_km, cycle_value, cycle_unit, last_replaced_on, last_replaced_km";

// 어느 탭에서 열어도 두 탭의 수가 보여야 해서 집과 차량 목록을 모두 읽는다.
export async function loadDueCounts(
  supabase: Awaited<ReturnType<typeof createClient>>,
  today: string
): Promise<DueCounts> {
  const [supplies, vehicles, items] = await Promise.all([
    supabase.from("supplies").select(SUPPLY_COLUMNS),
    supabase.from("vehicles").select(VEHICLE_COLUMNS).order("created_at"),
    supabase.from("vehicle_items").select(VEHICLE_ITEM_COLUMNS),
  ]);

  return {
    home: supplies.error
      ? null
      : countDueSupplies((supplies.data ?? []).map((row) => toSupply(row)), today),
    vehicles:
      vehicles.error || items.error
        ? null
        : countDueVehicleItems(
            (vehicles.data ?? []).map((row) => toVehicle(row, items.data ?? [])),
            today
          ),
  };
}

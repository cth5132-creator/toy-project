"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/actions";
import { todayInSeoul } from "@/lib/replacement";
import { createClient } from "@/lib/supabase/server";
import type { SupplyStatus } from "@/lib/supplies";
import {
  MAX_VEHICLES,
  validateItemInput,
  validateMileage,
  validateVehicleInput,
  validateVehicleName,
  type ItemInput,
  type VehicleInput,
} from "@/lib/vehicles";

const STATUSES: SupplyStatus[] = ["sufficient", "order_needed", "ordered"];
const FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
const LIMIT_ERROR = `차량은 ${MAX_VEHICLES}대까지 추가할 수 있습니다. 한 대를 지운 뒤 다시 추가해 주세요.`;

function done(): ActionResult {
  revalidatePath("/vehicles");
  return {};
}

export async function addVehicle(input: VehicleInput): Promise<ActionResult> {
  const parsed = validateVehicleInput(input);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase.from("vehicles").insert({
    name: parsed.vehicle.name,
    mileage: parsed.vehicle.mileage,
  });
  if (error) {
    return { error: error.message.includes("vehicle_limit") ? LIMIT_ERROR : FAILED };
  }
  return done();
}

export async function renameVehicle(id: string, rawName: string): Promise<ActionResult> {
  const name = validateVehicleName(rawName);
  if (!name.ok) return { error: name.error };

  const supabase = await createClient();
  const { error } = await supabase.from("vehicles").update({ name: name.name }).eq("id", id);
  if (error) return { error: FAILED };
  return done();
}

export async function updateMileage(id: string, rawMileage: string): Promise<ActionResult> {
  const mileage = validateMileage(rawMileage);
  if (!mileage.ok) return { error: mileage.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("vehicles")
    .update({ mileage: mileage.mileage })
    .eq("id", id);
  if (error) return { error: FAILED };
  return done();
}

export async function deleteVehicle(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("vehicles").delete().eq("id", id);
  if (error) return { error: FAILED };
  return done();
}

export async function addVehicleItem(
  vehicleId: string,
  input: ItemInput
): Promise<ActionResult> {
  const parsed = validateItemInput(input, todayInSeoul());
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_items")
    .insert({
      vehicle_id: vehicleId,
      name: parsed.item.name,
      cycle_km: parsed.item.cycleKm,
      cycle_value: parsed.item.cycleValue,
      cycle_unit: parsed.item.cycleUnit,
    })
    .select("id")
    .single();
  if (error) return { error: FAILED };

  // 입력한 마지막 교체일(과 주행거리)은 첫 교체 기록이 된다. 비워 두면 기록 없이 추가된다.
  if (parsed.item.lastReplacedOn) {
    const { error: recordError } = await supabase.from("replacement_records").insert({
      vehicle_item_id: data.id,
      replaced_on: parsed.item.lastReplacedOn,
      replaced_km: parsed.item.lastReplacedKm,
    });
    if (recordError) {
      revalidatePath("/vehicles");
      return {
        error:
          "항목은 추가했지만 마지막 교체는 저장하지 못했습니다. 이력에서 기록을 추가해 주세요.",
      };
    }
  }
  return done();
}

// 이름과 주기만 고친다. 마지막 교체는 교체 이력에서 다룬다.
// 상태는 건드리지 않으므로 마지막 변경도 바뀌지 않는다.
export async function updateVehicleItem(
  id: string,
  input: ItemInput
): Promise<ActionResult> {
  const parsed = validateItemInput(input, todayInSeoul());
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("vehicle_items")
    .update({
      name: parsed.item.name,
      cycle_km: parsed.item.cycleKm,
      cycle_value: parsed.item.cycleValue,
      cycle_unit: parsed.item.cycleUnit,
    })
    .eq("id", id);
  if (error) return { error: FAILED };
  return done();
}

export async function setVehicleItemStatus(
  id: string,
  status: SupplyStatus
): Promise<ActionResult> {
  if (!STATUSES.includes(status)) return { error: FAILED };

  const supabase = await createClient();
  const { error } = await supabase.from("vehicle_items").update({ status }).eq("id", id);
  if (error) return { error: FAILED };
  return done();
}

// 교체 완료. 주행거리 주기가 있는 항목은 사용자가 확인한 주행거리를 반드시 받는다.
// 주기가 없는 항목은 주행거리를 받지 않고 날짜만 기록한다.
export async function replaceVehicleItem(
  id: string,
  rawKm: string | null
): Promise<ActionResult> {
  const supabase = await createClient();

  const { data: item, error: readError } = await supabase
    .from("vehicle_items")
    .select("cycle_km")
    .eq("id", id)
    .maybeSingle();
  if (readError) return { error: FAILED };
  if (!item) return {};

  let km: number | null = null;
  if (item.cycle_km !== null) {
    const parsed = validateMileage(rawKm ?? "");
    if (!parsed.ok) return { error: parsed.error };
    km = parsed.mileage;
  }

  const { error } = await supabase.rpc("replace_vehicle_item", {
    p_item_id: id,
    p_km: km,
  });
  if (error) return { error: FAILED };
  return done();
}

export async function deleteVehicleItem(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("vehicle_items").delete().eq("id", id);
  if (error) return { error: FAILED };
  return done();
}

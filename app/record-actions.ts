"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/actions";
import { todayInSeoul } from "@/lib/replacement";
import { validateRecordInput, type RecordInput } from "@/lib/replacement-history";
import { createClient } from "@/lib/supabase/server";

const FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

export type RecordOwner = { kind: "supply" | "vehicle"; id: string };

function done(): ActionResult {
  revalidatePath("/");
  revalidatePath("/vehicles");
  return {};
}

// 지난 교체를 직접 더한다. 상태, 마지막 변경, 차량의 현재 주행거리는 바꾸지 않는다.
export async function addReplacementRecord(
  owner: RecordOwner,
  input: RecordInput
): Promise<ActionResult> {
  const parsed = validateRecordInput(input, todayInSeoul(), owner.kind === "vehicle");
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase.from("replacement_records").insert({
    ...(owner.kind === "supply" ? { supply_id: owner.id } : { vehicle_item_id: owner.id }),
    replaced_on: parsed.record.replacedOn,
    replaced_km: parsed.record.replacedKm,
  });
  if (error) return { error: FAILED };
  return done();
}

export async function deleteReplacementRecord(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("replacement_records").delete().eq("id", id);
  if (error) return { error: FAILED };
  return done();
}

"use server";

import { revalidatePath } from "next/cache";

import { todayInSeoul, validateCycleInput, type CycleInput } from "@/lib/replacement";
import { createClient } from "@/lib/supabase/server";
import type { SupplyStatus } from "@/lib/supplies";

export type ActionResult = { error?: string };

const STATUSES: SupplyStatus[] = ["sufficient", "order_needed", "ordered"];
const FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

function cleanName(raw: string) {
  const name = raw.trim();
  return name.length >= 1 && name.length <= 100 ? name : null;
}

const NAME_ERROR = "이름을 1자 이상 100자 이하로 입력해 주세요.";

export async function addSupply(
  rawName: string,
  cycleInput: CycleInput
): Promise<ActionResult> {
  const name = cleanName(rawName);
  if (!name) return { error: NAME_ERROR };

  const parsed = validateCycleInput(cycleInput, todayInSeoul());
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("supplies")
    .insert({
      name,
      ...(parsed.cycle && {
        cycle_value: parsed.cycle.value,
        cycle_unit: parsed.cycle.unit,
      }),
    })
    .select("id")
    .single();
  if (error) return { error: FAILED };

  // 입력한 마지막 교체일은 첫 교체 기록이 된다. 비워 두면 기록 없이 추가된다.
  if (parsed.cycle?.lastReplacedOn) {
    const { error: recordError } = await supabase.from("replacement_records").insert({
      supply_id: data.id,
      replaced_on: parsed.cycle.lastReplacedOn,
    });
    if (recordError) {
      revalidatePath("/");
      return {
        error:
          "항목은 추가했지만 마지막 교체일은 저장하지 못했습니다. 이력에서 기록을 추가해 주세요.",
      };
    }
  }

  revalidatePath("/");
  return {};
}

// 이름과 교체 주기만 고친다. 마지막 교체는 교체 이력에서 다룬다.
// 상태는 건드리지 않으므로 마지막 변경(누가, 언제)도 바뀌지 않는다.
export async function updateSupply(
  id: string,
  rawName: string,
  cycleInput: CycleInput
): Promise<ActionResult> {
  const name = cleanName(rawName);
  if (!name) return { error: NAME_ERROR };

  const parsed = validateCycleInput(cycleInput, todayInSeoul());
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("supplies")
    .update(
      parsed.cycle
        ? { name, cycle_value: parsed.cycle.value, cycle_unit: parsed.cycle.unit }
        : { name, cycle_value: null, cycle_unit: null }
    )
    .eq("id", id);
  if (error) return { error: FAILED };

  revalidatePath("/");
  return {};
}

export async function setSupplyStatus(
  id: string,
  status: SupplyStatus
): Promise<ActionResult> {
  if (!STATUSES.includes(status)) return { error: FAILED };

  const supabase = await createClient();
  const { error } = await supabase
    .from("supplies")
    .update({ status })
    .eq("id", id);
  if (error) return { error: FAILED };

  revalidatePath("/");
  return {};
}

// 교체 완료: 오늘(한국 시간) 교체 기록을 한 건 더하고 충분함으로 되돌린다.
// 이미 충분함이면 상태가 같으므로 마지막 변경은 그대로이고 기록만 늘어난다.
export async function replaceSupply(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("replace_supply", { p_item_id: id });
  if (error) return { error: FAILED };

  revalidatePath("/");
  return {};
}

export async function deleteSupply(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("supplies").delete().eq("id", id);
  if (error) return { error: FAILED };

  revalidatePath("/");
  return {};
}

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
  const { error } = await supabase.from("supplies").insert({
    name,
    ...(parsed.cycle && {
      cycle_value: parsed.cycle.value,
      cycle_unit: parsed.cycle.unit,
      last_replaced_on: parsed.cycle.lastReplacedOn,
    }),
  });
  if (error) return { error: FAILED };

  revalidatePath("/");
  return {};
}

// 이름과 교체 주기를 고친다. 주기를 비우면 주기만 지우고 마지막 교체일은 남긴다.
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
        ? {
            name,
            cycle_value: parsed.cycle.value,
            cycle_unit: parsed.cycle.unit,
            last_replaced_on: parsed.cycle.lastReplacedOn,
          }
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

// 교체 완료: 충분함으로 되돌리고 마지막 교체일을 오늘(한국 시간)로 바꾼다.
// 이미 충분함이면 상태가 같으므로 마지막 변경은 그대로이고 마지막 교체일만 바뀐다.
export async function replaceSupply(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("supplies")
    .update({ status: "sufficient", last_replaced_on: todayInSeoul() })
    .eq("id", id);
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

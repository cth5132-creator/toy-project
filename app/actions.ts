"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import type { SupplyStatus } from "@/lib/supplies";

export type ActionResult = { error?: string };

const STATUSES: SupplyStatus[] = ["sufficient", "order_needed", "ordered"];
const FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

function cleanName(raw: string) {
  const name = raw.trim();
  return name.length >= 1 && name.length <= 100 ? name : null;
}

export async function addSupply(rawName: string): Promise<ActionResult> {
  const name = cleanName(rawName);
  if (!name) return { error: "이름을 1자 이상 100자 이하로 입력해 주세요." };

  const supabase = await createClient();
  const { error } = await supabase.from("supplies").insert({ name });
  if (error) return { error: FAILED };

  revalidatePath("/");
  return {};
}

export async function renameSupply(
  id: string,
  rawName: string
): Promise<ActionResult> {
  const name = cleanName(rawName);
  if (!name) return { error: "이름을 1자 이상 100자 이하로 입력해 주세요." };

  const supabase = await createClient();
  const { error } = await supabase.from("supplies").update({ name }).eq("id", id);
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

export async function deleteSupply(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("supplies").delete().eq("id", id);
  if (error) return { error: FAILED };

  revalidatePath("/");
  return {};
}

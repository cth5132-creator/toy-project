"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/actions";
import { shareErrorMessage, validateShareEmail } from "@/lib/sharing";
import { createClient } from "@/lib/supabase/server";

// 요청 결과는 상대 이메일이 가입자인지와 무관하게 같다. 가입 여부를 알려 주지 않기 위해서다.
export async function sendShareRequest(rawEmail: string): Promise<ActionResult> {
  const parsed = validateShareEmail(rawEmail);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_share", { p_email: parsed.email });
  if (error) return { error: shareErrorMessage(error.message) };

  revalidatePath("/share");
  return {};
}

export async function cancelShareRequest(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_share_request", { p_id: id });
  if (error) return { error: shareErrorMessage(error.message) };

  revalidatePath("/share");
  return {};
}

export async function declineShareRequest(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_share_request", { p_id: id });
  if (error) return { error: shareErrorMessage(error.message) };

  revalidatePath("/share");
  return {};
}

// 수락하면 보이는 목록이 통째로 바뀌므로 모든 화면을 새로 읽게 한다.
export async function acceptShareRequest(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_share_request", { p_id: id });
  if (error) return { error: shareErrorMessage(error.message) };

  revalidatePath("/", "layout");
  return {};
}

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

// 나가기와 내보내기는 보이는 목록을 바꾸므로 수락과 같이 모든 화면을 새로 읽게 한다.
export async function leaveShare(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_list");
  if (error) return { error: shareErrorMessage(error.message) };

  revalidatePath("/", "layout");
  return {};
}

export async function removeMember(userId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_member", { p_user_id: userId });
  if (error) return { error: shareErrorMessage(error.message) };

  revalidatePath("/", "layout");
  return {};
}

// 넘기면 두 사람의 역할이 함께 바뀌므로 모든 화면을 새로 읽게 한다.
export async function transferOwner(userId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_owner", { p_user_id: userId });
  if (error) return { error: shareErrorMessage(error.message) };

  revalidatePath("/", "layout");
  return {};
}

export async function dismissOwnerNotice(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("dismiss_owner_notice");
  if (error) return { error: shareErrorMessage(error.message) };

  revalidatePath("/", "layout");
  return {};
}

export async function dismissRemovedNotice(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("dismiss_removed_notice");
  if (error) return { error: shareErrorMessage(error.message) };

  revalidatePath("/", "layout");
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

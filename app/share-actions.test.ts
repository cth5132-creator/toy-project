import { beforeEach, expect, test, vi } from "vitest";

import {
  acceptShareRequest,
  cancelShareRequest,
  declineShareRequest,
  dismissOwnerNotice,
  dismissRemovedNotice,
  leaveShare,
  removeMember,
  sendShareRequest,
  transferOwner,
} from "@/app/share-actions";

const state = vi.hoisted(() => ({
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: state.revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc: state.rpc }),
}));

beforeEach(() => {
  state.rpc.mockReset();
  state.revalidatePath.mockReset();
  state.rpc.mockResolvedValue({ error: null });
});

test("요청은 정규화한 이메일로 보낸다 (인수 기준 3, 6)", async () => {
  const result = await sendShareRequest("  Min@Example.COM ");

  expect(result).toEqual({});
  expect(state.rpc).toHaveBeenCalledWith("request_share", { p_email: "min@example.com" });
  expect(state.revalidatePath).toHaveBeenCalledWith("/share");
});

test("잘못된 이메일은 데이터베이스를 부르지 않고 안내한다", async () => {
  const result = await sendShareRequest("민수");

  expect(result).toEqual({ error: "이메일 형식이 올바르지 않습니다." });
  expect(state.rpc).not.toHaveBeenCalled();
});

test("요청 결과는 상대가 가입자인지와 무관하게 같다 (인수 기준 5)", async () => {
  const registered = await sendShareRequest("a@t.test");
  const unknown = await sendShareRequest("nobody@t.test");

  expect(registered).toEqual(unknown);
});

test.each([
  ["duplicate_request", "이미 이 이메일로 보낸 요청이 있습니다."],
  ["self_email", "내 이메일에는 요청할 수 없습니다."],
  ["not_owner", "공유 요청은 목록의 오너만 보낼 수 있습니다."],
])("요청이 %s 오류로 거절되면 이유를 안내한다 (인수 기준 3, 6)", async (code, message) => {
  state.rpc.mockResolvedValue({ error: { message: code } });

  expect(await sendShareRequest("a@t.test")).toEqual({ error: message });
});

test("보낸 요청 취소와 받은 요청 거절은 각각 해당 동작을 부른다 (인수 기준 4, 10)", async () => {
  expect(await cancelShareRequest("r1")).toEqual({});
  expect(state.rpc).toHaveBeenLastCalledWith("cancel_share_request", { p_id: "r1" });

  expect(await declineShareRequest("r2")).toEqual({});
  expect(state.rpc).toHaveBeenLastCalledWith("decline_share_request", { p_id: "r2" });
});

test("수락하면 모든 화면의 목록을 새로 읽게 한다 (인수 기준 9)", async () => {
  expect(await acceptShareRequest("r3")).toEqual({});

  expect(state.rpc).toHaveBeenCalledWith("accept_share_request", { p_id: "r3" });
  expect(state.revalidatePath).toHaveBeenCalledWith("/", "layout");
});

test("이미 공유 중이어서 수락이 거절되면 이유를 안내한다 (인수 기준 11)", async () => {
  state.rpc.mockResolvedValue({ error: { message: "already_shared" } });

  expect(await acceptShareRequest("r3")).toEqual({
    error: "이미 다른 사람과 공유 중이라 수락할 수 없습니다.",
  });
  expect(state.revalidatePath).not.toHaveBeenCalled();
});

test("나가면 모든 화면의 목록을 새로 읽게 한다 (sharing-leave 인수 기준 1)", async () => {
  expect(await leaveShare()).toEqual({});

  expect(state.rpc).toHaveBeenCalledWith("leave_list");
  expect(state.revalidatePath).toHaveBeenCalledWith("/", "layout");
});

test("게스트가 아니어서 나가기가 거절되면 이유를 안내한다 (sharing-leave 인수 기준 8)", async () => {
  state.rpc.mockResolvedValue({ error: { message: "not_guest" } });

  expect(await leaveShare()).toEqual({ error: "게스트만 공유에서 나갈 수 있습니다." });
  expect(state.revalidatePath).not.toHaveBeenCalled();
});

test("오너는 고른 사람을 내보내고 모든 화면을 새로 읽게 한다 (sharing-leave 인수 기준 5)", async () => {
  expect(await removeMember("u2")).toEqual({});

  expect(state.rpc).toHaveBeenCalledWith("remove_member", { p_user_id: "u2" });
  expect(state.revalidatePath).toHaveBeenCalledWith("/", "layout");
});

test("내보내기가 거절되면 이유를 안내한다 (sharing-leave 인수 기준 5)", async () => {
  state.rpc.mockResolvedValue({ error: { message: "member_not_found" } });
  expect(await removeMember("u2")).toEqual({ error: "이미 공유에서 나간 사람입니다." });

  state.rpc.mockResolvedValue({ error: { message: "not_owner" } });
  expect(await removeMember("u2")).toEqual({
    error: "공유 요청은 목록의 오너만 보낼 수 있습니다.",
  });
});

test("내보내졌다는 안내를 닫으면 안내를 지운다 (sharing-leave 인수 기준 6)", async () => {
  expect(await dismissRemovedNotice()).toEqual({});

  expect(state.rpc).toHaveBeenCalledWith("dismiss_removed_notice");
  expect(state.revalidatePath).toHaveBeenCalledWith("/", "layout");
});

test("오너는 고른 게스트에게 자리를 넘기고 모든 화면을 새로 읽게 한다 (sharing-owner-transfer 인수 기준 3)", async () => {
  expect(await transferOwner("u2")).toEqual({});

  expect(state.rpc).toHaveBeenCalledWith("transfer_owner", { p_user_id: "u2" });
  expect(state.revalidatePath).toHaveBeenCalledWith("/", "layout");
});

test("넘기기가 거절되면 이유를 안내한다 (sharing-owner-transfer 인수 기준 9)", async () => {
  state.rpc.mockResolvedValue({ error: { message: "member_not_found" } });
  expect(await transferOwner("u2")).toEqual({ error: "이미 공유에서 나간 사람입니다." });

  state.rpc.mockResolvedValue({ error: { message: "not_owner" } });
  expect(await transferOwner("u2")).toEqual({
    error: "공유 요청은 목록의 오너만 보낼 수 있습니다.",
  });
  expect(state.revalidatePath).not.toHaveBeenCalled();
});

test("오너를 넘겨받았다는 안내를 닫으면 안내를 지운다 (sharing-owner-transfer 인수 기준 7)", async () => {
  expect(await dismissOwnerNotice()).toEqual({});

  expect(state.rpc).toHaveBeenCalledWith("dismiss_owner_notice");
  expect(state.revalidatePath).toHaveBeenCalledWith("/", "layout");
});

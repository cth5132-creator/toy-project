import { expect, test } from "vitest";

import {
  normalizeEmail,
  shareErrorMessage,
  shareLabel,
  splitRequests,
  toMember,
  validateShareEmail,
} from "@/lib/sharing";

test("이메일은 앞뒤 공백을 지우고 소문자로 맞춘다 (인수 기준 6)", () => {
  expect(normalizeEmail("  Min@Example.COM ")).toBe("min@example.com");
});

test("올바른 이메일은 정규화해서 돌려준다", () => {
  expect(validateShareEmail(" Min@Example.com ")).toEqual({
    ok: true,
    email: "min@example.com",
  });
});

test.each(["", "   ", "민수", "a@", "@b.com", "a b@c.com", "a@b@c.com"])(
  "잘못된 이메일 %j은 안내와 함께 거절한다",
  (raw) => {
    const result = validateShareEmail(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("이메일 형식이 올바르지 않습니다.");
  }
);

test("254자를 넘는 이메일은 거절한다", () => {
  expect(validateShareEmail(`${"a".repeat(250)}@b.com`).ok).toBe(false);
});

test.each([
  ["duplicate_request", "이미 이 이메일로 보낸 요청이 있습니다."],
  ["self_email", "내 이메일에는 요청할 수 없습니다."],
  ["already_member", "이미 같이 쓰는 사람입니다."],
  ["not_owner", "공유 요청은 목록의 오너만 보낼 수 있습니다."],
  ["already_shared", "이미 다른 사람과 공유 중이라 수락할 수 없습니다."],
  ["request_not_found", "요청이 없거나 이미 처리되었습니다."],
  ["not_guest", "게스트만 공유에서 나갈 수 있습니다."],
  ["member_not_found", "이미 공유에서 나간 사람입니다."],
])("데이터베이스 오류 %s는 안내 문구로 바꾼다", (code, message) => {
  expect(shareErrorMessage(`new row failed: ${code}`)).toBe(message);
});

test("알 수 없는 오류는 일반 실패 문구를 쓴다", () => {
  expect(shareErrorMessage("boom")).toBe("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
  expect(shareErrorMessage(undefined)).toBe("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
});

test("구성원 행을 화면용으로 바꾼다", () => {
  expect(toMember({ user_id: "u1", display_name: "채은", role: "owner", is_me: false })).toEqual({
    userId: "u1",
    displayName: "채은",
    role: "owner",
    isMe: false,
  });
});

test("혼자 쓰면 공유 표시가 없고, 같이 쓰면 사람 수를 보여 준다 (인수 기준 16)", () => {
  const me = { userId: "u1", displayName: "민수", role: "owner" as const, isMe: true };
  const other = { userId: "u2", displayName: "채은", role: "guest" as const, isMe: false };
  expect(shareLabel([me])).toBeNull();
  expect(shareLabel([])).toBeNull();
  expect(shareLabel([me, other])).toBe("2명이 공유 중");
});

test("요청을 보낸 것과 받은 것으로 나눈다 (인수 기준 4, 7)", () => {
  const rows = [
    {
      id: "1",
      email: "b@t.test",
      requested_by: "me",
      requested_by_name: "민수",
      requested_by_email: "me@t.test",
    },
    {
      id: "2",
      email: "me@t.test",
      requested_by: "other",
      requested_by_name: "채은",
      requested_by_email: "c@t.test",
    },
  ];
  expect(splitRequests(rows, "me")).toEqual({
    sent: [{ id: "1", email: "b@t.test" }],
    received: [{ id: "2", requestedByName: "채은", requestedByEmail: "c@t.test" }],
  });
});

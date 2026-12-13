// 공유 요청과 구성원을 화면과 서버 동작에서 다루는 순수 함수들. 규칙은 docs/decisions/list-sharing.md를 따른다.

export type ShareRole = "owner" | "guest";
export type ListMember = {
  userId: string;
  displayName: string;
  role: ShareRole;
  isMe: boolean;
};
export type SentRequest = { id: string; email: string };
export type ReceivedRequest = { id: string; requestedByName: string; requestedByEmail: string };

export type MemberRow = {
  user_id: string;
  display_name: string;
  role: string;
  is_me: boolean;
};
export type RequestRow = {
  id: string;
  email: string;
  requested_by: string;
  requested_by_name: string;
  requested_by_email: string;
};

export const REQUEST_COLUMNS =
  "id, email, requested_by, requested_by_name, requested_by_email";

const FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
const EMAIL_ERROR = "이메일 형식이 올바르지 않습니다.";

// 데이터베이스가 돌려주는 오류 코드와 사용자에게 보일 문구.
const ERROR_MESSAGES: Record<string, string> = {
  invalid_email: EMAIL_ERROR,
  duplicate_request: "이미 이 이메일로 보낸 요청이 있습니다.",
  self_email: "내 이메일에는 요청할 수 없습니다.",
  already_member: "이미 같이 쓰는 사람입니다.",
  not_owner: "공유 요청은 목록의 오너만 보낼 수 있습니다.",
  already_shared: "이미 다른 사람과 공유 중이라 수락할 수 없습니다.",
  request_not_found: "요청이 없거나 이미 처리되었습니다.",
  not_guest: "게스트만 공유에서 나갈 수 있습니다.",
  member_not_found: "이미 공유에서 나간 사람입니다.",
};

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateShareEmail(
  raw: string
): { ok: true; email: string } | { ok: false; error: string } {
  const email = normalizeEmail(raw);
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+$/.test(email)) {
    return { ok: false, error: EMAIL_ERROR };
  }
  return { ok: true, email };
}

export function shareErrorMessage(message: string | undefined): string {
  if (message) {
    for (const [code, text] of Object.entries(ERROR_MESSAGES)) {
      if (message.includes(code)) return text;
    }
  }
  return FAILED;
}

export function toMember(row: MemberRow): ListMember {
  return {
    userId: row.user_id,
    displayName: row.display_name,
    role: row.role === "owner" ? "owner" : "guest",
    isMe: row.is_me,
  };
}

// 혼자 쓰면 표시가 없다. 같이 쓰면 사람 수를 보여 준다.
export function shareLabel(members: ListMember[]): string | null {
  return members.length > 1 ? `${members.length}명이 공유 중` : null;
}

// 읽을 수 있는 요청은 내가 보낸 것과 내 이메일 앞으로 온 것뿐이다.
export function splitRequests(
  rows: RequestRow[],
  userId: string
): { sent: SentRequest[]; received: ReceivedRequest[] } {
  const sent: SentRequest[] = [];
  const received: ReceivedRequest[] = [];
  for (const row of rows) {
    if (row.requested_by === userId) {
      sent.push({ id: row.id, email: row.email });
    } else {
      received.push({
        id: row.id,
        requestedByName: row.requested_by_name,
        requestedByEmail: row.requested_by_email,
      });
    }
  }
  return { sent, received };
}

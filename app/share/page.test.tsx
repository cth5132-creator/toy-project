import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import SharePage from "@/app/share/page";

const state = vi.hoisted(() => ({
  members: { data: [] as unknown[] | null, error: null as { message: string } | null },
  requests: { data: [] as unknown[] | null, error: null as { message: string } | null },
  notice: { data: null as { removed_by_name: string } | null, error: null },
  ownerNotice: { data: null as { from_name: string } | null, error: null },
  supplyCount: { count: 0 as number | null, error: null as { message: string } | null },
  vehicleCount: { count: 0 as number | null, error: null as { message: string } | null },
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/share",
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

vi.mock("@/app/share-actions", () => ({
  sendShareRequest: vi.fn(),
  cancelShareRequest: vi.fn(),
  acceptShareRequest: vi.fn(),
  declineShareRequest: vi.fn(),
  leaveShare: vi.fn(),
  removeMember: vi.fn(),
  dismissRemovedNotice: vi.fn(),
  transferOwner: vi.fn(),
  dismissOwnerNotice: vi.fn(),
}));

vi.mock("@/lib/replacement", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/replacement")>()),
  todayInSeoul: () => "2026-12-13",
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: { claims: { sub: "user-1" } } }),
    },
    rpc: async () => state.members,
    from: (table: string) => ({
      select: (_columns?: string, options?: { head?: boolean }) => {
        if (table === "profiles") {
          return {
            eq: () => ({
              maybeSingle: async () => ({ data: { display_name: "민수" } }),
            }),
          };
        }
        if (table === "share_requests") return Promise.resolve(state.requests);
        if (table === "share_notices") {
          return { maybeSingle: async () => state.notice };
        }
        if (table === "owner_notices") {
          return { maybeSingle: async () => state.ownerNotice };
        }
        if (options?.head) {
          return Promise.resolve(table === "supplies" ? state.supplyCount : state.vehicleCount);
        }
        if (table === "vehicles") return { order: async () => ({ data: [], error: null }) };
        return Promise.resolve({ data: [], error: null });
      },
    }),
  }),
}));

const member = (name: string, role: string, me: boolean) => ({
  user_id: `u-${name}`,
  display_name: name,
  role,
  is_me: me,
});

beforeEach(() => {
  state.members = { data: [member("민수", "owner", true)], error: null };
  state.requests = { data: [], error: null };
  state.notice = { data: null, error: null };
  state.ownerNotice = { data: null, error: null };
  state.supplyCount = { count: 3, error: null };
  state.vehicleCount = { count: 1, error: null };
});

test("혼자 쓰는 사람은 공유 요청 입력란을 본다 (sharing-lists 인수 기준 3)", async () => {
  render(await SharePage());

  expect(screen.getByRole("heading", { name: "같이 쓰는 사람" })).toBeInTheDocument();
  expect(screen.getByText("아직 혼자 쓰고 있습니다.")).toBeInTheDocument();
  expect(screen.getByLabelText("공유할 사람의 이메일")).toBeInTheDocument();
});

test("공유 중이면 구성원과 오너를 보여 주고 헤더에 사람 수가 붙는다 (인수 기준 16)", async () => {
  state.members = {
    data: [member("채은", "owner", false), member("민수", "guest", true)],
    error: null,
  };
  render(await SharePage());

  const items = screen.getAllByRole("listitem");
  expect(items[0]).toHaveTextContent("채은");
  expect(items[0]).toHaveTextContent("오너");
  expect(items[1]).toHaveTextContent("민수");
  expect(items[1]).toHaveTextContent("게스트");
  expect(screen.getByText(/2명이 공유 중/)).toBeInTheDocument();
  expect(screen.queryByLabelText("공유할 사람의 이메일")).not.toBeInTheDocument();
});

test("보낸 요청과 받은 요청을 나누어 보여 준다 (인수 기준 4, 7)", async () => {
  state.requests = {
    data: [
      {
        id: "s1",
        email: "b@t.test",
        requested_by: "user-1",
        requested_by_name: "민수",
        requested_by_email: "me@t.test",
      },
      {
        id: "r1",
        email: "me@t.test",
        requested_by: "other",
        requested_by_name: "지수",
        requested_by_email: "jisu@t.test",
      },
    ],
    error: null,
  };
  render(await SharePage());

  expect(screen.getByText("b@t.test")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "지수 요청 수락" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /공유.*받은 요청 1건/ })).toBeInTheDocument();
});

test("수락 경고에 지금 내 목록의 항목 수가 들어간다 (인수 기준 8)", async () => {
  state.requests = {
    data: [
      {
        id: "r1",
        email: "me@t.test",
        requested_by: "other",
        requested_by_name: "지수",
        requested_by_email: "jisu@t.test",
      },
    ],
    error: null,
  };
  render(await SharePage());

  fireEvent.click(screen.getByRole("button", { name: "지수 요청 수락" }));

  const dialog = screen.getByRole("alertdialog");
  expect(within(dialog).getByText(/집 소모품 3개와 차량 1대/)).toBeInTheDocument();
});

test("공유 정보를 불러오지 못하면 오류 안내를 보여 준다", async () => {
  state.members = { data: null, error: { message: "boom" } };
  render(await SharePage());

  expect(screen.getByText("공유 정보를 불러오지 못했습니다")).toBeInTheDocument();
  expect(screen.queryByLabelText("공유할 사람의 이메일")).not.toBeInTheDocument();
});

test("내보내졌다는 안내가 공유 화면에도 보인다 (sharing-leave 인수 기준 6)", async () => {
  state.notice = { data: { removed_by_name: "채은" }, error: null };
  render(await SharePage());

  expect(screen.getByRole("status")).toHaveTextContent("채은님이 공유에서 내보냈습니다");
});

test("오너를 넘겨받았다는 안내가 공유 화면에도 보인다 (sharing-owner-transfer 인수 기준 7)", async () => {
  state.ownerNotice = { data: { from_name: "채은" }, error: null };
  render(await SharePage());

  expect(screen.getByRole("status")).toHaveTextContent("채은님이 오너를 넘겼습니다");
});

import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import Home from "@/app/page";

const state = vi.hoisted(() => ({
  suppliesResult: {
    data: [] as unknown[] | null,
    error: null as { message: string } | null,
  },
  recordsResult: {
    data: [] as unknown[] | null,
    error: null as { message: string } | null,
  },
  vehiclesResult: { data: [] as unknown[], error: null },
  vehicleItemsResult: { data: [] as unknown[], error: null },
  members: { data: [] as unknown[], error: null },
  requests: { data: [] as unknown[], error: null },
  notice: { data: null as { removed_by_name: string } | null, error: null },
  ownerNotice: { data: null as { from_name: string } | null, error: null },
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

vi.mock("@/app/record-actions", () => ({
  addReplacementRecord: vi.fn(),
  deleteReplacementRecord: vi.fn(),
}));

vi.mock("@/app/actions", () => ({
  addSupply: vi.fn(),
  updateSupply: vi.fn(),
  setSupplyStatus: vi.fn(),
  replaceSupply: vi.fn(),
  deleteSupply: vi.fn(),
}));

vi.mock("@/lib/replacement", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/replacement")>()),
  todayInSeoul: () => "2026-12-10",
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: { claims: { sub: "user-1" } } }),
    },
    rpc: async () => state.members,
    from: (table: string) => ({
      select: () => {
        if (table === "share_requests") return Promise.resolve(state.requests);
        if (table === "share_notices") {
          return { maybeSingle: async () => state.notice };
        }
        if (table === "owner_notices") {
          return { maybeSingle: async () => state.ownerNotice };
        }
        if (table === "profiles") {
          return {
            eq: () => ({
              maybeSingle: async () => ({ data: { user_id: "u", display_name: "민수" } }),
            }),
          };
        }
        if (table === "replacement_records") {
          return { not: async () => state.recordsResult };
        }
        if (table === "vehicles") {
          return { order: async () => state.vehiclesResult };
        }
        if (table === "vehicle_items") {
          return Promise.resolve(state.vehicleItemsResult);
        }
        return Promise.resolve(state.suppliesResult);
      },
    }),
  }),
}));

beforeEach(() => {
  state.recordsResult = { data: [], error: null };
  state.vehiclesResult = { data: [], error: null };
  state.vehicleItemsResult = { data: [], error: null };
  state.members = { data: [{ user_id: "u", display_name: "민수", role: "owner", is_me: true }], error: null };
  state.requests = { data: [], error: null };
  state.notice = { data: null, error: null };
  state.ownerNotice = { data: null, error: null };
});

test("항목이 없으면 빈 상태 안내를 보여준다", async () => {
  state.suppliesResult = { data: [], error: null };
  render(await Home());

  expect(screen.getByText(/민수 님/)).toBeInTheDocument();
  expect(screen.getByText("아직 항목이 없습니다")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "로그아웃" })).toBeInTheDocument();
});

test("집 탭이 선택되어 있고 차량 탭으로 가는 링크가 있다 (인수 기준 1)", async () => {
  state.suppliesResult = { data: [], error: null };
  render(await Home());

  expect(screen.getByRole("tab", { name: "집" })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  expect(screen.getByRole("tab", { name: "차량" })).toHaveAttribute(
    "href",
    "/vehicles"
  );
});

test("급한 상태 순으로 항목과 마지막 변경을 보여준다", async () => {
  state.suppliesResult = {
    data: [
      {
        id: "1",
        name: "치약",
        status: "sufficient",
        last_changed_by_name: "채은",
        last_changed_at: "2026-12-10T01:00:00Z",
        cycle_value: null,
        cycle_unit: null,
        last_replaced_on: null,
      },
      {
        id: "2",
        name: "칫솔",
        status: "order_needed",
        last_changed_by_name: "민수",
        last_changed_at: "2026-12-10T02:00:00Z",
        cycle_value: null,
        cycle_unit: null,
        last_replaced_on: null,
      },
    ],
    error: null,
  };
  render(await Home());

  const items = screen.getAllByRole("listitem");
  expect(items[0]).toHaveTextContent("칫솔");
  expect(items[0]).toHaveTextContent("민수");
  expect(items[1]).toHaveTextContent("치약");
  expect(items[1]).toHaveTextContent("채은");
  // 현재 상태에 해당하는 동작은 비활성화된다.
  expect(
    items[0].querySelector("button:disabled")
  ).toHaveTextContent("주문 필요");
  // 이미 충분함인 항목은 "충분함으로"를 누를 수 없고, 주문 필요 항목은 누를 수 있다(인수 기준 15).
  expect(screen.getAllByRole("button", { name: "충분함으로" })[1]).toBeDisabled();
  expect(screen.getAllByRole("button", { name: "충분함으로" })[0]).toBeEnabled();
  // 날짜 정보가 없는 항목에는 교체 주기 관련 표시가 없다(인수 기준 7).
  expect(items[1]).not.toHaveTextContent("교체 임박");
  expect(items[1]).not.toHaveTextContent("마지막 교체");
});

test("교체 주기가 있는 항목은 다음 교체 시기와 임박 표시를 보여준다", async () => {
  state.suppliesResult = {
    data: [
      {
        id: "1",
        name: "정수기 필터",
        status: "sufficient",
        last_changed_by_name: "민수",
        last_changed_at: "2026-12-01T01:00:00Z",
        cycle_value: 3,
        cycle_unit: "month",
        last_replaced_on: "2026-09-15",
      },
      {
        id: "2",
        name: "칫솔",
        status: "sufficient",
        last_changed_by_name: "민수",
        last_changed_at: "2026-12-01T01:00:00Z",
        cycle_value: 1,
        cycle_unit: "month",
        last_replaced_on: "2026-11-01",
      },
    ],
    error: null,
  };
  render(await Home());

  const items = screen.getAllByRole("listitem");
  // 2026-09-15 + 3개월 = 12월 15일(5일 남음, 임박)
  expect(items[1]).toHaveTextContent("다음 교체 12월 15일");
  expect(items[1]).toHaveTextContent("교체 임박");
  expect(items[1]).toHaveTextContent("마지막 교체 9월 15일");
  // 2026-11-01 + 1개월 = 12월 1일(지남)이라 더 위에 온다.
  expect(items[0]).toHaveTextContent("칫솔");
  expect(items[0]).toHaveTextContent("교체 시기 지남");
});

test("목록을 불러오지 못하면 오류 안내를 보여준다", async () => {
  state.suppliesResult = { data: null, error: { message: "boom" } };
  render(await Home());

  expect(screen.getByText("목록을 불러오지 못했습니다")).toBeInTheDocument();
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
});

test("주기는 있는데 교체 기록이 없으면 다음 교체 시기 없이 입력을 안내한다 (replacement-history 인수 기준 12)", async () => {
  state.suppliesResult = {
    data: [
      {
        id: "1",
        name: "정수기 필터",
        status: "sufficient",
        last_changed_by_name: "민수",
        last_changed_at: "2026-12-01T01:00:00Z",
        cycle_value: 3,
        cycle_unit: "month",
        last_replaced_on: null,
      },
    ],
    error: null,
  };
  render(await Home());

  const item = screen.getByRole("listitem");
  expect(item).toHaveTextContent("마지막 교체를 입력해 주세요");
  expect(item).not.toHaveTextContent("다음 교체");
  expect(item).not.toHaveTextContent("교체 임박");
});

test("항목마다 자기 교체 기록 건수를 접힌 채로 보여준다 (replacement-history 인수 기준 1, 13)", async () => {
  state.suppliesResult = {
    data: [
      {
        id: "1",
        name: "정수기 필터",
        status: "sufficient",
        last_changed_by_name: "민수",
        last_changed_at: "2026-12-01T01:00:00Z",
        cycle_value: 3,
        cycle_unit: "month",
        last_replaced_on: "2026-09-15",
      },
      {
        id: "2",
        name: "치약",
        status: "sufficient",
        last_changed_by_name: "민수",
        last_changed_at: "2026-11-01T01:00:00Z",
        cycle_value: null,
        cycle_unit: null,
        last_replaced_on: null,
      },
    ],
    error: null,
  };
  state.recordsResult = {
    data: [
      {
        id: "r1",
        supply_id: "1",
        vehicle_item_id: null,
        replaced_on: "2026-09-15",
        replaced_km: null,
        recorded_by_name: "기존 기록",
        created_at: "2026-12-10T00:00:00Z",
      },
    ],
    error: null,
  };
  render(await Home());

  const [filter, toothpaste] = screen.getAllByRole("listitem");
  expect(within(filter).getByRole("button", { name: "교체 이력 (1건)" })).toBeInTheDocument();
  expect(within(toothpaste).getByRole("button", { name: "교체 이력 (0건)" })).toBeInTheDocument();
  expect(screen.queryByText("기존 기록")).not.toBeInTheDocument();
});

test("교체 기록을 불러오지 못하면 오류 안내를 보여준다", async () => {
  state.suppliesResult = { data: [], error: null };
  state.recordsResult = { data: null, error: { message: "boom" } };
  render(await Home());

  expect(screen.getByText("목록을 불러오지 못했습니다")).toBeInTheDocument();
});

test("집 항목 수정에는 마지막 교체일 입력란이 없고, 추가에서는 비워도 된다 (replacement-history 인수 기준 10, 11)", async () => {
  state.suppliesResult = {
    data: [
      {
        id: "1",
        name: "정수기 필터",
        status: "sufficient",
        last_changed_by_name: "민수",
        last_changed_at: "2026-12-01T01:00:00Z",
        cycle_value: 3,
        cycle_unit: "month",
        last_replaced_on: "2026-09-15",
      },
    ],
    error: null,
  };
  render(await Home());

  fireEvent.click(screen.getByRole("button", { name: "정수기 필터 수정" }));
  expect(screen.getByLabelText("교체 주기")).toBeInTheDocument();
  expect(screen.queryByLabelText(/마지막 교체일/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "취소" }));

  fireEvent.click(screen.getByLabelText("정기적으로 교체하는 항목"));
  const date = screen.getByLabelText(/마지막 교체일/);
  expect(date).toHaveValue("2026-12-10");
  expect(date).not.toBeRequired();
});

test("집 탭을 보고 있어도 차량 탭의 다가온 항목 수가 보인다 (due-signal-display 인수 기준 1)", async () => {
  state.suppliesResult = { data: [], error: null };
  state.vehiclesResult = {
    data: [
      {
        id: "v1",
        name: "아반떼",
        mileage: 35_000,
        mileage_updated_by_name: "채은",
        mileage_updated_at: "2026-12-10T01:00:00Z",
      },
    ],
    error: null,
  };
  state.vehicleItemsResult = {
    data: [
      {
        id: "i1",
        vehicle_id: "v1",
        name: "엔진오일",
        status: "ordered",
        last_changed_by_name: "민수",
        last_changed_at: "2026-12-10T02:00:00Z",
        cycle_km: 10_000,
        cycle_value: null,
        cycle_unit: null,
        last_replaced_on: null,
        last_replaced_km: 20_000,
      },
    ],
    error: null,
  };
  render(await Home());

  expect(screen.getByRole("tab", { name: /차량.*교체가 다가온 항목 1건/ })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "집" })).toBeInTheDocument();
});

test("집 항목이 다가오면 집 탭에 수가 붙는다 (due-signal-display 인수 기준 1)", async () => {
  state.suppliesResult = {
    data: [
      {
        id: "1",
        name: "칫솔",
        status: "sufficient",
        last_changed_by_name: "민수",
        last_changed_at: "2026-12-01T01:00:00Z",
        cycle_value: 1,
        cycle_unit: "month",
        last_replaced_on: "2026-11-01",
      },
    ],
    error: null,
  };
  render(await Home());

  expect(screen.getByRole("tab", { name: /집.*교체가 다가온 항목 1건/ })).toBeInTheDocument();
});

test("다가온 집 항목의 카드만 강조하고 지남이 임박과 다르다 (due-signal-display 인수 기준 4, 5, 6)", async () => {
  const row = (id: string, name: string, lastReplacedOn: string | null, cycle = 1) => ({
    id,
    name,
    status: "sufficient",
    last_changed_by_name: "민수",
    last_changed_at: "2026-12-01T01:00:00Z",
    cycle_value: lastReplacedOn ? cycle : null,
    cycle_unit: lastReplacedOn ? "month" : null,
    last_replaced_on: lastReplacedOn,
  });
  state.suppliesResult = {
    data: [
      row("1", "칫솔", "2026-11-01"), // 12/01 지남
      row("2", "필터", "2026-11-15"), // 12/15 임박
      row("3", "수건", "2026-12-01"), // 1/01 여유
      row("4", "치약", null),
    ],
    error: null,
  };
  render(await Home());

  const dueOf = (name: string) =>
    screen
      .getAllByRole("listitem")
      .find((li) => li.textContent?.startsWith(name))
      ?.querySelector("[data-slot=card]")
      ?.getAttribute("data-due") ?? null;

  expect(dueOf("칫솔")).toBe("overdue");
  expect(dueOf("필터")).toBe("soon");
  expect(dueOf("수건")).toBeNull();
  expect(dueOf("치약")).toBeNull();
  // 강조는 표시일 뿐이라 정렬은 그대로다: 지남, 임박이 위, 나머지는 마지막 변경 순.
  expect(screen.getAllByRole("listitem").map((li) => li.textContent?.slice(0, 2))).toEqual([
    "칫솔",
    "필터",
    "수건",
    "치약",
  ]);
});

test("공유 중이면 헤더에 사람 수가 붙고 공유 화면으로 갈 수 있다 (sharing-lists 인수 기준 16)", async () => {
  state.suppliesResult = { data: [], error: null };
  state.members = {
    data: [
      { user_id: "u", display_name: "민수", role: "owner", is_me: true },
      { user_id: "u", display_name: "채은", role: "guest", is_me: false },
    ],
    error: null,
  };
  render(await Home());

  expect(screen.getByText(/2명이 공유 중/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "공유" })).toHaveAttribute("href", "/share");
});

test("받은 공유 요청이 있으면 헤더 링크에 건수가 붙는다 (sharing-lists 인수 기준 7)", async () => {
  state.suppliesResult = { data: [], error: null };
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
  render(await Home());

  expect(screen.getByRole("link", { name: /공유.*받은 요청 1건/ })).toBeInTheDocument();
});

test("내보내진 사람에게는 누가 내보냈는지 안내가 보인다 (sharing-leave 인수 기준 6)", async () => {
  state.suppliesResult = { data: [], error: null };
  state.notice = { data: { removed_by_name: "채은" }, error: null };
  render(await Home());

  expect(screen.getByRole("status")).toHaveTextContent("채은님이 공유에서 내보냈습니다");
});

test("안내를 읽지 못해도 화면은 그대로 보인다", async () => {
  state.suppliesResult = { data: [], error: null };
  state.notice = { data: null, error: { message: "x" } as never };
  render(await Home());

  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.getByText("아직 항목이 없습니다")).toBeInTheDocument();
});

test("오너를 넘겨받은 사람에게는 누가 넘겼는지 안내가 보인다 (sharing-owner-transfer 인수 기준 7)", async () => {
  state.suppliesResult = { data: [], error: null };
  state.ownerNotice = { data: { from_name: "채은" }, error: null };
  render(await Home());

  expect(screen.getByRole("status")).toHaveTextContent("채은님이 오너를 넘겼습니다");
});

test("오너 안내를 읽지 못해도 화면은 그대로 보인다", async () => {
  state.suppliesResult = { data: [], error: null };
  state.ownerNotice = { data: null, error: { message: "x" } as never };
  render(await Home());

  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.getByText("아직 항목이 없습니다")).toBeInTheDocument();
});

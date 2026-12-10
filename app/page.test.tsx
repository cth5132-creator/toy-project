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
    from: (table: string) => ({
      select: () => {
        if (table === "profiles") {
          return {
            eq: () => ({
              maybeSingle: async () => ({ data: { display_name: "민수" } }),
            }),
          };
        }
        if (table === "replacement_records") {
          return { not: async () => state.recordsResult };
        }
        return Promise.resolve(state.suppliesResult);
      },
    }),
  }),
}));

beforeEach(() => {
  state.recordsResult = { data: [], error: null };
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

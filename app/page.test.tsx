import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import Home from "@/app/page";

const state = vi.hoisted(() => ({
  suppliesResult: {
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
      select: () =>
        table === "profiles"
          ? {
              eq: () => ({
                maybeSingle: async () => ({ data: { display_name: "민수" } }),
              }),
            }
          : Promise.resolve(state.suppliesResult),
    }),
  }),
}));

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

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
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

vi.mock("@/app/actions", () => ({
  addSupply: vi.fn(),
  renameSupply: vi.fn(),
  setSupplyStatus: vi.fn(),
  deleteSupply: vi.fn(),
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

test("급한 상태 순으로 항목과 마지막 변경을 보여준다", async () => {
  state.suppliesResult = {
    data: [
      {
        id: "1",
        name: "치약",
        status: "sufficient",
        last_changed_by_name: "채은",
        last_changed_at: "2026-12-10T01:00:00Z",
      },
      {
        id: "2",
        name: "칫솔",
        status: "order_needed",
        last_changed_by_name: "민수",
        last_changed_at: "2026-12-10T02:00:00Z",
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
});

test("목록을 불러오지 못하면 오류 안내를 보여준다", async () => {
  state.suppliesResult = { data: null, error: { message: "boom" } };
  render(await Home());

  expect(screen.getByText("목록을 불러오지 못했습니다")).toBeInTheDocument();
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
});

import { render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import VehiclesPage from "@/app/vehicles/page";

const state = vi.hoisted(() => ({
  vehicles: { data: [] as unknown[] | null, error: null as { message: string } | null },
  items: { data: [] as unknown[] | null, error: null as { message: string } | null },
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/vehicles",
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

vi.mock("@/app/vehicle-actions", () => ({
  addVehicle: vi.fn(),
  renameVehicle: vi.fn(),
  updateMileage: vi.fn(),
  deleteVehicle: vi.fn(),
  addVehicleItem: vi.fn(),
  updateVehicleItem: vi.fn(),
  setVehicleItemStatus: vi.fn(),
  replaceVehicleItem: vi.fn(),
  deleteVehicleItem: vi.fn(),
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
        if (table === "vehicles") {
          return { order: async () => state.vehicles };
        }
        return Promise.resolve(state.items);
      },
    }),
  }),
}));

const vehicleRow = (id: string, name: string, mileage: number) => ({
  id,
  name,
  mileage,
  mileage_updated_by_name: "채은",
  mileage_updated_at: "2026-12-10T01:00:00Z",
});

const itemRow = (overrides: Record<string, unknown>) => ({
  id: "i1",
  vehicle_id: "v1",
  name: "엔진오일",
  status: "sufficient",
  last_changed_by_name: "민수",
  last_changed_at: "2026-12-10T02:00:00Z",
  cycle_km: null,
  cycle_value: null,
  cycle_unit: null,
  last_replaced_on: null,
  last_replaced_km: null,
  ...overrides,
});

test("차량 탭이 선택되어 있고 차량이 없으면 빈 상태와 추가 입력란을 보여준다 (인수 기준 1, 2)", async () => {
  state.vehicles = { data: [], error: null };
  state.items = { data: [], error: null };
  render(await VehiclesPage());

  expect(screen.getByRole("tab", { name: "차량" })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  expect(screen.getByText("아직 차량이 없습니다")).toBeInTheDocument();
  expect(screen.getByLabelText("새 차량 이름")).toBeEnabled();
  expect(screen.getByRole("button", { name: "차량 추가" })).toBeInTheDocument();
});

test("차량의 이름, 현재 주행거리, 갱신한 사람을 보여준다 (인수 기준 6, 18)", async () => {
  state.vehicles = { data: [vehicleRow("v1", "아반떼", 26_000)], error: null };
  state.items = { data: [], error: null };
  render(await VehiclesPage());

  expect(screen.getByRole("heading", { name: "아반떼" })).toBeInTheDocument();
  expect(screen.getByLabelText("현재 주행거리 (km)")).toHaveValue(26_000);
  expect(screen.getByText(/채은 · .*갱신/)).toBeInTheDocument();
});

test("교체 기록이 없는 기본 항목은 계산 없이 입력을 안내한다 (인수 기준 3)", async () => {
  state.vehicles = { data: [vehicleRow("v1", "아반떼", 26_000)], error: null };
  state.items = {
    data: [
      itemRow({ id: "i1", name: "엔진오일", cycle_km: 10_000, cycle_value: 12, cycle_unit: "month" }),
      itemRow({ id: "i2", name: "타이어", cycle_km: 40_000 }),
      itemRow({ id: "i3", name: "와이퍼", cycle_value: 12, cycle_unit: "month" }),
    ],
    error: null,
  };
  render(await VehiclesPage());

  const rows = screen.getAllByRole("listitem").filter((li) =>
    ["엔진오일", "타이어", "와이퍼"].some((n) => li.textContent?.startsWith(n))
  );
  expect(rows).toHaveLength(3);
  for (const row of rows) {
    expect(row).toHaveTextContent("마지막 교체를 입력해 주세요");
    expect(row).not.toHaveTextContent("다음 교체");
    expect(row).not.toHaveTextContent("교체 임박");
  }
});

test("먼저 닿는 쪽으로 임박·지남을 표시하고 정렬한다 (인수 기준 8, 10, 17)", async () => {
  state.vehicles = { data: [vehicleRow("v1", "아반떼", 26_000)], error: null };
  state.items = {
    data: [
      itemRow({ id: "i1", name: "와이퍼" }),
      itemRow({
        id: "i2",
        name: "엔진오일",
        cycle_km: 10_000,
        last_replaced_km: 13_000,
        cycle_value: 12,
        cycle_unit: "month",
        last_replaced_on: "2026-09-10",
      }),
      itemRow({ id: "i3", name: "타이어", status: "order_needed" }),
    ],
    error: null,
  };
  render(await VehiclesPage());

  const rows = screen
    .getAllByRole("listitem")
    .filter((li) => li.textContent?.includes("마지막 변경") === false)
    .filter((li) =>
      ["엔진오일", "타이어", "와이퍼"].some((n) => li.textContent?.startsWith(n))
    );
  expect(
    rows.map((r) => ["엔진오일", "타이어", "와이퍼"].find((n) => r.textContent?.startsWith(n)))
  ).toEqual(["타이어", "엔진오일", "와이퍼"]);
  const oil = rows[1];
  expect(within(oil).getByText("다음 교체 23,000km (3,000km 지남)")).toBeInTheDocument();
  expect(within(oil).getByText("교체 시기 지남")).toBeInTheDocument();
  expect(oil).toHaveTextContent("다음 교체 2027년 9월 10일");
  expect(oil).toHaveTextContent("마지막 교체 13,000km · 9월 10일");
});

test("주행거리 주기가 없으면 교체 완료는 바로 실행하는 버튼이고 있으면 확인창을 연다 (인수 기준 13, 14)", async () => {
  state.vehicles = { data: [vehicleRow("v1", "아반떼", 26_000)], error: null };
  state.items = {
    data: [
      itemRow({ id: "i1", name: "와이퍼", cycle_value: 12, cycle_unit: "month" }),
      itemRow({ id: "i2", name: "타이어", cycle_km: 40_000 }),
    ],
    error: null,
  };
  render(await VehiclesPage());

  expect(screen.getAllByRole("button", { name: "교체 완료" })).toHaveLength(2);
  const tireButton = screen.getAllByRole("button", { name: "교체 완료" })[1];
  expect(tireButton).toHaveAttribute("aria-haspopup", "dialog");
});

test("차량이 2대면 추가를 막고 이유를 알려 준다 (인수 기준 4)", async () => {
  state.vehicles = {
    data: [vehicleRow("v1", "아반떼", 1000), vehicleRow("v2", "카니발", 2000)],
    error: null,
  };
  state.items = { data: [], error: null };
  render(await VehiclesPage());

  expect(screen.getByRole("button", { name: "차량 추가" })).toBeDisabled();
  expect(screen.getByText(/2대까지 추가할 수 있습니다/)).toBeInTheDocument();
});

test("목록을 불러오지 못하면 오류 안내를 보여준다", async () => {
  state.vehicles = { data: null, error: { message: "boom" } };
  state.items = { data: [], error: null };
  render(await VehiclesPage());

  expect(screen.getByText("차량 목록을 불러오지 못했습니다")).toBeInTheDocument();
});

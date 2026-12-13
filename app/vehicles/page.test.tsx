import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import VehiclesPage from "@/app/vehicles/page";

const state = vi.hoisted(() => ({
  vehicles: { data: [] as unknown[] | null, error: null as { message: string } | null },
  items: { data: [] as unknown[] | null, error: null as { message: string } | null },
  records: { data: [] as unknown[] | null, error: null as { message: string } | null },
  supplies: { data: [] as unknown[], error: null },
  members: { data: [] as unknown[], error: null },
  requests: { data: [] as unknown[], error: null },
  notice: { data: null as { removed_by_name: string } | null, error: null },
  ownerNotice: { data: null as { from_name: string } | null, error: null },
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/vehicles",
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

vi.mock("@/app/record-actions", () => ({
  addReplacementRecord: vi.fn(),
  deleteReplacementRecord: vi.fn(),
}));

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
        if (table === "vehicles") {
          return { order: async () => state.vehicles };
        }
        if (table === "replacement_records") {
          return { not: async () => state.records };
        }
        if (table === "supplies") {
          return Promise.resolve(state.supplies);
        }
        return Promise.resolve(state.items);
      },
    }),
  }),
}));

beforeEach(() => {
  state.records = { data: [], error: null };
  state.supplies = { data: [], error: null };
  state.members = { data: [{ user_id: "u", display_name: "민수", role: "owner", is_me: true }], error: null };
  state.requests = { data: [], error: null };
  state.notice = { data: null, error: null };
  state.ownerNotice = { data: null, error: null };
});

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

test("차량이 5대면 추가를 막고 이유를 알려 준다 (sharing-lists 인수 기준 19)", async () => {
  state.vehicles = {
    data: [1, 2, 3, 4, 5].map((n) => vehicleRow(`v${n}`, `차량${n}`, n * 1000)),
    error: null,
  };
  state.items = { data: [], error: null };
  render(await VehiclesPage());

  expect(screen.getByRole("button", { name: "차량 추가" })).toBeDisabled();
  expect(screen.getByText(/5대까지 추가할 수 있습니다/)).toBeInTheDocument();
});

test("차량이 4대면 아직 추가할 수 있다 (sharing-lists 인수 기준 19)", async () => {
  state.vehicles = {
    data: [1, 2, 3, 4].map((n) => vehicleRow(`v${n}`, `차량${n}`, n * 1000)),
    error: null,
  };
  state.items = { data: [], error: null };
  render(await VehiclesPage());

  fireEvent.change(screen.getByLabelText("새 차량 이름"), { target: { value: "다섯째" } });
  expect(screen.getByRole("button", { name: "차량 추가" })).toBeEnabled();
  expect(screen.queryByText(/5대까지 추가할 수 있습니다/)).not.toBeInTheDocument();
});

test("목록을 불러오지 못하면 오류 안내를 보여준다", async () => {
  state.vehicles = { data: null, error: { message: "boom" } };
  state.items = { data: [], error: null };
  render(await VehiclesPage());

  expect(screen.getByText("차량 목록을 불러오지 못했습니다")).toBeInTheDocument();
});

test("항목마다 자기 교체 기록 건수를 접힌 채로 보여준다 (replacement-history 인수 기준 1)", async () => {
  state.vehicles = { data: [vehicleRow("v1", "아반떼", 26_000)], error: null };
  state.items = {
    data: [
      itemRow({ id: "i1", name: "엔진오일", cycle_km: 10_000 }),
      itemRow({ id: "i2", name: "와이퍼" }),
    ],
    error: null,
  };
  state.records = {
    data: [
      {
        id: "r1",
        supply_id: null,
        vehicle_item_id: "i1",
        replaced_on: "2026-09-10",
        replaced_km: 13_000,
        recorded_by_name: "채은",
        created_at: "2026-09-10T01:00:00Z",
      },
      {
        id: "r2",
        supply_id: null,
        vehicle_item_id: "i1",
        replaced_on: "2026-03-10",
        replaced_km: null,
        recorded_by_name: "기존 기록",
        created_at: "2026-03-10T01:00:00Z",
      },
    ],
    error: null,
  };
  render(await VehiclesPage());

  expect(screen.getByRole("button", { name: "교체 이력 (2건)" })).toHaveAttribute(
    "aria-expanded",
    "false"
  );
  expect(screen.getByRole("button", { name: "교체 이력 (0건)" })).toBeInTheDocument();
});

test("교체 기록을 불러오지 못하면 오류 안내를 보여준다", async () => {
  state.vehicles = { data: [], error: null };
  state.items = { data: [], error: null };
  state.records = { data: null, error: { message: "boom" } };
  render(await VehiclesPage());

  expect(screen.getByText("차량 목록을 불러오지 못했습니다")).toBeInTheDocument();
});

test("항목 수정에는 마지막 교체 입력란이 없고 항목 추가에는 있다 (replacement-history 인수 기준 10, 11)", async () => {
  state.vehicles = { data: [vehicleRow("v1", "아반떼", 26_000)], error: null };
  state.items = { data: [itemRow({ id: "i1", name: "엔진오일", cycle_km: 10_000 })], error: null };
  render(await VehiclesPage());

  fireEvent.click(screen.getByRole("button", { name: "엔진오일 수정" }));
  expect(screen.getByLabelText("항목 이름")).toBeInTheDocument();
  expect(screen.queryByLabelText(/마지막 교체일/)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/마지막 교체 주행거리/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "취소" }));

  fireEvent.click(screen.getByRole("button", { name: "항목 추가" }));
  expect(screen.getByLabelText(/마지막 교체일/)).toBeInTheDocument();
  expect(screen.getByLabelText(/마지막 교체 주행거리/)).toBeInTheDocument();
});

test("차량 탭을 보고 있어도 집 탭의 다가온 항목 수가 보인다 (due-signal-display 인수 기준 1)", async () => {
  state.vehicles = { data: [], error: null };
  state.items = { data: [], error: null };
  state.supplies = {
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
  render(await VehiclesPage());

  expect(screen.getByRole("tab", { name: /집.*교체가 다가온 항목 1건/ })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "차량" })).toBeInTheDocument();
});

test("다가온 차량 항목만 강조하고 지남이 임박과 다르다 (due-signal-display 인수 기준 4, 5)", async () => {
  state.vehicles = { data: [vehicleRow("v1", "아반떼", 35_000)], error: null };
  state.items = {
    data: [
      itemRow({ id: "i1", name: "엔진오일", cycle_km: 10_000, last_replaced_km: 20_000 }), // 지남
      itemRow({ id: "i2", name: "타이어", cycle_km: 10_000, last_replaced_km: 26_000 }), // 36,000 임박
      itemRow({ id: "i3", name: "와이퍼", cycle_km: 10_000, last_replaced_km: 30_000 }), // 여유
      itemRow({ id: "i4", name: "배터리" }),
    ],
    error: null,
  };
  render(await VehiclesPage());

  const dueOf = (name: string) =>
    screen
      .getAllByRole("listitem")
      .find((li) => li.textContent?.startsWith(name))
      ?.getAttribute("data-due") ?? null;

  expect(dueOf("엔진오일")).toBe("overdue");
  expect(dueOf("타이어")).toBe("soon");
  expect(dueOf("와이퍼")).toBeNull();
  expect(dueOf("배터리")).toBeNull();
});

test("차량 탭에서도 공유 링크와 공유 중 표시가 보인다 (sharing-lists 인수 기준 16)", async () => {
  state.vehicles = { data: [], error: null };
  state.items = { data: [], error: null };
  state.members = {
    data: [
      { user_id: "u", display_name: "민수", role: "owner", is_me: true },
      { user_id: "u", display_name: "채은", role: "guest", is_me: false },
      { user_id: "u", display_name: "지수", role: "guest", is_me: false },
    ],
    error: null,
  };
  render(await VehiclesPage());

  expect(screen.getByText(/3명이 공유 중/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "공유" })).toHaveAttribute("href", "/share");
});

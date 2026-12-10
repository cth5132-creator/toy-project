import { describe, expect, test } from "vitest";

import {
  countDueVehicleItems,
  sortVehicleItems,
  validateItemInput,
  validateMileage,
  validateVehicleInput,
  vehicleItemDue,
  type ItemInput,
  type Vehicle,
  type VehicleItem,
} from "@/lib/vehicles";

const TODAY = "2026-12-10";

function item(overrides: Partial<VehicleItem> = {}): VehicleItem {
  return {
    id: "1",
    vehicleId: "v1",
    name: "엔진오일",
    status: "sufficient",
    lastChangedByName: "민수",
    lastChangedAt: "2026-12-01T00:00:00Z",
    cycleKm: null,
    cycleValue: null,
    cycleUnit: null,
    lastReplacedOn: null,
    lastReplacedKm: null,
    records: [],
    ...overrides,
  };
}

describe("vehicleItemDue: 다음 교체 시기 계산 (인수 기준 8–12)", () => {
  test("마지막 교체 주행거리 + 주행거리 주기가 다음 교체 km다 (26,000 + 10,000 → 36,000)", () => {
    const due = vehicleItemDue(
      item({ cycleKm: 10_000, lastReplacedKm: 26_000 }),
      30_000,
      TODAY
    );
    expect(due.km).toEqual({ due: 36_000, remaining: 6_000, state: null });
    expect(due.date).toBeNull();
    expect(due.overall).toBeNull();
  });

  test("마지막 교체일 + 날짜 주기가 다음 교체일이다 (2026-11-30 + 3개월 → 2027-02-28)", () => {
    const due = vehicleItemDue(
      item({ cycleValue: 3, cycleUnit: "month", lastReplacedOn: "2026-11-30" }),
      0,
      TODAY
    );
    expect(due.date).toEqual({ due: "2027-02-28", state: null });
    expect(due.km).toBeNull();
  });

  test("남은 거리가 1,000km 이하이면 임박, 0km도 임박이다", () => {
    const soon = vehicleItemDue(
      item({ cycleKm: 10_000, lastReplacedKm: 20_000 }),
      29_000,
      TODAY
    );
    expect(soon.km?.state).toBe("soon");
    expect(soon.overall).toBe("soon");

    const exactly = vehicleItemDue(
      item({ cycleKm: 10_000, lastReplacedKm: 20_000 }),
      30_000,
      TODAY
    );
    expect(exactly.km?.remaining).toBe(0);
    expect(exactly.overall).toBe("soon");

    const notYet = vehicleItemDue(
      item({ cycleKm: 10_000, lastReplacedKm: 20_000 }),
      28_999,
      TODAY
    );
    expect(notYet.overall).toBeNull();
  });

  test("거리를 넘기면 교체 시기 지남이다", () => {
    const due = vehicleItemDue(
      item({ cycleKm: 10_000, lastReplacedKm: 13_000 }),
      26_000,
      TODAY
    );
    expect(due.km).toEqual({ due: 23_000, remaining: -3_000, state: "overdue" });
    expect(due.overall).toBe("overdue");
  });

  test("두 기준이 있으면 먼저 닿는 쪽이 판단을 정한다: 날짜만 임박", () => {
    const due = vehicleItemDue(
      item({
        cycleKm: 10_000,
        lastReplacedKm: 20_000,
        cycleValue: 1,
        cycleUnit: "month",
        lastReplacedOn: "2026-11-15",
      }),
      21_000,
      TODAY
    );
    expect(due.km?.state).toBeNull();
    expect(due.date).toEqual({ due: "2026-12-15", state: "soon" });
    expect(due.overall).toBe("soon");
  });

  test("한쪽이라도 지났으면 지남이고 다른 쪽이 임박이어도 지남이 이긴다", () => {
    const due = vehicleItemDue(
      item({
        cycleKm: 10_000,
        lastReplacedKm: 13_000,
        cycleValue: 1,
        cycleUnit: "month",
        lastReplacedOn: "2026-11-15",
      }),
      26_000,
      TODAY
    );
    expect(due.km?.state).toBe("overdue");
    expect(due.date?.state).toBe("soon");
    expect(due.overall).toBe("overdue");
  });

  test("기록이 한쪽 기준에만 있으면 있는 기준만 계산하고 없는 기준은 기록 없음이다", () => {
    const due = vehicleItemDue(
      item({
        cycleKm: 10_000,
        lastReplacedKm: 13_000,
        cycleValue: 12,
        cycleUnit: "month",
        lastReplacedOn: null,
      }),
      26_000,
      TODAY
    );
    expect(due.km?.state).toBe("overdue");
    expect(due.date).toBeNull();
    expect(due.kmMissing).toBe(false);
    expect(due.dateMissing).toBe(true);
    expect(due.overall).toBe("overdue");
  });

  test("기본 항목처럼 주기만 있고 기록이 없으면 계산하지 않고 두 기준 모두 기록 없음이다", () => {
    const due = vehicleItemDue(
      item({ cycleKm: 10_000, cycleValue: 12, cycleUnit: "month" }),
      26_000,
      TODAY
    );
    expect(due.km).toBeNull();
    expect(due.date).toBeNull();
    expect(due.kmMissing).toBe(true);
    expect(due.dateMissing).toBe(true);
    expect(due.overall).toBeNull();
  });

  test("주기를 모두 끈 항목은 기록이 있어도 표시할 것이 없다 (인수 기준 12)", () => {
    const due = vehicleItemDue(
      item({ lastReplacedKm: 13_000, lastReplacedOn: "2026-01-01" }),
      99_999,
      TODAY
    );
    expect(due).toEqual({
      km: null,
      date: null,
      kmMissing: false,
      dateMissing: false,
      overall: null,
    });
  });
});

describe("sortVehicleItems: 정렬 (인수 기준 17)", () => {
  test("주문 필요 → 아직 충분함인 지남 → 임박 → 주문 완료 → 나머지 충분함 순이다", () => {
    const mileage = 26_000;
    const plain = item({ id: "plain", name: "와이퍼" });
    const ordered = item({
      id: "ordered",
      status: "ordered",
      cycleKm: 10_000,
      lastReplacedKm: 13_000,
    });
    const soon = item({
      id: "soon",
      cycleKm: 10_000,
      lastReplacedKm: 16_500,
    });
    const overdue = item({
      id: "overdue",
      cycleKm: 10_000,
      lastReplacedKm: 13_000,
    });
    const needed = item({ id: "needed", status: "order_needed" });

    const sorted = sortVehicleItems(
      [plain, ordered, soon, overdue, needed],
      mileage,
      TODAY
    );
    expect(sorted.map((i) => i.id)).toEqual([
      "needed",
      "overdue",
      "soon",
      "ordered",
      "plain",
    ]);
  });

  test("같은 단계는 마지막 변경이 최근인 항목이 위다", () => {
    const older = item({ id: "older", lastChangedAt: "2026-12-01T00:00:00Z" });
    const newer = item({ id: "newer", lastChangedAt: "2026-12-05T00:00:00Z" });
    expect(
      sortVehicleItems([older, newer], 0, TODAY).map((i) => i.id)
    ).toEqual(["newer", "older"]);
  });
});

describe("validateMileage / validateVehicleInput (인수 기준 2, 6)", () => {
  test.each([
    ["0", 0],
    ["26000", 26_000],
    [" 9999999 ", 9_999_999],
  ])("%s는 주행거리로 받는다", (raw, expected) => {
    expect(validateMileage(raw)).toEqual({ ok: true, mileage: expected });
  });

  test.each(["", "  ", "-1", "1.5", "abc", "10000000", "1e3"])(
    "'%s'는 이유와 함께 거부한다",
    (raw) => {
      const result = validateMileage(raw);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toContain("주행거리");
    }
  );

  test("차량 이름은 1자 이상 50자 이하이고 앞뒤 공백은 잘린다", () => {
    expect(validateVehicleInput({ name: "  아반떼 ", mileage: "100" })).toEqual({
      ok: true,
      vehicle: { name: "아반떼", mileage: 100 },
    });
    expect(validateVehicleInput({ name: "   ", mileage: "100" }).ok).toBe(false);
    expect(
      validateVehicleInput({ name: "가".repeat(51), mileage: "100" }).ok
    ).toBe(false);
    expect(
      validateVehicleInput({ name: "가".repeat(50), mileage: "100" }).ok
    ).toBe(true);
  });

  test("이름이 맞아도 주행거리가 틀리면 거부한다", () => {
    expect(validateVehicleInput({ name: "아반떼", mileage: "" }).ok).toBe(false);
  });
});

describe("validateItemInput: 항목 입력 (인수 기준 7)", () => {
  const base: ItemInput = {
    name: "엔진오일",
    kmEnabled: false,
    km: "",
    dateEnabled: false,
    dateValue: "",
    dateUnit: "month",
    lastReplacedOn: "",
    lastReplacedKm: "",
  };

  test("주기를 모두 끄면 주기 없는 항목이고 기록은 비워 둘 수 있다", () => {
    expect(validateItemInput(base, TODAY)).toEqual({
      ok: true,
      item: {
        name: "엔진오일",
        cycleKm: null,
        cycleValue: null,
        cycleUnit: null,
        lastReplacedOn: null,
        lastReplacedKm: null,
      },
    });
  });

  test("체크를 끄면 입력해 둔 주기 값은 버리지만 기록은 남긴다", () => {
    const result = validateItemInput(
      {
        ...base,
        km: "10000",
        dateValue: "12",
        lastReplacedOn: "2026-09-10",
        lastReplacedKm: "26000",
      },
      TODAY
    );
    expect(result).toEqual({
      ok: true,
      item: {
        name: "엔진오일",
        cycleKm: null,
        cycleValue: null,
        cycleUnit: null,
        lastReplacedOn: "2026-09-10",
        lastReplacedKm: 26_000,
      },
    });
  });

  test("두 주기를 모두 켜고 기록 없이 저장할 수 있다", () => {
    const result = validateItemInput(
      {
        ...base,
        kmEnabled: true,
        km: "10000",
        dateEnabled: true,
        dateValue: "12",
        dateUnit: "month",
      },
      TODAY
    );
    expect(result).toEqual({
      ok: true,
      item: {
        name: "엔진오일",
        cycleKm: 10_000,
        cycleValue: 12,
        cycleUnit: "month",
        lastReplacedOn: null,
        lastReplacedKm: null,
      },
    });
  });

  test.each([
    ["주행거리 주기 0", { kmEnabled: true, km: "0" }],
    ["주행거리 주기 1,000,000", { kmEnabled: true, km: "1000000" }],
    ["주행거리 주기 소수", { kmEnabled: true, km: "1.5" }],
    ["주행거리 주기 비어 있음", { kmEnabled: true, km: "" }],
    ["날짜 주기 1000", { dateEnabled: true, dateValue: "1000" }],
    ["날짜 주기 비어 있음", { dateEnabled: true, dateValue: "" }],
    ["날짜 주기 단위 이상함", { dateEnabled: true, dateValue: "3", dateUnit: "year" }],
    ["미래의 마지막 교체일", { lastReplacedOn: "2026-12-11" }],
    ["형식이 틀린 마지막 교체일", { lastReplacedOn: "2026-02-30" }],
    // 첫 기록은 날짜가 필수라 주행거리만으로는 만들 수 없다(replacement-history 인수 기준 11).
    ["날짜 없이 마지막 교체 주행거리만", { lastReplacedKm: "26000" }],
    ["음수 마지막 교체 주행거리", { lastReplacedOn: "2026-09-10", lastReplacedKm: "-5" }],
    ["너무 큰 마지막 교체 주행거리", { lastReplacedOn: "2026-09-10", lastReplacedKm: "10000000" }],
    ["이름 없음", { name: "  " }],
  ])("%s는 저장하지 않고 이유를 알려 준다", (_label, patch) => {
    const result = validateItemInput({ ...base, ...patch }, TODAY);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
  });

  test("오늘 날짜의 마지막 교체일은 받는다", () => {
    const result = validateItemInput({ ...base, lastReplacedOn: TODAY }, TODAY);
    expect(result.ok).toBe(true);
  });
});

describe("countDueVehicleItems: 다가온 항목 수 (due-signal-display 인수 기준 2, 3)", () => {
  const vehicle = (mileage: number, items: VehicleItem[]): Vehicle => ({
    id: "v",
    name: "아반떼",
    mileage,
    mileageUpdatedByName: "민수",
    mileageUpdatedAt: "2026-12-01T00:00:00Z",
    items,
  });

  test("주행거리 기준 임박·지남을 센다 (남은 1,000km 이하)", () => {
    const items = [
      item({ id: "a", cycleKm: 10_000, lastReplacedKm: 26_000 }), // 36,000, 남은 1,000 → 임박
      item({ id: "b", cycleKm: 10_000, lastReplacedKm: 20_000 }), // 30,000, 지남
      item({ id: "c", cycleKm: 10_000, lastReplacedKm: 26_500 }), // 36,500, 남은 1,500 → 아님
    ];
    expect(countDueVehicleItems([vehicle(35_000, items)], TODAY)).toBe(2);
  });

  test("날짜 기준 임박·지남도 세고, 두 기준에 걸려도 한 건으로 센다", () => {
    const items = [
      item({
        id: "a",
        cycleKm: 10_000,
        lastReplacedKm: 20_000,
        cycleValue: 1,
        cycleUnit: "month",
        lastReplacedOn: "2026-10-01",
      }),
      item({ id: "b", cycleValue: 1, cycleUnit: "month", lastReplacedOn: "2026-11-15" }), // 12/15 임박
    ];
    expect(countDueVehicleItems([vehicle(35_000, items)], TODAY)).toBe(2);
  });

  test("교체 기록이 없거나 주기가 없는 항목은 세지 않는다", () => {
    const items = [
      item({ id: "a", cycleKm: 10_000, cycleValue: 12, cycleUnit: "month" }),
      item({ id: "b" }),
    ];
    expect(countDueVehicleItems([vehicle(35_000, items)], TODAY)).toBe(0);
  });

  test("상태와 상관없이 세고, 차량마다 자기 현재 주행거리로 판단한다", () => {
    const due = item({ id: "a", status: "ordered", cycleKm: 10_000, lastReplacedKm: 20_000 });
    const far = item({ id: "b", cycleKm: 10_000, lastReplacedKm: 20_000 });
    expect(
      countDueVehicleItems([vehicle(35_000, [due]), vehicle(21_000, [far])], TODAY)
    ).toBe(1);
  });

  test("차량이 없으면 0이다", () => {
    expect(countDueVehicleItems([], TODAY)).toBe(0);
  });
});

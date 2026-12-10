import { describe, expect, test } from "vitest";

import { countDueSupplies, sortSupplies, type Supply } from "@/lib/supplies";

const TODAY = "2026-12-10";

const supply = (
  name: string,
  status: Supply["status"],
  lastChangedAt: string,
  cycle?: { value: number; unit: Supply["cycleUnit"]; lastReplacedOn: string }
): Supply => ({
  id: name,
  name,
  status,
  lastChangedByName: "조태환",
  lastChangedAt,
  cycleValue: cycle?.value ?? null,
  cycleUnit: cycle?.unit ?? null,
  lastReplacedOn: cycle?.lastReplacedOn ?? null,
  records: [],
});

const names = (supplies: Supply[]) => supplies.map((s) => s.name);

describe("정렬 (인수 기준 11)", () => {
  test("주문 필요, 주문 완료, 충분함 순으로 정렬한다", () => {
    const sorted = sortSupplies(
      [
        supply("치약", "sufficient", "2026-12-10T10:00:00Z"),
        supply("칫솔", "ordered", "2026-12-10T09:00:00Z"),
        supply("샴푸", "order_needed", "2026-12-10T08:00:00Z"),
      ],
      TODAY
    );

    expect(names(sorted)).toEqual(["샴푸", "칫솔", "치약"]);
  });

  test("같은 상태 안에서는 최근에 바뀐 항목이 위에 온다", () => {
    const sorted = sortSupplies(
      [
        supply("오래된", "order_needed", "2026-12-09T10:00:00Z"),
        supply("최근", "order_needed", "2026-12-10T10:00:00Z"),
      ],
      TODAY
    );

    expect(names(sorted)).toEqual(["최근", "오래된"]);
  });

  test("아직 충분함인 교체 임박·지남 항목이 주문 완료보다 위에 온다", () => {
    const sorted = sortSupplies(
      [
        supply("그냥 충분함", "sufficient", "2026-12-10T10:00:00Z"),
        supply("주문함", "ordered", "2026-12-10T10:00:00Z"),
        supply("임박", "sufficient", "2026-12-01T10:00:00Z", {
          value: 10,
          unit: "day",
          lastReplacedOn: "2026-12-01",
        }),
        supply("주문 필요", "order_needed", "2026-11-01T10:00:00Z"),
      ],
      TODAY
    );

    expect(names(sorted)).toEqual(["주문 필요", "임박", "주문함", "그냥 충분함"]);
  });

  test("임박·지남 항목끼리는 다음 교체 시기가 빠른 것이 위다", () => {
    const sorted = sortSupplies(
      [
        supply("나중", "sufficient", "2026-12-10T10:00:00Z", {
          value: 10,
          unit: "day",
          lastReplacedOn: "2026-12-05",
        }),
        supply("이미 지남", "sufficient", "2026-01-01T10:00:00Z", {
          value: 1,
          unit: "week",
          lastReplacedOn: "2026-11-01",
        }),
      ],
      TODAY
    );

    expect(names(sorted)).toEqual(["이미 지남", "나중"]);
  });

  test("교체 시기가 8일 이상 남은 충분함 항목은 임박으로 올리지 않는다", () => {
    const sorted = sortSupplies(
      [
        supply("한참 남음", "sufficient", "2026-12-10T10:00:00Z", {
          value: 3,
          unit: "month",
          lastReplacedOn: "2026-12-01",
        }),
        supply("주문함", "ordered", "2026-12-01T10:00:00Z"),
      ],
      TODAY
    );

    expect(names(sorted)).toEqual(["주문함", "한참 남음"]);
  });

  test("원본 배열을 바꾸지 않는다", () => {
    const input = [
      supply("a", "sufficient", "2026-12-10T10:00:00Z"),
      supply("b", "order_needed", "2026-12-10T10:00:00Z"),
    ];
    sortSupplies(input, TODAY);

    expect(names(input)).toEqual(["a", "b"]);
  });
});

describe("countDueSupplies: 다가온 항목 수 (due-signal-display 인수 기준 2, 3)", () => {
  const cycle = (lastReplacedOn: string) => ({
    value: 1,
    unit: "month" as const,
    lastReplacedOn,
  });

  test("교체 임박(7일 이하)과 교체 시기 지남을 센다", () => {
    const supplies = [
      supply("지남", "sufficient", "2026-12-01T00:00:00Z", cycle("2026-10-01")), // 11/01 지남
      supply("당일", "sufficient", "2026-12-01T00:00:00Z", cycle("2026-11-10")), // 12/10 당일
      supply("7일 남음", "sufficient", "2026-12-01T00:00:00Z", cycle("2026-11-17")), // 12/17
    ];
    expect(countDueSupplies(supplies, TODAY)).toBe(3);
  });

  test("8일 이상 남았으면 세지 않는다", () => {
    const supplies = [
      supply("8일 남음", "sufficient", "2026-12-01T00:00:00Z", cycle("2026-11-18")), // 12/18
    ];
    expect(countDueSupplies(supplies, TODAY)).toBe(0);
  });

  test("주기가 없거나 교체 기록이 없는 항목은 세지 않는다", () => {
    const supplies = [
      supply("치약", "sufficient", "2026-12-01T00:00:00Z"),
      { ...supply("필터", "sufficient", "2026-12-01T00:00:00Z"), cycleValue: 3, cycleUnit: "month" as const },
    ];
    expect(countDueSupplies(supplies, TODAY)).toBe(0);
  });

  test("상태와 상관없이 센다 (주문 완료도 교체 전까지 다가온 항목이다)", () => {
    const supplies = [
      supply("a", "order_needed", "2026-12-01T00:00:00Z", cycle("2026-10-01")),
      supply("b", "ordered", "2026-12-01T00:00:00Z", cycle("2026-10-01")),
      supply("c", "sufficient", "2026-12-01T00:00:00Z", cycle("2026-10-01")),
    ];
    expect(countDueSupplies(supplies, TODAY)).toBe(3);
  });

  test("항목이 없으면 0이다", () => {
    expect(countDueSupplies([], TODAY)).toBe(0);
  });
});

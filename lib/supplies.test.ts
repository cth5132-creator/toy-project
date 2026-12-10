import { expect, test } from "vitest";

import { sortSupplies, type Supply } from "@/lib/supplies";

const supply = (
  name: string,
  status: Supply["status"],
  lastChangedAt: string
): Supply => ({
  id: name,
  name,
  status,
  lastChangedByName: "조태환",
  lastChangedAt,
});

test("주문 필요, 주문 완료, 충분함 순으로 정렬한다", () => {
  const sorted = sortSupplies([
    supply("치약", "sufficient", "2026-12-10T10:00:00Z"),
    supply("칫솔", "ordered", "2026-12-10T09:00:00Z"),
    supply("샴푸", "order_needed", "2026-12-10T08:00:00Z"),
  ]);

  expect(sorted.map((s) => s.name)).toEqual(["샴푸", "칫솔", "치약"]);
});

test("같은 상태 안에서는 최근에 바뀐 항목이 위에 온다", () => {
  const sorted = sortSupplies([
    supply("오래된", "order_needed", "2026-12-09T10:00:00Z"),
    supply("최근", "order_needed", "2026-12-10T10:00:00Z"),
  ]);

  expect(sorted.map((s) => s.name)).toEqual(["최근", "오래된"]);
});

test("원본 배열을 바꾸지 않는다", () => {
  const input = [
    supply("a", "sufficient", "2026-12-10T10:00:00Z"),
    supply("b", "order_needed", "2026-12-10T10:00:00Z"),
  ];
  sortSupplies(input);

  expect(input.map((s) => s.name)).toEqual(["a", "b"]);
});

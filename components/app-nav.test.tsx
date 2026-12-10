import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { AppNav } from "@/components/app-nav";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

test("두 탭 모두 자기 다가온 항목 수가 보이고 보조 기술이 읽을 수 있다 (인수 기준 1, 8)", () => {
  render(<AppNav dueCounts={{ home: 1, vehicles: 2 }} />);

  const vehicle = screen.getByRole("tab", { name: /차량.*교체가 다가온 항목 2건/ });
  expect(vehicle).toHaveTextContent("2");
  const home = screen.getByRole("tab", { name: /집.*교체가 다가온 항목 1건/ });
  expect(home).toHaveTextContent("1");
});

test("다가온 항목이 없으면 숫자를 붙이지 않는다 (인수 기준 4)", () => {
  render(<AppNav dueCounts={{ home: 0, vehicles: 0 }} />);

  expect(screen.getByRole("tab", { name: "집" })).toHaveTextContent(/^집$/);
  expect(screen.getByRole("tab", { name: "차량" })).toHaveTextContent(/^차량$/);
});

test("수를 읽지 못했으면 숫자를 붙이지 않는다", () => {
  render(<AppNav dueCounts={{ home: null, vehicles: null }} />);

  expect(screen.getByRole("tab", { name: "집" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "차량" })).toBeInTheDocument();
});

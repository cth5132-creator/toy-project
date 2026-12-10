import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { updateMileage } from "@/app/vehicle-actions";
import { VehicleList } from "@/components/vehicle-list";
import type { Vehicle } from "@/lib/vehicles";

vi.mock("@/app/vehicle-actions", () => ({
  addVehicle: vi.fn(),
  renameVehicle: vi.fn(),
  updateMileage: vi.fn(async () => ({})),
  deleteVehicle: vi.fn(),
  addVehicleItem: vi.fn(),
  updateVehicleItem: vi.fn(),
  setVehicleItemStatus: vi.fn(),
  replaceVehicleItem: vi.fn(),
  deleteVehicleItem: vi.fn(),
}));

const vehicle = (mileage: number): Vehicle => ({
  id: "v1",
  name: "아반떼",
  mileage,
  mileageUpdatedByName: "민수",
  mileageUpdatedAt: `2026-12-10T0${mileage % 10}:00:00Z`,
  items: [],
});

test("다른 곳에서 주행거리가 올라간 뒤 저장해도 화면에 보이는 값을 저장한다 (인수 기준 6, 13)", async () => {
  const { rerender } = render(
    <VehicleList vehicles={[vehicle(26_000)]} today="2026-12-10" />
  );

  // 교체 완료가 현재 주행거리를 27,000으로 올려 새 값이 내려온 상황.
  rerender(<VehicleList vehicles={[vehicle(27_000)]} today="2026-12-10" />);
  expect(screen.getByLabelText("현재 주행거리 (km)")).toHaveValue(27_000);

  fireEvent.click(screen.getByRole("button", { name: "저장" }));

  expect(updateMileage).toHaveBeenCalledWith("v1", "27000");
});

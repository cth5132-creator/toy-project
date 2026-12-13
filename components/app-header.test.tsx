import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { AppHeader } from "@/components/app-header";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

const dueCounts = { home: 0, vehicles: 0 };

test("공유 화면으로 가는 링크가 있다", () => {
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: 1, incoming: 0 }}
    />
  );

  expect(screen.getByRole("link", { name: "공유" })).toHaveAttribute("href", "/share");
  expect(screen.queryByText(/공유 중/)).not.toBeInTheDocument();
});

test("같이 쓰는 중이면 사람 수를 보여 준다 (인수 기준 16)", () => {
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: 3, incoming: 0 }}
    />
  );

  expect(screen.getByText(/3명이 공유 중/)).toBeInTheDocument();
});

test("받은 요청이 있으면 링크에 건수가 붙는다 (인수 기준 7)", () => {
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: 1, incoming: 2 }}
    />
  );

  expect(screen.getByRole("link", { name: /공유.*받은 요청 2건/ })).toBeInTheDocument();
});

test("공유 정보를 읽지 못해도 링크는 남고 표시는 없다", () => {
  render(
    <AppHeader
      section="집 소모품"
      displayName="민수"
      dueCounts={dueCounts}
      share={{ members: null, incoming: null }}
    />
  );

  expect(screen.getByRole("link", { name: "공유" })).toBeInTheDocument();
  expect(screen.queryByText(/공유 중/)).not.toBeInTheDocument();
});

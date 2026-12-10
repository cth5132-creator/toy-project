import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import Home from "@/app/page";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: { claims: { sub: "user-1" } } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { display_name: "민수" } }),
        }),
      }),
    }),
  }),
}));

test("로그인한 사용자의 표시 이름과 로그아웃 버튼을 보여준다", async () => {
  render(await Home());

  expect(
    screen.getByRole("heading", { level: 1, name: "갈 때 됐다" })
  ).toBeInTheDocument();
  expect(screen.getByText(/민수 님으로 로그인했습니다/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "로그아웃" })).toBeInTheDocument();
});

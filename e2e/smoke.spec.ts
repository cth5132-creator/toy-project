import { expect, test } from "@playwright/test";

test("로그인하지 않고 홈을 열면 로그인 화면으로 간다", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page).toHaveTitle("갈 때 됐다");
  await expect(page.getByText("이메일과 비밀번호로 로그인합니다.")).toBeVisible();
});

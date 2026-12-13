import { expect, test } from "@playwright/test";

test("로그인하지 않고 홈을 열면 로그인 화면으로 간다", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page).toHaveTitle("갈 때 됐다");
  await expect(page.getByText("이메일과 비밀번호로 로그인합니다.")).toBeVisible();
});

test("로그인하지 않아도 앱 설치 안내를 보고 APK를 내려받을 수 있다", async ({ page, request }) => {
  await page.goto("/download");

  await expect(page).toHaveURL(/\/download$/);
  await expect(page.getByRole("link", { name: "APK 내려받기" })).toHaveAttribute("href", "/galttae.apk");
  await expect(page.getByText("홈 화면에 추가", { exact: false }).first()).toBeVisible();

  const apk = await request.get("/galttae.apk", { maxRedirects: 0 });
  expect(apk.status()).toBe(200);
});

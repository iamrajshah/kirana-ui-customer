import { expect, test } from "@playwright/test";

test("guest Orders explains sign-in and returns to the same shop after login", async ({
  page,
}) => {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith("/storefront/shop-2")
      ? { tenantId: "2", slug: "shop-2", name: "QA Store", preferences: {} }
      : path.endsWith("/customer-auth/login")
        ? {
            token: "qa-order-entry",
            customer: { id: "20", name: "Browser QA", phone: "9000000203" },
            tenant: { id: "2", name: "QA Store" },
          }
        : [];
    await route.fulfill({ json: { success: true, data } });
  });

  await page.goto("/shop/shop-2/orders");
  await expect(page).toHaveURL(/\/shop\/shop-2\/login\?continue=orders$/);
  await expect(
    page.getByText("Sign in to view your orders from this shop."),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Sign in to view your orders from this shop."),
  ).toBeVisible();

  await page.locator('input[type="tel"]').pressSequentially("9000000203");
  await page.locator('input[type="password"]').pressSequentially("FixturePassword");
  await page
    .locator("ion-button:visible")
    .filter({ hasText: /^login$/i })
    .click();
  await expect(page).toHaveURL(/\/shop\/shop-2\/orders$/);
});

import { expect, test } from "@playwright/test";

test("guest Orders explains sign-in and returns to the same shop after login", async ({
  page,
}) => {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path.endsWith("/storefront/shop-2")) {
      data = { tenantId: "2", slug: "shop-2", name: "QA Store", preferences: {} };
    } else if (path.endsWith("/customer-auth/login")) {
      data = {
        token: "qa-order-entry",
        customer: { id: "20", name: "Browser QA", phone: "9000000203" },
        tenant: { id: "2", name: "QA Store" },
      };
    }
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

test("a bare shop link opens the canonical tenant catalogue", async ({ page }) => {
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path === "/api/v1/storefront/shop-2") {
      data = { tenantId: "2", slug: "shop-2", name: "Fixture Grocer", preferences: {} };
    } else if (path === "/api/v1/catalog/products") {
      data = { products: [] };
    }
    return route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/shop/Shop-2/");
  await expect(page).toHaveURL(/\/shop\/shop-2\/home$/);
  await expect(page.getByText("Fixture Grocer").first()).toBeVisible();
});

test("catalogue card separates product navigation from its quantity controls", async ({ page }) => {
  const product = {
    id: "41", name: "Fixture Dal", variants: [
      { id: "410", size: "1 kg", selling_price: 80, in_stock: true, quantity: 8 },
    ],
  };
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path === "/api/v1/storefront/shop-2") data = { tenantId: "2", slug: "shop-2", name: "Fixture Grocer", preferences: {} };
    if (path === "/api/v1/catalog/products") data = { products: [product], pagination: { total: 1 } };
    if (path === "/api/v1/catalog/products/41") data = product;
    return route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/shop/shop-2/home");
  const card = page.locator(".storefront-product-card").filter({ hasText: "Fixture Dal" });
  await card.locator(".storefront-product-card__add").click();
  await card.locator(".storefront-product-card__stepper-button").last().click();
  await expect(card.locator(".storefront-product-card__stepper > span")).toHaveText("2");
  await card.locator(".storefront-product-card__stepper-button").first().click();
  await expect(card.locator(".storefront-product-card__stepper > span")).toHaveText("1");
  await expect(page).toHaveURL(/\/shop\/shop-2\/home$/);
  const details = card.getByRole("button", { name: /view details.*fixture dal/i });
  await details.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/shop\/shop-2\/product\/41$/);
});

import { expect, test } from "@playwright/test";

test("a shopper can browse and search past the first 50 products", async ({
  page,
}) => {
  const offsets: { search: string; skip: number }[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    let data: unknown = [];
    if (url.pathname.endsWith("/storefront/shop-2")) {
      data = {
        tenantId: "2",
        slug: "shop-2",
        name: "Fixture Grocer",
        preferences: {},
      };
    } else if (url.pathname.endsWith("/catalog/products")) {
      const skip = Number(url.searchParams.get("skip"));
      const search = url.searchParams.get("search") || "";
      offsets.push({ skip, search });
      const products = Array.from({ length: skip === 0 ? 50 : 1 }, (_, i) => ({
        id: String(skip + i + 1),
        name: [search || "Browse", skip + i + 1].join(" "),
        variants: [
          { id: String(skip + i + 1), selling_price: 30, in_stock: true },
        ],
      }));
      data = { products, pagination: { skip, take: 50, total: 51 } };
    }
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/shop/shop-2/home");
  const more = page.getByRole("button", { name: "Load more products" });
  await more.click();
  await expect(
    page.getByRole("heading", { name: "Browse 51", exact: true }),
  ).toBeVisible();
  await expect(more).toHaveCount(0);
  await page.locator("ion-searchbar input").fill("Rice");
  await more.click();
  await expect(
    page.getByRole("heading", { name: "Rice 51", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Browse 51", exact: true }),
  ).toHaveCount(0);
  expect(offsets).toContainEqual({ skip: 50, search: "Rice" });
  await expect(more).toHaveCount(0);
});

test("adding a variant again uses its current price and public stock limit", async ({
  page,
}) => {
  let price = 30;
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    let data: unknown = [];
    if (url.pathname.endsWith("/storefront/shop-2")) {
      data = {
        tenantId: "2",
        slug: "shop-2",
        name: "Fixture Grocer",
        preferences: { showStockQuantity: true },
      };
    } else if (url.pathname.endsWith("/catalog/products")) {
      data = {
        products: [
          {
            id: "1",
            name: "Rice",
            variants: [
              {
                id: "7",
                selling_price: price,
                in_stock: true,
                quantity: price === 30 ? 10 : 2,
              },
            ],
          },
        ],
      };
    }
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/shop/shop-2/home");
  const card = page
    .locator(".storefront-product-card")
    .filter({ hasText: "Rice" });
  await card.locator(".storefront-product-card__add").click();
  price = 40;
  await page.reload();
  await card.locator(".storefront-product-card__stepper-button").last().click();
  await expect(
    card.locator(".storefront-product-card__stepper > span"),
  ).toHaveText("2");
  const items = await page.evaluate(
    () => JSON.parse(localStorage.getItem("kirana_cart")!).items,
  );
  expect(items).toMatchObject([
    { variant_id: "7", quantity: 2, price: 40, max_quantity: 2 },
  ]);
});

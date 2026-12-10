// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import HomePage from "../src/features/catalog/HomePage";
import { apiService } from "../src/services/api";
import { toast } from "../src/services/toast";
import { renderPage, resetShop } from "./shopper-view";
import en from "../src/services/locales/en.json";
vi.mock("@ionic/react", () => import("./ionic-controls"));
vi.mock("../src/components/AppHeader", () => ({ default: () => null }));
const tea = {
  id: "t",
  name: "Tea",
  variants: [{ id: "v", selling_price: 20, mrp_price: 30, in_stock: true }],
};
const rice = {
  id: "r",
  name: "Rice",
  variants: [{ id: "r1", selling_price: 80, in_stock: true }],
};
const result = (products: unknown[], total = products.length) => ({
  success: true,
  data: { products, pagination: { total } },
});
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
beforeEach(() => {
  resetShop();
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(apiService, "getCategories").mockResolvedValue({
    success: true,
    data: [
      { id: "a", name: "Grains" },
      { id: "b", name: "Drinks" },
    ],
  });
  vi.spyOn(apiService, "getOffers").mockResolvedValue({
    success: true,
    data: [],
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const open = (suffix = "") =>
  renderPage(<HomePage />, "/shop/market/home" + suffix, "/shop/:slug/home");
it("merges overlapping catalogue pages, narrows offers, and navigates a featured product", async () => {
  const fetch = vi
    .spyOn(apiService, "getProducts")
    .mockResolvedValueOnce(result([tea], 3))
    .mockResolvedValueOnce(result([tea, rice], 3));
  open("#catalog");
  await screen.findByRole("button", { name: /view details.*tea/i });
  press(en.load_more_products);
  await screen.findByRole("button", { name: /view details.*rice/i });
  expect(fetch.mock.calls.map(([params]) => params?.skip)).toEqual([0, 1]);
  expect(
    screen.getAllByRole("button", { name: /view details.*tea/i }),
  ).toHaveLength(1);
  press(/offers/i);
  expect(
    screen.queryByRole("button", { name: /view details.*rice/i }),
  ).toBeNull();
  press(en.show_all_products);
  expect(
    screen.getByRole("button", { name: /view details.*rice/i }),
  ).toBeTruthy();
  press(new RegExp(en.featured_deal, "i"));
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/product/t",
  );
});
it("resolves search races and scopes category selections, including the expanded category browser", async () => {
  const first = Promise.withResolvers<ReturnType<typeof result>>();
  const fetch = vi
    .spyOn(apiService, "getProducts")
    .mockReturnValueOnce(first.promise)
    .mockResolvedValue(result([rice]));
  open();
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  fireEvent.change(screen.getByPlaceholderText(en.search_products), {
    target: { value: " rice " },
  });
  await screen.findByRole("button", { name: /view details.*rice/i });
  await act(async () => first.resolve(result([tea])));
  expect(
    screen.queryByRole("button", { name: /view details.*tea/i }),
  ).toBeNull();
  expect(fetch.mock.calls.at(-1)?.[0]?.search).toBe("rice");
  press(en.see_all);
  const browser = document.getElementById("bazaar-category-browser")!;
  fireEvent.click(within(browser).getByRole("button", { name: /grains/i }));
  await waitFor(() =>
    expect(fetch.mock.calls.at(-1)?.[0]?.category_id).toBe("a"),
  );
  press(en.see_all);
  press(en.close);
  expect(document.getElementById("bazaar-category-browser")).toBeNull();
});
it("recovers from malformed results and refreshes categories, offers and catalogue together", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const notify = vi.spyOn(toast, "error");
  vi.mocked(apiService.getCategories).mockRejectedValueOnce(
    new Error("offline"),
  );
  vi.mocked(apiService.getOffers)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({
      success: true,
      data: [
        {
          id: "f",
          product_id: "t",
          title: "Tea promotion",
          description: "Offer",
          product: {
            product_variants: [
              { image_url: "/tea.jpg", selling_price: 20, mrp_price: 25 },
            ],
          },
        },
        { id: "g", title: "Shop news" },
      ],
    });
  vi.spyOn(apiService, "getProducts")
    .mockResolvedValueOnce({ success: true, data: {} })
    .mockResolvedValue(result([rice]));
  open();
  await waitFor(() =>
    expect(notify).toHaveBeenCalledWith(en.load_products_failed),
  );
  expect(notify).toHaveBeenCalledWith(en.load_categories_failed);
  press("Pull to refresh");
  const promo = await screen.findByRole("button", { name: /tea promotion/i });
  fireEvent.error(within(promo).getByRole("img", { hidden: true }));
  fireEvent.click(promo);
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/product/t",
  );
});

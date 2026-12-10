// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { SavedBasket } from "../src/features/basket/SavedBasket";
import { BasketReview } from "../src/features/basket/BasketReview";
import { GroceryList } from "../src/features/basket/GroceryList";
import CartPage from "../src/features/cart/CartPage";
import { useCartStore } from "../src/store/cart.store";
import { storageService } from "../src/services/storage";
import { apiService } from "../src/services/api";
import en from "../src/services/locales/en.json";
import { renderPage, resetShop } from "./shopper-view";
vi.mock("@ionic/react", () => import("./ionic-controls"));
vi.mock("../src/components/AppHeader", () => ({ default: () => null }));
beforeEach(resetShop);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const path = "/shop/market/cart";
const line = {
  product_id: "p",
  variant_id: "v",
  product_name: "Tea",
  price: 25,
  quantity: 2,
};
const variant = {
  id: "v",
  size: "box",
  selling_price: 30,
  inventory: { in_stock: true, quantity: 3 },
};
const product = { id: "p", name: "Tea", product_variants: [variant] };
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

it("stores only references, reviews current price and stock and commits only selected lines", async () => {
  await useCartStore.getState().addItem(line, 2);
  vi.spyOn(apiService, "getProductById").mockResolvedValue({
    success: true,
    data: product,
  });
  renderPage(<SavedBasket />, path, path);
  press(en.basket_save);
  expect(JSON.parse(localStorage.getItem("kirana-saved-basket:a")!)).toEqual([
    { product_id: "p", variant_id: "v", product_name: "Tea", quantity: 2 },
  ]);
  press(en.basket_replace);
  press(en.basket_load);
  const checkbox = await screen.findByRole("checkbox");
  fireEvent.click(checkbox);
  expect(
    (screen.getByRole("button", { name: en.add_to_cart }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(checkbox);
  press(en.add_to_cart);
  expect(useCartStore.getState().items).toMatchObject([
    { variant_id: "v", quantity: 3, price: 30 },
  ]);
  expect(screen.getByText(en.added_to_cart)).toBeTruthy();
});
it.each([
  "broken-json",
  "{}",
  JSON.stringify([null, { product_id: "p" }, { ...line, quantity: 0 }]),
])(
  "ignores invalid saved baskets without losing a current cart",
  async (stored) => {
    localStorage.setItem("kirana-saved-basket:a", stored);
    await useCartStore.getState().addItem(line);
    renderPage(<SavedBasket />, path, path);
    expect(screen.queryByRole("button", { name: en.basket_load })).toBeNull();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage full");
    });
    press(en.basket_save);
    expect(screen.getByRole("alert").textContent).toBe(en.basket_review_failed);
    expect(useCartStore.getState().getItemCount()).toBe(1);
  },
);
it("keeps a missing product unavailable and allows a fresh review after a network error", async () => {
  vi.spyOn(apiService, "getProductById")
    .mockRejectedValueOnce(new Error("offline"))
    .mockRejectedValueOnce({ response: { status: 404 } })
    .mockResolvedValueOnce({ success: false });
  renderPage(<BasketReview entries={[line]} label="Review" />, path, path);
  press("Review");
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    en.basket_review_failed,
  );
  press("Review");
  expect(
    await screen.findByText(new RegExp(en.out_of_stock, "i")),
  ).toBeTruthy();
  press(en.cancel);
  expect(screen.queryByText(new RegExp(en.out_of_stock, "i"))).toBeNull();
  press("Review");
  await screen.findByText(new RegExp(en.out_of_stock, "i"));
  expect(useCartStore.getState().items).toEqual([]);
});
it("discards an in-flight review if the active shop changes", async () => {
  const gate = Promise.withResolvers<{ success: true; data: typeof product }>();
  vi.spyOn(apiService, "getProductById").mockReturnValue(gate.promise);
  renderPage(<BasketReview entries={[line]} label="Review" />, path, path);
  press("Review");
  storageService.removeStorefront();
  gate.resolve({ success: true, data: product });
  await waitFor(() => expect(screen.queryByText(en.loading)).toBeNull());
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(useCartStore.getState().items).toEqual([]);
});
it("builds a grocery list from bounded requests and adds selected products at reviewed prices", async () => {
  const results = {
    data: {
      products: [
        {
          ...product,
          variants: [
            { ...variant, in_stock: true },
            { ...variant, id: "sold", in_stock: false },
          ],
        },
      ],
    },
  };
  const search = vi
    .spyOn(apiService, "getProducts")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ data: {} })
    .mockResolvedValue(results);
  vi.spyOn(apiService, "getProductById").mockResolvedValue({
    success: true,
    data: product,
  });
  renderPage(<GroceryList />, path, path);
  fireEvent.click(screen.getByText(en.grocery_list));
  press(en.grocery_prepare);
  expect(screen.getByText(en.grocery_list_invalid)).toBeTruthy();
  const list = screen.getByRole("textbox");
  fireEvent.change(list, {
    target: { value: Array(32).fill("rice").join("\n") },
  });
  press(en.grocery_prepare);
  expect(screen.getByText(en.grocery_list_invalid)).toBeTruthy();
  fireEvent.change(list, { target: { value: "2 x tea\n rice " } });
  press(en.grocery_prepare);
  press(en.grocery_find);
  expect(await screen.findByText(en.basket_review_failed)).toBeTruthy();
  press(en.grocery_find);
  await screen.findByText(en.grocery_no_matches);
  press(en.grocery_find);
  fireEvent.click(await screen.findByRole("button", { name: /Tea.*box/ }));
  expect(search).toHaveBeenCalledWith({ search: "tea", take: 8 });
  press(en.grocery_previous);
  press(en.grocery_next);
  press(en.grocery_find);
  fireEvent.click(await screen.findByRole("button", { name: /Tea.*box/ }));
  expect(search).toHaveBeenCalledWith({ search: "rice", take: 8 });
  press(/review.*2/i);
  await screen.findAllByRole("checkbox");
  press(en.add_to_cart);
  expect(useCartStore.getState().items).toMatchObject([
    { variant_id: "v", quantity: 3, price: 30 },
  ]);
});
it("shows an empty basket with a return to the resolved catalogue", () => {
  renderPage(<CartPage />, path, path);
  press(en.continue_shopping);
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/home",
  );
});
it("changes line quantities, removes a line and routes checkout to the same shop", async () => {
  await useCartStore
    .getState()
    .addItem({ ...line, brand: "Hill", unit: "box", max_quantity: 3 }, 2);
  await useCartStore.getState().addItem({
    ...line,
    product_id: "rice",
    product_name: "Rice",
    variant_id: "r",
  });
  const view = renderPage(<CartPage />, path, path);
  const actions = view.container.querySelectorAll("button");
  const stepper = screen.getByText("Tea").closest("div")!;
  const [minus, plus] = stepper.querySelectorAll("button");
  fireEvent.click(plus);
  expect(useCartStore.getState().items[0].quantity).toBe(3);
  fireEvent.click(minus);
  expect(useCartStore.getState().items[0].quantity).toBe(2);
  const cartActions = Array.from(actions).filter((b) => b.textContent === "");
  fireEvent.click(cartActions[2]);
  expect(useCartStore.getState().items.map((i) => i.variant_id)).toEqual(["r"]);
  press(en.proceed_to_checkout);
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/checkout",
  );
});

it("routes a repeat order to the same shop cart only after reviewing the available items", async () => {
  vi.spyOn(apiService, "getProductById").mockResolvedValue({
    success: true,
    data: product,
  });
  renderPage(
    <BasketReview entries={[line]} label="Reorder" openCart />,
    "/shop/market/order/1",
    "/shop/:slug/order/:id",
  );
  press("Reorder");
  await screen.findByRole("checkbox");
  press(en.add_to_cart);
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/cart",
  );
  expect(useCartStore.getState().items[0].price).toBe(30);
});
it("does not offer saved baskets before a shop has been resolved", () => {
  storageService.removeStorefront();
  const view = renderPage(<SavedBasket />, "/cart", "/cart");
  expect(view.container.querySelector("button")).toBeNull();
});

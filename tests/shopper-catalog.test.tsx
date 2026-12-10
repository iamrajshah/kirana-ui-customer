// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import ProductCard, {
  type CatalogProduct,
} from "../src/components/ProductCard";
import ProductDetailPage from "../src/features/catalog/ProductDetailPage";
import { apiService } from "../src/services/api";
import { storageService } from "../src/services/storage";
import { useCartStore } from "../src/store/cart.store";
import { toast } from "../src/services/toast";
import { resetShop, renderPage, shop } from "./shopper-view";
import en from "../src/services/locales/en.json";
import { ToastContainer } from "../src/components/ToastContainer";

vi.mock("@ionic/react", () => import("./ionic-controls"));
vi.mock("../src/components/AppHeader", () => ({ default: () => null }));
beforeEach(resetShop);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const variant = {
  id: "tea-1",
  selling_price: 35,
  mrp_price: 40,
  size: "250g",
  brand: "Hill",
  image_url: "/tea.jpg",
  inventory: { in_stock: true, quantity: 2 },
  gst_percent: 5,
  packaging: "tin",
  sku: "T250",
};
const tea: CatalogProduct = {
  id: "t",
  name: "Black_Tea",
  image_url: "/tea.png",
  product_variants: [variant],
};
function renderDetails() {
  return renderPage(
    <ProductDetailPage />,
    "/shop/market/product/t",
    "/shop/:slug/product/:id",
  );
}

it("updates a real basket line, honors disclosed quantities and opens product details", async () => {
  storageService.setStorefront({
    ...shop,
    preferences: { showStockQuantity: true },
  });
  const click = vi.fn();
  render(
    <>
      <ProductCard product={tea} onProductClick={click} />
      <ToastContainer />
    </>,
  );
  fireEvent.click(screen.getByRole("button", { name: /view details/i }));
  expect(click).toHaveBeenCalledWith("t");
  fireEvent.click(screen.getByRole("button", { name: /add to cart/i }));
  expect(await screen.findByRole("status")).toHaveProperty(
    "textContent",
    en.added_to_cart,
  );
  const increment = await screen.findByRole("button", { name: /increase/i });
  fireEvent.click(increment);
  expect((increment as HTMLButtonElement).disabled).toBe(true);
  expect(useCartStore.getState().getTotal()).toBe(70);
  const decrement = screen.getByRole("button", { name: /decrease/i });
  fireEvent.click(decrement);
  fireEvent.click(decrement);
  expect(useCartStore.getState().items).toEqual([]);
});
it("uses shop availability rules and restores image fallbacks when the product changes", () => {
  const { rerender } = render(
    <ProductCard product={{ id: "none", name: "None" }} />,
  );
  expect(screen.queryByRole("img")).toBeNull();
  const sold = {
    id: "t",
    name: "Tea",
    variants: [
      {
        ...variant,
        image_url: undefined,
        inventory: { in_stock: false, quantity: 0 },
      },
    ],
  };
  rerender(<ProductCard product={sold} />);
  expect(
    (screen.getByRole("button", { name: /add to cart/i }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  expect(screen.getByRole("img").getAttribute("src")).toContain("grocery.svg");
  rerender(<ProductCard product={tea} />);
  const image = screen.getByRole("img");
  expect(image.getAttribute("src")).toBe("/tea.png");
  fireEvent.error(image);
  fireEvent.error(image);
  expect(image.getAttribute("src")).toContain("grocery.svg");
  expect(screen.queryByText(/2 units/i)).toBeNull();
});

it("shows variant detail, uses disclosed stock, adds at current price and navigates to recommendations", async () => {
  storageService.setStorefront({
    ...shop,
    preferences: { showStockQuantity: true },
  });
  vi.spyOn(apiService, "getProductById").mockResolvedValue({
    success: true,
    data: tea,
  });
  vi.spyOn(apiService, "getProductRecommendations").mockResolvedValue({
    success: true,
    data: [{ ...tea, id: "r", name: "Rice" }],
  });
  renderDetails();
  expect(await screen.findByText("Black Tea")).toBeTruthy();
  expect(screen.getByText(/T250/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: en.add_to_cart }));
  expect(useCartStore.getState().items).toMatchObject([
    { price: 35, max_quantity: 2 },
  ]);
  fireEvent.click(screen.getByRole("button", { name: /view details.*rice/i }));
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/product/r",
  );
});
it.each([
  [{ id: "p", name: "Empty" }, false],
  [
    {
      id: "p",
      name: "Sold",
      product_variants: [{ id: "v", selling_price: 5, in_stock: false }],
    },
    true,
  ],
  [
    {
      id: "p",
      name: "Available",
      product_variants: [{ id: "v", selling_price: 5, in_stock: true }],
    },
    false,
  ],
])(
  "renders partial catalogue records when recommendations fail",
  async (product, disabled) => {
    vi.spyOn(apiService, "getProductById").mockResolvedValue({
      success: true,
      data: product,
    });
    vi.spyOn(apiService, "getProductRecommendations").mockRejectedValue(
      new Error("offline"),
    );
    renderDetails();
    expect(
      await screen.findByRole("heading", { name: product.name }),
    ).toBeTruthy();
    const button = screen.queryByRole("button", {
      name: disabled ? en.out_of_stock : en.add_to_cart,
    }) as HTMLButtonElement | null;
    if ("product_variants" in product) expect(button?.disabled).toBe(disabled);
    else expect(button).toBeNull();
  },
);
it("reports a product request failure and leaves the cart alone", async () => {
  vi.spyOn(apiService, "getProductById").mockRejectedValue(
    new Error("offline"),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
  const notify = vi.spyOn(toast, "error");
  renderDetails();
  expect(await screen.findByText(en.error_occurred)).toBeTruthy();
  expect(notify).toHaveBeenCalledWith(en.load_product_failed);
  expect(useCartStore.getState().items).toEqual([]);
});

it("announces errors immediately and clears only the latest toast on its own deadline", async () => {
  vi.useFakeTimers();
  render(<ToastContainer />);
  act(() => toast.info("Opening"));
  expect(screen.getByRole("status").textContent).toBe("Opening");
  act(() => toast.warning("Low stock"));
  expect(screen.getByRole("status").textContent).toBe("Low stock");
  act(() => toast.error("Unavailable"));
  expect(screen.getByRole("alert").getAttribute("aria-live")).toBe("assertive");
  act(() => toast.show({ message: "Saved", duration: 15, position: "top" }));
  expect(screen.getByRole("status").className).toContain("top");
  act(() => vi.advanceTimersByTime(14));
  expect(screen.getByRole("status")).toBeTruthy();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.queryByRole("status")).toBeNull();
});

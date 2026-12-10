// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { BrowserRouter, Routes } from "react-router-dom";
import App from "../src/app/App";
import AppRoutes from "../src/app/routes";
import AppHeader from "../src/components/AppHeader";
import ProfilePage from "../src/features/profile/ProfilePage";
import { storageService } from "../src/services/storage";
import { useAuthStore } from "../src/store/auth.store";
import { useCartStore } from "../src/store/cart.store";
import { apiService } from "../src/services/api";
import { customer, renderPage, resetShop, shop } from "./shopper-view";
import en from "../src/services/locales/en.json";
vi.mock("@ionic/react", async () => ({
  ...(await import("./ionic-controls")),
  IonApp: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  IonRouterOutlet: ({ children }: { children: React.ReactNode }) => (
    <Routes>{children}</Routes>
  ),
}));
vi.mock("@ionic/react-router", () => ({
  IonReactRouter: ({ children }: { children: React.ReactNode }) => (
    <BrowserRouter>{children}</BrowserRouter>
  ),
}));
beforeEach(() => {
  resetShop();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { styles: [{ id: "bazaar" }] } }),
    }),
  );
  vi.spyOn(apiService, "getProducts").mockResolvedValue({
    success: true,
    data: { products: [] },
  });
  vi.spyOn(apiService, "getCategories").mockResolvedValue({
    success: true,
    data: [],
  });
  vi.spyOn(apiService, "getOffers").mockResolvedValue({
    success: true,
    data: [],
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const line = {
  product_id: "p",
  variant_id: "v",
  product_name: "Tea",
  price: 10,
};
const entry = (url: string) => renderPage(<AppRoutes />, url, "*");
it("shows the landing page for an unknown shop URL and restores a signed-in basket on app launch", async () => {
  history.replaceState(null, "", "/bad-entry");
  useAuthStore.getState().login("session", customer);
  storageService.setCart([{ ...line, quantity: 2 }]);
  render(<App />);
  expect(await screen.findByText(en.storefront_landing_title)).toBeTruthy();
  expect(useCartStore.getState().getItemCount()).toBe(2);
  expect(location.pathname).toBe("/");
});
it.each([true, false])(
  "clears the previous tenant basket on a new shop link (signed in %s)",
  async (authenticated) => {
    if (authenticated) useAuthStore.getState().login("session", customer);
    await useCartStore.getState().addItem(line);
    const next = {
      ...shop,
      tenantId: "b",
      slug: "other",
      name: "Other market",
    };
    vi.spyOn(apiService, "resolveStorefront").mockResolvedValue({
      success: true,
      data: next,
    });
    entry("/shop/other/cart");
    expect(
      await screen.findByText(en.cart_empty, {}, { timeout: 5000 }),
    ).toBeTruthy();
    expect(storageService.getStorefront()?.tenantId).toBe("b");
    expect(useCartStore.getState().items).toEqual([]);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  },
);
it("keeps an existing authenticated shop session and opens the orders route from a login return URL", async () => {
  useAuthStore.getState().login("session", customer);
  vi.spyOn(apiService, "resolveStorefront").mockResolvedValue({
    success: true,
    data: shop,
  });
  vi.spyOn(apiService, "getOrders").mockResolvedValue({
    success: true,
    data: { orders: [] },
  });
  entry("/shop/market/login?continue=orders");
  await screen.findByText(en.no_orders);
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/orders",
  );
  expect(useAuthStore.getState().isAuthenticated).toBe(true);
});
it("takes a guest to sign-in when opening a protected orders link", async () => {
  vi.spyOn(apiService, "resolveStorefront").mockResolvedValue({
    success: true,
    data: shop,
  });
  entry("/shop/market/orders");
  await screen.findByText(en.sign_in_to_view_orders);
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/login?continue=orders",
  );
});
it("explains an unavailable shop and ignores a lookup resolved after navigation away", async () => {
  const pending = Promise.withResolvers<{ success: true; data: typeof shop }>();
  vi.spyOn(apiService, "resolveStorefront")
    .mockRejectedValueOnce(new Error("closed"))
    .mockReturnValueOnce(pending.promise);
  const view = entry("/shop/missing");
  await screen.findByText(en.storefront_unavailable);
  view.unmount();
  const stale = entry("/shop/other");
  await screen.findByText(en.opening_shop);
  stale.unmount();
  await act(async () =>
    pending.resolve({ success: true, data: { ...shop, tenantId: "b" } }),
  );
  expect(storageService.getStorefront()?.tenantId).toBe("a");
});
it("updates header appearance, language and authentication actions with the shopper session", async () => {
  const view = renderPage(
    <AppHeader />,
    "/shop/market/home",
    "/shop/:slug/home",
  );
  expect(screen.getByText(shop.name)).toBeTruthy();
  const dark = screen.getByRole("button", {
    name: new RegExp(en.use_dark_theme, "i"),
  });
  fireEvent.click(dark);
  expect(document.body.classList.contains("dark")).toBe(true);
  fireEvent.click(
    screen.getByRole("button", { name: new RegExp(en.use_light_theme, "i") }),
  );
  expect(document.body.classList.contains("dark")).toBe(false);
  await act(async () => {
    useAuthStore.getState().login("session", customer);
    await useCartStore.getState().addItem(line);
  });
  expect(view.container.textContent).toContain("1");
  fireEvent.click(screen.getByRole("button", { name: en.logout }));
  expect(useAuthStore.getState().isAuthenticated).toBe(false);
});
it("shows shopper contact information and stores their profile language and theme choice", async () => {
  useAuthStore
    .getState()
    .login("session", { ...customer, email: "qa@example.org" });
  renderPage(<ProfilePage />, "/shop/market/profile", "/shop/:slug/profile");
  expect(screen.getByText("qa@example.org")).toBeTruthy();
  fireEvent.change(
    screen.getAllByRole("combobox", { name: en.select_language }).at(-1)!,
    { target: { value: "hi" } },
  );
  await waitFor(() => expect(storageService.getLanguage()).toBe("hi"));
  fireEvent.click(screen.getByRole("checkbox"));
  expect(document.body.classList.contains("dark")).toBe(true);
});

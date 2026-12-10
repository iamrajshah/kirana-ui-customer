// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { useAuthStore } from "../src/store/auth.store";
import { useCartStore } from "../src/store/cart.store";
import { storageService } from "../src/services/storage";

const shop = {
  tenantId: "a",
  slug: "market",
  name: "Market",
  brandColor: "#000",
  logoUrl: null,
  phone: null,
};
const tea = {
  variant_id: "tea-1",
  product_id: "tea",
  product_name: "Tea",
  price: 40,
};
const rice = {
  variant_id: "rice-1",
  product_id: "rice",
  product_name: "Rice",
  price: 20,
};
const cart = useCartStore.getState;
const auth = useAuthStore.getState;

beforeEach(() => {
  auth().logout();
  localStorage.clear();
  storageService.setStorefront(shop);
});

it("replaces stale prices, clamps to disclosed stock, and persists the other line", async () => {
  await cart().addItem(tea);
  await cart().addItem(rice, 3);
  await cart().addItem({ ...tea, price: 35, max_quantity: 2 }, 10);
  expect(cart().getTotal()).toBe(130);
  expect(cart().getItemCount()).toBe(5);
  await cart().updateQuantity("tea-1", 7);
  await cart().updateQuantity("rice-1", 1);
  await cart().updateQuantity("missing", 2);
  expect(storageService.getCart()).toEqual(cart().items);
  expect(cart().getTotal()).toBe(90);
  await cart().addItem({ ...tea, max_quantity: 0 });
  expect(cart().items).toEqual([{ ...rice, quantity: 1 }]);
  await cart().updateQuantity("rice-1", 0);
  expect(cart().getItemCount()).toBe(0);
});

it("merges reviewed items, preserves tenant scope on reload and clears stored carts", async () => {
  await cart().addItem(rice);
  cart().addReviewedItems([
    { ...rice, quantity: 2, max_quantity: 2 },
    { ...tea, quantity: 3 },
    { ...tea, variant_id: "sold", quantity: 0 },
  ]);
  const saved = cart().items;
  expect(saved).toEqual([
    { ...rice, max_quantity: 2, quantity: 2 },
    { ...tea, quantity: 3 },
  ]);
  useCartStore.setState({ items: [] });
  await cart().loadCart();
  expect(cart().items).toEqual(saved);
  storageService.setStorefront({ ...shop, tenantId: "another" });
  await cart().loadCart();
  expect(cart().items).toEqual([]);
  await cart().addItem(tea);
  await cart().clearCart();
  expect(storageService.getCart()).toBeNull();
});

it("persists login and profile changes and clears shopper and basket on logout", async () => {
  const customer = { id: "c", name: "Shopper", phone: "0000000000" };
  auth().login("session", customer);
  expect(auth().tenant).toBeNull();
  auth().login("renewed", customer, { id: "a", name: "Market" });
  expect(storageService.getTenantData()).toEqual(auth().tenant);
  auth().updateCustomer({ ...customer, name: "Updated shopper" });
  expect(storageService.getUserData()).toEqual(auth().customer);
  await cart().addItem(tea);
  auth().logout();
  expect(auth()).toMatchObject({
    isAuthenticated: false,
    token: null,
    customer: null,
    tenant: null,
  });
  expect([
    storageService.getCart(),
    storageService.getAuthToken(),
    storageService.getUserData(),
    storageService.getTenantData(),
  ]).toEqual([null, null, null, null]);
  expect(storageService.getStorefront()).toEqual(shop);
});

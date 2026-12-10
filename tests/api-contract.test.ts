// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import axios, {
  AxiosHeaders,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from "axios";
import { toast } from "../src/services/toast";
import en from "../src/services/locales/en.json";
import { storageService } from "../src/services/storage";
import { useAuthStore } from "../src/store/auth.store";

const received: InternalAxiosRequestConfig[] = [];
const responseData = { success: true, data: { id: "qa" } };
let failure: Error | undefined;
const adapter: AxiosAdapter = async (config) => {
  received.push(config);
  if (failure) throw failure;
  return {
    config,
    status: 200,
    statusText: "OK",
    data: responseData,
    headers: new AxiosHeaders(),
  };
};
const originalAdapter = axios.defaults.adapter;
axios.defaults.adapter = adapter;
const { apiService } = await import("../src/services/api");
axios.defaults.adapter = originalAdapter;
const shop = {
  tenantId: "a",
  slug: "market",
  name: "Market",
  brandColor: "#000",
  logoUrl: null,
  phone: null,
};
const customer = { id: "c", phone: "0000000000", name: "Shopper" };
beforeEach(() => {
  failure = undefined;
  received.length = 0;
  localStorage.clear();
  useAuthStore.getState().logout();
});
afterEach(() => vi.restoreAllMocks());

it("resolves a public slug without a tenant session and scopes authenticated requests to its shop", async () => {
  const getPublic = vi
    .spyOn(axios, "get")
    .mockResolvedValue({ data: { success: true, data: shop } });
  expect(await apiService.resolveStorefront("market")).toEqual({
    success: true,
    data: shop,
  });
  expect(getPublic.mock.calls[0][0]).toMatch(/\/storefront\/market$/);
  await apiService.getOffers();
  expect(received[0].headers.get("Authorization")).toBeUndefined();
  expect(received[0].headers.get("X-Tenant-ID")).toBeUndefined();
  storageService.setStorefront(shop);
  useAuthStore.getState().login("shopper-token", customer);
  await apiService.getProfile();
  expect(received[1].headers.get("Authorization")).toBe("Bearer shopper-token");
  expect(received[1].headers.get("X-Tenant-ID")).toBe("a");
});

it("uses the published shopper API methods, payloads and response envelopes", async () => {
  const reg = {
    name: "Shopper",
    phone: "0000000000",
    password: crypto.randomUUID(),
  };
  const verify = { name: "Shopper", phone: reg.phone, otp: "000000" };
  const variant = { variant_id: "v1", quantity: 2 };
  const filters = { search: "tea", category_id: "2", take: 5, skip: 10 };
  const cases: Array<
    [() => Promise<unknown>, string, string, unknown?, unknown?]
  > = [
    [
      () => apiService.login(reg.phone, reg.password),
      "post",
      "/customer-auth/login",
      { phone: reg.phone, password: reg.password },
    ],
    [() => apiService.register(reg), "post", "/customer-auth/register", reg],
    [
      () => apiService.requestOtp(reg.phone),
      "post",
      "/customer-auth/otp/request",
      { phone: reg.phone },
    ],
    [
      () => apiService.verifyOtp(verify),
      "post",
      "/customer-auth/otp/verify",
      verify,
    ],
    [() => apiService.getCategories(), "get", "/catalog/categories"],
    [
      () => apiService.getProducts(filters),
      "get",
      "/catalog/products",
      undefined,
      filters,
    ],
    [() => apiService.getProductById("a"), "get", "/catalog/products/a"],
    [
      () => apiService.getProductRecommendations("a"),
      "get",
      "/catalog/products/a/recommendations",
    ],
    [
      () => apiService.searchProducts("rice"),
      "get",
      "/catalog/search",
      undefined,
      { q: "rice" },
    ],
    [() => apiService.getCart(), "get", "/cart"],
    [() => apiService.addToCart("v1", 2), "post", "/cart/add", variant],
    [
      () => apiService.updateCartItem("v1", 2),
      "put",
      "/cart/update-variant",
      variant,
    ],
    [
      () => apiService.removeFromCart("v1"),
      "delete",
      "/cart/remove-variant/v1",
    ],
    [() => apiService.clearCart(), "delete", "/cart/clear"],
    [() => apiService.getOrders(), "get", "/orders"],
    [() => apiService.getOrderById("o1"), "get", "/orders/o1"],
    [() => apiService.getOrderStatus("o1"), "get", "/orders/o1/status"],
    [() => apiService.cancelOrder("o1"), "post", "/orders/o1/cancel"],
    [
      () => apiService.initiatePayment("o1", "UPI"),
      "post",
      "/payments/initiate",
      { order_id: "o1", method: "UPI" },
    ],
    [
      () => apiService.confirmPayment("o1"),
      "post",
      "/payments/confirm",
      { order_id: "o1" },
    ],
  ];
  for (const [call, method, url, body, params] of cases) {
    expect(await call()).toEqual(responseData);
    const req = received.at(-1)!;
    expect({ method: req.method, url: req.url, params: req.params }).toEqual({
      method,
      url,
      params,
    });
    expect(req.data && JSON.parse(req.data)).toEqual(body);
  }
});

it("requires both identities for checkout and sends an intent key with the order", async () => {
  const order = {
    fulfillment_type: "PICKUP" as const,
    items: [{ variant_id: "v1", quantity: 2 }],
  };
  await expect(apiService.checkout(order)).rejects.toThrow("Verified shopper");
  storageService.setStorefront(shop);
  await expect(apiService.checkout(order)).rejects.toThrow("Verified shopper");
  expect(received).toHaveLength(0);
  useAuthStore.getState().login("session", customer);
  expect(await apiService.checkout(order)).toEqual(responseData);
  expect(received[0].url).toBe("/orders/checkout");
  expect(JSON.parse(received[0].data)).toMatchObject({
    ...order,
    idempotency_key: expect.any(String),
  });
});

it("announces server, network and fallback errors, ending only an unauthorized shopper session", async () => {
  const notify = vi.spyOn(toast, "error");
  useAuthStore.getState().login("session", customer);
  failure = Object.assign(new Error("Request failed"), {
    response: { status: 403, data: { message: "Access denied" } },
  });
  await expect(apiService.getProfile()).rejects.toBe(failure);
  expect(notify).toHaveBeenLastCalledWith("Access denied");
  expect(useAuthStore.getState().isAuthenticated).toBe(true);
  failure = Object.assign(new Error("Session expired"), {
    response: { status: 401, data: {} },
  });
  await expect(apiService.getProfile()).rejects.toBe(failure);
  expect(notify).toHaveBeenLastCalledWith("Session expired");
  expect(useAuthStore.getState().isAuthenticated).toBe(false);
  await expect(apiService.getProfile()).rejects.toBe(failure);
  failure = new Error();
  await expect(apiService.getProfile()).rejects.toBe(failure);
  expect(notify).toHaveBeenLastCalledWith(en.generic_error);
});

// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { toast } from "../src/services/toast";
import { apiService } from "../src/services/api";
import { useAuthStore } from "../src/store/auth.store";
import { useCartStore } from "../src/store/cart.store";
import CheckoutPage from "../src/features/checkout/CheckoutPage";
import en from "../src/services/locales/en.json";
import { customer, renderPage, resetShop } from "./shopper-view";
vi.mock("@ionic/react", () => import("./ionic-controls"));
beforeEach(resetShop);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const tea = {
  variant_id: "v",
  product_id: "p",
  product_name: "Tea",
  price: 25,
};
const open = () =>
  renderPage(<CheckoutPage />, "/shop/market/checkout", "/shop/:slug/checkout");
const click = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const place = () => click(new RegExp(en.send_order_request));
const serverError = (errors: unknown) => ({ response: { data: { errors } } });
it("sends an empty basket back to its shop's cart", async () => {
  open();
  await waitFor(() =>
    expect(screen.getByLabelText("location").textContent).toBe(
      "/shop/market/cart",
    ),
  );
});
it("binds the OTP challenge to validated details, retains field errors and verifies a shopper before accepting pickup", async () => {
  await useCartStore.getState().addItem(tea, 2);
  const request = vi
    .spyOn(apiService, "requestOtp")
    .mockRejectedValueOnce(serverError({ phone: ["Rate limited"] }))
    .mockResolvedValue({ data: {} });
  const verify = vi
    .spyOn(apiService, "verifyOtp")
    .mockRejectedValueOnce(serverError({ otp: ["Expired code"] }))
    .mockResolvedValue({ data: { token: "session", customer } });
  const send = vi
    .spyOn(apiService, "checkout")
    .mockResolvedValue({ data: { id: "o" } });
  const notify = vi.spyOn(toast, "error");
  open();
  await place();
  expect(notify).toHaveBeenCalledWith(en.verify_phone_before_order);
  await click(en.send_verification_code);
  expect(await screen.findByText(en.checkout_name_min)).toBeTruthy();
  expect(screen.getByText(en.valid_mobile)).toBeTruthy();
  fill(en.name, "x".repeat(101));
  await click(en.send_verification_code);
  expect(request).not.toHaveBeenCalled();
  fill(en.name, customer.name);
  fill(en.phone, customer.phone);
  await click(en.send_verification_code);
  expect(await screen.findByText("Rate limited")).toBeTruthy();
  await click(en.send_verification_code);
  await screen.findByLabelText(en.verification_code);
  await click(en.verify_phone);
  expect(await screen.findByText(en.verification_code_required)).toBeTruthy();
  fill(en.verification_code, "123456");
  await click(en.verify_phone);
  expect(await screen.findByText("Expired code")).toBeTruthy();
  await click(en.verify_phone);
  expect(await screen.findByText(en.phone_verified)).toBeTruthy();
  expect(verify).toHaveBeenCalledWith({
    name: customer.name,
    phone: customer.phone,
    otp: "123456",
  });
  expect(useAuthStore.getState().tenant?.id).toBe("a");
  await place();
  await waitFor(() =>
    expect(screen.getByLabelText("location").textContent).toBe(
      "/shop/market/order/o",
    ),
  );
  expect(send).toHaveBeenCalledWith({
    items: [{ variant_id: "v", quantity: 2 }],
    fulfillment_type: "PICKUP",
    customer_note: undefined,
    address: undefined,
  });
  expect(useCartStore.getState().items).toEqual([]);
});
it("validates simultaneous delivery errors and submits the corrected saved address and note after a failed request", async () => {
  await useCartStore.getState().addItem(tea);
  useAuthStore.getState().login("session", {
    ...customer,
    addresses: [
      {
        id: "ad",
        address_line1: "Previous street",
        address_line2: "Level two",
        landmark: "Park",
        city: "Pune",
        postal_code: "411001",
      },
    ],
  });
  const send = vi
    .spyOn(apiService, "checkout")
    .mockRejectedValueOnce(
      serverError({
        customer_note: ["Check note", 4],
        junk: "invalid",
        empty: [],
      }),
    )
    .mockResolvedValue({ message: "Accepted", data: { id: "r" } });
  open();
  await click(en.home_delivery);
  expect((screen.getByLabelText(en.address) as HTMLInputElement).value).toBe(
    "Previous street",
  );
  fill(en.address, "a");
  fill(en.postal_code, "12");
  fill(en.order_note_optional, "x".repeat(501));
  await place();
  expect(await screen.findByText(en.delivery_address_required)).toBeTruthy();
  expect(screen.getByText(en.checkout_postal_code_invalid)).toBeTruthy();
  expect(send).not.toHaveBeenCalled();
  fill(en.address, " 44 Ripon St ");
  fill(en.address_line_2, " 4B ");
  fill(en.landmark, " Near park ");
  fill(en.city, " Chennai ");
  fill(en.postal_code, "600001");
  fill(en.order_note_optional, " Pack separately ");
  const save = screen.getByRole("checkbox") as HTMLInputElement;
  fireEvent.click(save);
  const saveAddress = save.checked;
  await place();
  expect(await screen.findByText("Check note")).toBeTruthy();
  expect(useCartStore.getState().getItemCount()).toBe(1);
  fill(en.order_note_optional, " At gate ");
  await place();
  await waitFor(() =>
    expect(screen.getByLabelText("location").textContent).toBe(
      "/shop/market/order/r",
    ),
  );
  expect(send).toHaveBeenLastCalledWith({
    items: [{ variant_id: "v", quantity: 1 }],
    fulfillment_type: "DELIVERY",
    customer_note: "At gate",
    address: {
      label: en.home_address,
      address_line1: "44 Ripon St",
      address_line2: "4B",
      landmark: "Near park",
      city: "Chennai",
      postal_code: "600001",
      save: saveAddress,
    },
  });
});
it("prefills a supplied fixture code, clears optional delivery fields and keeps a guest request retryable", async () => {
  await useCartStore.getState().addItem(tea);
  vi.spyOn(apiService, "requestOtp").mockResolvedValue({
    data: { debugOtp: "003456" },
  });
  const verify = vi
    .spyOn(apiService, "verifyOtp")
    .mockResolvedValue({ data: { token: "session", customer } });
  const send = vi
    .spyOn(apiService, "checkout")
    .mockRejectedValue(new Error("offline"));
  open();
  fill(en.name, customer.name);
  fill(en.phone, customer.phone);
  await click(en.send_verification_code);
  await screen.findByLabelText(en.verification_code);
  fill(en.name, " Shopper ");
  await click(en.verify_phone);
  await screen.findByText(en.phone_verified);
  expect(verify).toHaveBeenCalledWith({
    phone: customer.phone,
    otp: "003456",
    name: "Shopper",
  });
  await click(en.home_delivery);
  fill(en.address, "North Road");
  await place();
  await waitFor(() => expect(send).toHaveBeenCalled());
  expect(send.mock.calls[0][0].address).toMatchObject({
    address_line1: "North Road",
    city: undefined,
    landmark: undefined,
    address_line2: undefined,
    postal_code: undefined,
  });
  expect(useCartStore.getState().getItemCount()).toBe(1);
});

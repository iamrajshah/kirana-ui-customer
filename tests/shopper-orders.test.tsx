// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import OrdersPage from "../src/features/orders/OrdersPage";
import OrderDetailPage from "../src/features/orders/OrderDetailPage";
import { apiService } from "../src/services/api";
import { toast } from "../src/services/toast";
import { renderPage, resetShop } from "./shopper-view";
import en from "../src/services/locales/en.json";
vi.mock("@ionic/react", () => import("./ionic-controls"));
vi.mock("../src/components/AppHeader", () => ({ default: () => null }));
beforeEach(resetShop);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const order = {
  id: "o",
  created_at: "2026-12-10T09:00:00Z",
  status: "PLACED",
  invoice_id: "i",
  invoice_number: "INV-Q",
  invoice_status: "UNPAID",
  paid_amount: 10,
  total_amount: 60,
  items: [
    {
      id: "i",
      product_id: "p",
      variant_id: "v",
      product_name: "Black_Tea",
      quantity: "2",
      sku: "TEA",
      brand: "Hill",
      packaging: "tin",
      size: "250g",
      unit_price: 30,
      total_price: 60,
      product_image_url: "/tea.png",
    },
  ],
};
const orders = () =>
  renderPage(<OrdersPage />, "/shop/market/orders", "/shop/:slug/orders");
const detail = () =>
  renderPage(
    <OrderDetailPage />,
    "/shop/market/order/o",
    "/shop/:slug/order/:id",
  );
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
it("opens the selected order using its shop-scoped link after refreshing an empty list", async () => {
  const fetch = vi
    .spyOn(apiService, "getOrders")
    .mockResolvedValueOnce({ success: true, data: { orders: [] } })
    .mockResolvedValue({
      success: true,
      data: {
        orders: [
          order,
          { ...order, id: "second", invoice_number: null, status: "CANCELLED" },
        ],
      },
    });
  orders();
  await screen.findByText(en.no_orders);
  press("Pull to refresh");
  await screen.findByText(/INV-Q/);
  expect(fetch).toHaveBeenCalledTimes(2);
  press(/#second/i);
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/order/second",
  );
});
it("explains a failed order list request and allows returning to the catalogue", async () => {
  vi.spyOn(apiService, "getOrders").mockRejectedValue(new Error("offline"));
  const notify = vi.spyOn(toast, "error");
  vi.spyOn(console, "error").mockImplementation(() => {});
  orders();
  await screen.findByText(en.no_orders);
  expect(notify).toHaveBeenCalledWith(en.load_orders_failed);
  press(en.continue_shopping);
  expect(screen.getByLabelText("location").textContent).toBe(
    "/shop/market/home",
  );
});
it("renders issued amounts, rejects a failed cancellation and refreshes a successful one", async () => {
  const fetch = vi
    .spyOn(apiService, "getOrderById")
    .mockResolvedValueOnce({ success: true, data: order })
    .mockResolvedValue({
      success: true,
      data: { ...order, status: "CANCELLED", invoice_status: "CANCELLED" },
    });
  const cancel = vi
    .spyOn(apiService, "cancelOrder")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ success: true });
  vi.spyOn(console, "error").mockImplementation(() => {});
  const notify = vi.spyOn(toast, "error");
  detail();
  await screen.findByText("Black Tea");
  expect(screen.getByText("UNPAID")).toBeTruthy();
  press(en.cancel_order);
  await waitFor(() =>
    expect(notify).toHaveBeenCalledWith(en.order_cancel_failed),
  );
  press(en.cancel_order);
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: en.cancel_order })).toBeNull(),
  );
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(cancel).toHaveBeenCalledWith("o");
  expect(screen.getByText("CANCELLED")).toBeTruthy();
});
it("updates a visible order from polled status and stops polling on navigation", async () => {
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.spyOn(apiService, "getOrderById").mockResolvedValue({
    success: true,
    data: { ...order, invoice_number: null, invoice_id: null, items: [] },
  });
  const poll = vi
    .spyOn(apiService, "getOrderStatus")
    .mockResolvedValueOnce({ success: false })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({
      success: true,
      data: {
        ...order,
        status: "ACCEPTED",
        invoice_status: "PAID",
        paid_amount: 60,
      },
    });
  vi.spyOn(console, "debug").mockImplementation(() => {});
  const view = detail();
  await act(async () => {});
  expect(screen.getByText(/#o/)).toBeTruthy();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(15000);
  });
  expect(screen.getByText("PAID")).toBeTruthy();
  expect(poll).toHaveBeenCalledTimes(3);
  view.unmount();
  await vi.advanceTimersByTimeAsync(10000);
  expect(poll).toHaveBeenCalledTimes(3);
});
it("keeps the order empty and reports detail load failures", async () => {
  vi.spyOn(apiService, "getOrderById").mockRejectedValue(new Error("offline"));
  const notify = vi.spyOn(toast, "error");
  vi.spyOn(console, "error").mockImplementation(() => {});
  detail();
  await waitFor(() => expect(notify).toHaveBeenCalledWith(en.failed_to_load));
  expect(screen.queryByRole("button", { name: en.cancel_order })).toBeNull();
});

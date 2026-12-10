// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppearancePicker } from "../src/appearance/AppearancePicker";
import { debounce } from "../src/utils/debounce";
import { formatCurrency, parseCurrency } from "../src/utils/currency";
import { storefrontPath } from "../src/features/storefront/storefrontPath";
import { storageService } from "../src/services/storage";
import { startForegroundPolling } from "../src/utils/foregroundPolling";

const labels = {
  label: "Shop appearance",
  classic: "Classic",
  sand: "Sand",
  bazaar: "Bazaar",
  useShopDefault: "Shop default",
};
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
it.each([
  null,
  {},
  { data: {} },
  { data: { styles: [] } },
  { data: { styles: [{ id: "other" }] } },
])(
  "retains supported local styles when the shop publishes an empty or invalid catalogue",
  async (payload) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => payload }),
    );
    render(
      <AppearancePicker
        labels={labels}
        catalogueUrl="/styles"
        shopDefault="sand"
      />,
    );
    await act(async () => {});
    expect(document.body.dataset.visualStyle).toBe("sand");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toContain(
      "Classic",
    );
  },
);
it("keeps the personal choice when it disappears from the catalogue and restores the shop default across tabs", async () => {
  localStorage.setItem("kirana-visual-style", "classic");
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue({
        ok: true,
        json: async () => ({ data: { styles: [{ id: "sand" }] } }),
      }),
  );
  render(
    <AppearancePicker
      labels={labels}
      catalogueUrl="/styles"
      shopDefault="sand"
    />,
  );
  await waitFor(() =>
    expect(screen.queryByRole("option", { name: "Bazaar" })).toBeNull(),
  );
  expect(screen.getByRole("option", { name: "Classic" })).toBeTruthy();
  fireEvent(
    window,
    new StorageEvent("storage", { key: "unrelated", newValue: "bazaar" }),
  );
  fireEvent(
    window,
    new StorageEvent("storage", {
      key: "kirana-visual-style",
      newValue: "invalid",
    }),
  );
  expect(document.body.dataset.visualStyle).toBe("classic");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "" } });
  expect(document.body.dataset.visualStyle).toBe("sand");
  expect(localStorage.getItem("kirana-visual-style")).toBeNull();
});
it("aborts a stalled appearance request on deadline and keeps the local preference usable after HTTP errors", async () => {
  vi.useFakeTimers();
  const request = vi
    .fn()
    .mockReturnValueOnce(new Promise(() => {}))
    .mockResolvedValue({ ok: false });
  vi.stubGlobal("fetch", request);
  const v = render(<AppearancePicker labels={labels} catalogueUrl="/slow" />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3001);
  });
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
  v.rerender(<AppearancePicker labels={labels} catalogueUrl="/unavailable" />);
  await act(async () => {});
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "classic" },
  });
  expect(document.body.dataset.visualStyle).toBe("classic");
});
it("bounds search callbacks to the last input and skips polling while the tab is hidden", () => {
  vi.useFakeTimers();
  const callback = vi.fn();
  const search = debounce(callback, 50);
  search("ri");
  search("rice");
  vi.advanceTimersByTime(49);
  expect(callback).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(callback).toHaveBeenCalledExactlyOnceWith("rice");
  const poll = vi.fn();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  const stop = startForegroundPolling({ poll, intervalMs: 50 });
  vi.advanceTimersByTime(50);
  expect(poll).not.toHaveBeenCalled();
  hidden.mockReturnValue(false);
  vi.advanceTimersByTime(50);
  stop();
  vi.advanceTimersByTime(50);
  expect(poll).toHaveBeenCalledTimes(1);
});
it("formats missing values safely and parses rupee display values", () => {
  for (const absent of [null, undefined, NaN])
    expect(formatCurrency(absent)).toBe("₹0.00");
  expect(formatCurrency(-3.5)).toBe("₹-3.50");
  expect(parseCurrency("₹1,200.70")).toBeCloseTo(1200.7, 2);
  expect(parseCurrency("")).toBe(0);
  expect(parseCurrency("-₹25.50")).toBeCloseTo(-25.5, 2);
});
it("builds escaped tenant URLs and avoids storing carts without an active tenant", () => {
  expect(storefrontPath()).toBe("/");
  expect(storefrontPath("", "B A")).toBe("/shop/B%20A");
  expect(storefrontPath("home", "B A")).toBe("/shop/B%20A/home");
  storageService.setCart([1]);
  expect(storageService.getCart()).toBeNull();
  storageService.setLanguage("mr");
  expect(storageService.getLanguage()).toBe("mr");
  storageService.clearAll();
  expect(storageService.getLanguage()).toBeNull();
});

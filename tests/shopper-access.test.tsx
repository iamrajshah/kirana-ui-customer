// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import LoginPage from "../src/features/auth/LoginPage";
import RegisterPage from "../src/features/auth/RegisterPage";
import { apiService } from "../src/services/api";
import { useAuthStore } from "../src/store/auth.store";
import { storageService } from "../src/services/storage";
import { resetShop, renderPage, customer } from "./shopper-view";
import en from "../src/services/locales/en.json";

vi.mock("@ionic/react", () => import("./ionic-controls"));
beforeEach(resetShop);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function fill(placeholder: string, value: string) {
  fireEvent.change(screen.getByPlaceholderText(placeholder), {
    target: { value },
  });
}
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const login = () => press(en.login);
const register = () => press(en.register);
const success = {
  success: true,
  data: {
    token: "local-session",
    customer,
    tenant: { id: "a", name: "Market" },
  },
};
function renderLogin(query = "") {
  return renderPage(
    <LoginPage />,
    "/shop/market/login" + query,
    "/shop/:slug/login",
  );
}
function renderRegister(query = "") {
  return renderPage(
    <RegisterPage />,
    "/shop/market/register" + query,
    "/shop/:slug/register",
  );
}
function setLogin() {
  fill(en.enter_mobile, customer.phone);
  fill(en.enter_password, "fixture-secret");
}
function setRegistration() {
  fill(en.name, " Shopper ");
  fill(en.mobile_number, customer.phone);
  fill(en.password, "fixture-secret");
  fill(en.confirm_password, "fixture-secret");
}

it("keeps login in the resolved shop, handles field validation and supports password reveal", () => {
  const attempt = vi.spyOn(apiService, "login");
  renderLogin();
  login();
  expect(screen.getByRole("alert").textContent).toContain(en.valid_mobile);
  press("Dismiss");
  fill(en.enter_mobile, customer.phone);
  login();
  expect(screen.getByRole("alert").textContent).toContain(en.password_min);
  press("Toggle icon action");
  expect(
    screen.getByPlaceholderText(en.enter_password).getAttribute("type"),
  ).toBe("text");
  expect(attempt).not.toHaveBeenCalled();
});

it.each([
  ["", "/home"],
  ["?continue=orders", "/orders"],
])(
  "signs in and follows the shopper destination %s",
  async (search, destination) => {
    vi.spyOn(apiService, "login").mockResolvedValue(success);
    renderLogin(search);
    setLogin();
    login();
    await waitFor(() =>
      expect(screen.getByLabelText("location").textContent).toBe(
        "/shop/market" + destination,
      ),
    );
    expect(useAuthStore.getState().customer).toEqual(customer);
  },
);

it("offers the active shop and sign-in choices only when a shop has been resolved", () => {
  storageService.removeStorefront();
  renderLogin();
  expect(
    (screen.getByRole("button", { name: en.login }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it.each([
  [{ success: false, message: "Temporarily closed" }, "Temporarily closed"],
  [{ success: false }, en.login_failed],
])("shows the rejected login message", async (response, message) => {
  vi.spyOn(apiService, "login").mockResolvedValue(response);
  renderLogin();
  setLogin();
  login();
  expect((await screen.findByRole("alert")).textContent).toContain(message);
});
it("reports a failed sign-in request and keeps the shopper logged out", async () => {
  vi.spyOn(apiService, "login").mockRejectedValue(new Error("offline"));
  renderLogin();
  setLogin();
  login();
  expect((await screen.findByRole("alert")).textContent).toContain(
    en.invalid_credentials,
  );
  expect(useAuthStore.getState().isAuthenticated).toBe(false);
});

it("validates registration fields and leaves the account uncreated when they fail", () => {
  const attempt = vi.spyOn(apiService, "register");
  renderRegister();
  register();
  expect(screen.getByRole("alert").textContent).toContain(en.name_required);
  fill(en.name, "Shopper");
  register();
  expect(screen.getByRole("alert").textContent).toContain(en.valid_mobile);
  fill(en.mobile_number, customer.phone);
  const emailField = en.email + " (" + en.optional + ")";
  for (const address of [
    "@example.org",
    "shop@",
    "s@a@b",
    "m a@b.com",
    "a@b",
    "a@b.",
  ]) {
    fill(emailField, address);
    register();
    expect(screen.getByRole("alert").textContent).toContain(en.valid_email);
  }
  fill(emailField, "shop@example.org");
  register();
  expect(screen.getByRole("alert").textContent).toContain(en.password_min);
  fill(en.password, "fixture-secret");
  register();
  expect(screen.getByRole("alert").textContent).toContain(
    en.passwords_mismatch,
  );
  expect(attempt).not.toHaveBeenCalled();
});

it.each([
  ["", "/home"],
  ["?continue=orders", "/orders"],
])("registers in the current shop and resumes %s", async (query, path) => {
  const attempt = vi.spyOn(apiService, "register").mockResolvedValue(success);
  renderRegister(query);
  setRegistration();
  register();
  await waitFor(() =>
    expect(screen.getByLabelText("location").textContent).toBe(
      "/shop/market" + path,
    ),
  );
  expect(attempt).toHaveBeenCalledWith({
    name: "Shopper",
    phone: customer.phone,
    password: "fixture-secret",
    email: undefined,
  });
});
it("keeps the form available after server validation and transport errors", async () => {
  vi.spyOn(apiService, "register")
    .mockResolvedValueOnce({ success: false, message: "Number already used" })
    .mockRejectedValueOnce(new Error("network"));
  renderRegister();
  setRegistration();
  register();
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Number already used",
  );
  press("Dismiss");
  register();
  expect((await screen.findByRole("alert")).textContent).toContain(
    en.registration_failed,
  );
});

it.each(["", "?continue=orders"])(
  "carries the orders return choice through both account entry links %s",
  (suffix) => {
    const view = renderLogin(suffix);
    press(en.create_account);
    expect(screen.getByLabelText("location").textContent).toBe(
      "/shop/market/register" + suffix,
    );
    view.unmount();
    renderRegister(suffix);
    press(en.already_have_account);
    expect(screen.getByLabelText("location").textContent).toBe(
      "/shop/market/login" + suffix,
    );
  },
);

it("returns to the registration form with a translated error when the server supplies no message", async () => {
  vi.spyOn(apiService, "register").mockResolvedValue({ success: false });
  renderRegister();
  setRegistration();
  register();
  expect((await screen.findByRole("alert")).textContent).toContain(
    en.registration_failed,
  );
});

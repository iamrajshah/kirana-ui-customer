import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { ReactElement } from "react";
import { ThemeProvider } from "../src/contexts/ThemeContext";
import { storageService } from "../src/services/storage";
import { useAuthStore } from "../src/store/auth.store";
import i18n from "../src/services/i18n";

export const shop = {
  tenantId: "a",
  slug: "market",
  name: "Market",
  brandColor: "#000",
  logoUrl: null,
  phone: null,
};
export const customer = { id: "c", name: "Shopper", phone: "0000000000" };
export function resetShop() {
  useAuthStore.getState().logout();
  localStorage.clear();
  storageService.setStorefront(shop);
  void i18n.changeLanguage("en");
}
function Location() {
  return (
    <output aria-label="location">
      {useLocation().pathname}
      {useLocation().search}
    </output>
  );
}
export function renderPage(view: ReactElement, url: string, path: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ThemeProvider>
        <Location />
        <Routes>
          <Route path={path} element={view} />
          <Route path="*" element={<div />} />
        </Routes>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

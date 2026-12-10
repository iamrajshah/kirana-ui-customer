import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("AppRoutes top-level route contract", () => {
  it("keeps every shop journey under its tenant slug and gives root a neutral landing", () => {
    const source = readFileSync(new URL("./routes.tsx", import.meta.url), "utf8");
    const outletStart = source.indexOf("<IonRouterOutlet>");
    const outletEnd = source.indexOf("</IonRouterOutlet>");
    const storefront = source.indexOf('path="/shop/:slug/*"');
    const landing = source.indexOf('path="/" element={<StorefrontLandingPage />}');

    expect(outletStart).toBeGreaterThan(-1);
    expect(outletEnd).toBeGreaterThan(outletStart);
    expect(storefront).toBeGreaterThan(outletStart);
    expect(landing).toBeGreaterThan(storefront);
    expect(landing).toBeLessThan(outletEnd);
    expect(source).not.toContain('VITE_TENANT_ID');
  });
});

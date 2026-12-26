import assert from "node:assert/strict";
import test from "node:test";
import { maintenanceHtml } from "./maintenance-page.ts";

test("la page de maintenance renvoie vers le site web dans les trois langues", () => {
  for (const locale of ["fr", "en", "ar"] as const) {
    const html = maintenanceHtml(locale);
    assert.ok(html.includes(`<html lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}">`));
    assert.ok(html.includes('class="cta" href="https://www.universpk.com"'));
    assert.ok(!html.includes("<script"));
  }
});

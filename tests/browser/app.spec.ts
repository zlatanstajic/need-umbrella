import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { MetResponse } from "../../src/types";

function weather(temperature: number, rain: number): MetResponse {
  return {
    properties: {
      timeseries: Array.from({ length: 48 }, function (_, offset) {
        return {
          time: new Date(Date.UTC(2026, 0, 15, 10 + offset)).toISOString(),
          data: {
            instant: { details: { air_temperature: temperature, relative_humidity: 70,
              wind_speed: 2, wind_from_direction: 180, air_pressure_at_sea_level: 1010,
              cloud_area_fraction: 30 } },
            next_1_hours: { summary: { symbol_code: "clearsky_day" },
              details: { precipitation_amount: offset < 2 ? rain : 0 } }
          }
        };
      })
    }
  };
}

async function accessible(page: Page): Promise<void> {
  var results = await new AxeBuilder({ page: page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
}

["sr", "en"].forEach(function (lang) {
  test("built app, persistence, dialogs and accessibility in " + lang, async function ({ page }) {
    var errors: string[] = [];
    page.on("pageerror", function (error) { errors.push(error.message); });
    page.on("console", function (message) {
      if (message.type() === "error") { errors.push(message.text()); }
    });
    await page.clock.setFixedTime(new Date("2026-01-15T10:30:00Z"));
    await page.route("**/*", async function (route) {
      var url = new URL(route.request().url());
      if (url.origin === "http://127.0.0.1:4173") { await route.continue(); return; }
      if (url.origin === "https://api.met.no" &&
          url.pathname === "/weatherapi/locationforecast/2.0/compact") {
        await route.fulfill({ json: weather(url.searchParams.get("lat") === "45.2671" ? 18 : 12, 0.2) });
        return;
      }
      errors.push("Unexpected network request: " + url.origin + url.pathname);
      await route.abort();
    });
    await page.goto("/");
    await expect(page.locator("#cur-temp")).toHaveText("12°C");
    await expect(page.locator("html")).toHaveAttribute("lang", "sr");
    await page.locator("#settings-open").click();
    await expect(page.locator("#settings-close")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator("#data-import-btn")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#settings-close")).toBeFocused();
    await page.locator("#lang-" + lang).click();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await accessible(page);
    await page.locator("label.toggle").filter({ has: page.locator("#compare-toggle") }).click();
    await expect(page.locator("#compare-toggle")).toBeChecked();
    await page.locator("label.toggle").filter({ has: page.locator("#forecast-toggle") }).click();
    await expect(page.locator("#forecast-toggle")).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(page.locator("#settings-open")).toBeFocused();
    await expect(page.locator("#b-cur-temp")).toHaveText("18°C");
    await expect(page.locator("#forecast-section")).toBeVisible();
    await expect(page.locator("#forecast-list")).toContainText(lang === "sr" ? "Danas" : "Today");
    await expect(page.locator("#forecast-list-b")).toContainText(lang === "sr" ? "Danas" : "Today");
    await accessible(page);
    var firstCard = (await page.locator("#slot-card-a").boundingBox())!;
    var secondCard = (await page.locator("#slot-card-b").boundingBox())!;
    if (page.viewportSize()!.width <= 560) {
      expect(secondCard.y).toBeGreaterThanOrEqual(firstCard.y + firstCard.height);
    } else {
      expect(secondCard.x).toBeGreaterThanOrEqual(firstCard.x + firstCard.width);
    }
    for (var chart of ["#chart", "#b-chart"]) {
      await page.locator(chart).evaluate(function (element) { element.scrollLeft = 0; });
      await page.locator(chart).focus();
      await page.keyboard.press("ArrowRight");
      await expect.poll(async function () {
        return page.locator(chart).evaluate(function (element) { return element.scrollLeft; });
      }).toBeGreaterThan(0);
    }
    expect(await page.evaluate(function () {
      return document.documentElement.scrollWidth <= window.innerWidth;
    })).toBe(true);

    // Seed named saved coordinates once; reload must preserve both those names
    // and the language/comparison/forecast preferences selected through the UI.
    await page.evaluate(function () {
      var data = JSON.parse(localStorage.getItem("nu:data") || "{}");
      data.saved = [{ lat: 44.8176, lon: 20.4633, name: "Home" }];
      localStorage.setItem("nu:data", JSON.stringify(data));
    });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("#b-cur-temp")).toHaveText("18°C");
    await expect(page.locator("#forecast-section")).toBeVisible();
    for (var list of ["#saved-list", "#b-saved-list"]) {
      var edit = page.locator(list + " .saved-chip-edit");
      await edit.click();
      await expect(page.locator("#rename-input")).toBeFocused();
      var save = page.locator("#rename-form button[type=submit]");
      await save.focus();
      await page.keyboard.press("Tab");
      await expect(page.locator("#rename-close")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(save).toBeFocused();
      await accessible(page);
      await page.locator("#rename-input").fill("Office");
      await save.click();
      await expect(edit).toBeFocused();
      await expect(page.locator(list)).toContainText("Office");
      await edit.click();
      await page.keyboard.press("Escape");
      await expect(edit).toBeFocused();
    }
    await page.reload();
    await expect(page.locator("#saved-list")).toContainText("Office");
    await expect(page.locator("#b-saved-list")).toContainText("Office");
    await expect(page.locator("#cur-temp")).toHaveText("12°C");
    expect(errors).toEqual([]);
  });
});

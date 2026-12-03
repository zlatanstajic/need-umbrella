import markup from "../index.html?raw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MetResponse, StoreData } from "../src/types";
import { REQUEST_TIMEOUT_MS } from "../src/weather-request";

function node<T extends HTMLElement = HTMLElement>(id: string): T {
  var element = document.getElementById(id);
  if (!element) { throw new Error("Missing page element: " + id); }
  return element as T;
}

function weather(temperature: number, rain: number): Response {
  var hour = new Date();
  hour.setMinutes(0, 0, 0);
  var payload: MetResponse = {
    properties: {
      timeseries: [0, 1, 2].map(function (offset) {
        return {
          time: new Date(hour.getTime() + offset * 3600000).toISOString(),
          data: {
            instant: { details: { air_temperature: temperature } },
            next_1_hours: {
              summary: { symbol_code: "clearsky_day" },
              details: { precipitation_amount: offset === 0 ? rain : 0 }
            }
          }
        };
      })
    }
  };
  return new Response(JSON.stringify(payload));
}

function fetchWeather(input: RequestInfo | URL, _options?: RequestInit): Promise<Response> {
  var url = new URL(String(input));
  if (url.origin !== "https://api.met.no" ||
      url.pathname !== "/weatherapi/locationforecast/2.0/compact") {
    return Promise.reject(new Error("Unexpected request: " + url.origin + url.pathname));
  }
  return Promise.resolve(url.searchParams.get("lat") === "45.2671"
    ? weather(18, 2) : weather(12, 0.2));
}

var fetchMock = vi.fn(fetchWeather);

async function start(data: StoreData = {}): Promise<void> {
  localStorage.setItem("nu:data", JSON.stringify(data));
  await import("../src/app");
  document.dispatchEvent(new Event("DOMContentLoaded"));
}

function persisted(): StoreData {
  return JSON.parse(localStorage.getItem("nu:data") || "{}");
}

function toggle(id: string, checked: boolean): void {
  var input = node<HTMLInputElement>(id);
  input.checked = checked;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(function () {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 15, 10, 30));
  localStorage.clear();
  // A fresh iframe isolates document-level listeners and provides the browsing
  // context required for real focus changes. Markup is the actual shipped page.
  var frame = document.createElement("iframe");
  document.body.replaceChildren(frame);
  var page = frame.contentDocument!;
  var parsed = new DOMParser().parseFromString(markup, "text/html");
  page.replaceChild(page.adoptNode(parsed.documentElement), page.documentElement);
  vi.stubGlobal("document", page);
  fetchMock.mockReset();
  fetchMock.mockImplementation(fetchWeather);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(function () {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  localStorage.clear();
});

describe("application flows with the real page markup", function () {
  it("renders each location's forecast calendar even with clocks off and after a replacement fails", async function () {
    vi.setSystemTime(new Date("2026-01-01T00:30:00Z"));
    fetchMock.mockImplementation(function () {
      var times = ["2026-01-01T00:00:00Z", "2026-01-01T08:00:00Z", "2026-01-01T12:00:00Z"];
      return Promise.resolve(new Response(JSON.stringify({ properties: {
        timeseries: times.map(function (time, index) {
          return { time: time, data: { instant: { details: { air_temperature: 10 + index } },
            next_1_hours: { details: { precipitation_amount: index + 1 }, summary: { symbol_code: "rain" } } } };
        })
      } })));
    });
    await start({
      lang: "en", forecast: true, showLocationTime: false,
      loc: { type: "manual", lat: -36.8485, lon: 174.7633 },
      compare: { on: true, loc: { type: "manual", lat: 34.0522, lon: -118.2437 } },
      saved: [{ lat: -36.8485, lon: 174.7633, name: "Auckland" },
        { lat: 34.0522, lon: -118.2437, name: "Los Angeles" }]
    });
    await vi.waitFor(function () { expect(node("b-cur-temp").textContent).toBe("10°C"); });
    expect(node("chart").querySelector(".bar-hour")!.textContent).toBe("13:00");
    expect(node("b-chart").querySelector(".bar-hour")!.textContent).toBe("16:00");
    expect(Array.from(node("forecast-list").querySelectorAll(".forecast-dow"), function (item) { return item.textContent; }))
      .toEqual(["Today", "Fri"]);
    expect(Array.from(node("forecast-list-b").querySelectorAll(".forecast-dow"), function (item) { return item.textContent; }))
      .toEqual(["Today", "Thu"]);
    expect(node("forecast-list").querySelector(".forecast-precip")!.textContent).toBe("3.0 mm");
    expect(node("forecast-list-b").querySelector(".forecast-precip")!.textContent).toBe("1.0 mm");
    expect(node("location-time").classList.contains("hidden")).toBe(true);
    node("lang-sr").click();
    await vi.waitFor(function () { expect(node("forecast-list-b").textContent).toContain("Danas"); });
    expect(node("forecast-list").textContent).toContain("Pet");
    expect(node("forecast-list-b").textContent).toContain("Čet");
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    var city = node<HTMLSelectElement>("b-city-select");
    city.value = "0";
    city.dispatchEvent(new Event("change", { bubbles: true }));
    await vi.waitFor(function () { expect(node("b-location-badge").textContent).toContain("offline"); });
    toggle("rain-threshold-toggle", true);
    expect(node("b-chart").querySelector(".bar-hour")!.textContent).toBe("16:00");
    expect(node("forecast-list-b").querySelector(".forecast-precip")!.textContent).toBe("1.0 mm");
  });

  it.each(["sr", "en"] as const)("shows weather and search timeouts and allows retry in %s", async function (lang) {
    fetchMock.mockImplementation(function () { return new Promise(function () {}); });
    await start({ lang: lang, compare: { on: true, loc: { type: "city", cityIndex: 1 } } });
    node<HTMLInputElement>("search-input").value = "Belgrade";
    node("search-btn").click();
    expect(node<HTMLButtonElement>("search-btn").disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    var timeoutText = lang === "sr" ? "Zahtev je predugo trajao" : "Request timed out";
    expect(node("error").textContent).toContain(timeoutText);
    expect(node("b-location-badge").textContent).toContain(timeoutText);
    expect(node("search-error").textContent).toContain(lang === "sr" ? "Pretraga je predugo trajala" : "Search timed out");
    expect(node<HTMLButtonElement>("search-btn").disabled).toBe(false);
    fetchMock.mockResolvedValueOnce(new Response("[]"));
    node("search-btn").click();
    await vi.advanceTimersByTimeAsync(0);
    expect(node("search-error").textContent).toBe(lang === "sr" ? "Nema rezultata." : "No results found.");
  });

  it.each(["", "b-"])("aborts superseded searches and ignores late results for selector %s", async function (prefix) {
    await start({ lang: "en", compare: { on: true, loc: { type: "city", cityIndex: 1 } } });
    await vi.waitFor(function () { expect(node("cur-temp").textContent).toBe("12°C"); });
    var releaseOld!: (response: Response) => void;
    fetchMock.mockImplementationOnce(function () {
      return new Promise<Response>(function (resolve) { releaseOld = resolve; });
    });
    var input = node<HTMLInputElement>(prefix + "search-input");
    input.value = "old";
    node(prefix + "search-btn").click();
    var oldSignal = fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1]!.signal!;
    input.value = "new";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(oldSignal.aborted).toBe(true);
    fetchMock.mockResolvedValueOnce(new Response('[{"lat":"1","lon":"2","display_name":"Newest"}]'));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await vi.advanceTimersByTimeAsync(0);
    releaseOld(new Response('[{"lat":"3","lon":"4","display_name":"Obsolete"}]'));
    await vi.advanceTimersByTimeAsync(0);
    expect(node(prefix + "search-results").textContent).toBe("Newest");
    expect(node(prefix + "search-error").classList.contains("hidden")).toBe(true);
    expect(node<HTMLButtonElement>(prefix + "search-btn").disabled).toBe(false);
  });

  it("cancels secondary weather when comparison closes without cancelling primary weather", async function () {
    fetchMock.mockImplementation(function () { return new Promise(function () {}); });
    await start({ lang: "en", compare: { on: true, loc: { type: "city", cityIndex: 1 } } });
    var primarySignal = fetchMock.mock.calls[0][1]!.signal!;
    var secondarySignal = fetchMock.mock.calls[1][1]!.signal!;
    toggle("compare-toggle", false);
    expect(secondarySignal.aborted).toBe(true);
    expect(primarySignal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(node("b-location-badge").textContent).not.toContain("cancel");
  });

  it("cancels searches in both selectors on language changes", async function () {
    await start({ lang: "sr", compare: { on: true, loc: { type: "city", cityIndex: 1 } } });
    await vi.waitFor(function () { expect(node("b-cur-temp").textContent).toBe("18°C"); });
    var signals: AbortSignal[] = [];
    ["", "b-"].forEach(function (prefix) {
      fetchMock.mockImplementationOnce(function () { return new Promise(function () {}); });
      node<HTMLInputElement>(prefix + "search-input").value = "Old query";
      node(prefix + "search-btn").click();
      signals.push(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1]!.signal!);
    });
    node("lang-en").click();
    await vi.advanceTimersByTimeAsync(0);
    signals.forEach(function (signal) { expect(signal.aborted).toBe(true); });
    ["", "b-"].forEach(function (prefix) {
      expect(node<HTMLButtonElement>(prefix + "search-btn").disabled).toBe(false);
      expect(node(prefix + "search-results").textContent).toBe("");
      expect(node(prefix + "search-error").classList.contains("hidden")).toBe(true);
    });
  });

  it("keeps both established cards when a language background refresh times out", async function () {
    await start({ lang: "sr", compare: { on: true, loc: { type: "city", cityIndex: 1 } } });
    await vi.waitFor(function () { expect(node("b-cur-temp").textContent).toBe("18°C"); });
    fetchMock.mockImplementation(function () { return new Promise(function () {}); });
    node("lang-en").click();
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect(node("cur-temp").textContent).toBe("12°C");
    expect(node("b-cur-temp").textContent).toBe("18°C");
    expect(node("error").classList.contains("hidden")).toBe(true);
    expect(node("b-location-badge").textContent).not.toContain("timed out");
  });

  it.each(["cancel", "timeout"])("does not cache late reverse-geocoding data after %s", async function (action) {
    await start({ lang: "en" });
    await vi.waitFor(function () { expect(node("cur-temp").textContent).toBe("12°C"); });
    var geo = await import("../src/geo");
    var release!: (response: Response) => void;
    fetchMock.mockImplementationOnce(function () {
      return new Promise<Response>(function (resolve) { release = resolve; });
    });
    var caller = new AbortController();
    var outcome = geo.reverseGeocode(1, 2, caller.signal).catch(function (error: Error) { return error; });
    if (action === "cancel") { caller.abort(); }
    else { await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS); }
    expect(await outcome).toMatchObject({ name: action === "cancel" ? "AbortError" : "RequestTimeoutError" });
    release(new Response('{"city":"Late city"}'));
    await vi.advanceTimersByTimeAsync(0);
    expect(persisted().geo).toBeUndefined();
    fetchMock.mockResolvedValueOnce(new Response('{"city":"New city"}'));
    await expect(geo.reverseGeocode(1, 2)).resolves.toBe("New city");
    expect(persisted().geo!["en|1|2"]).toBe("New city");
  });

  it.each(["sr", "en"] as const)("keeps settings keyboard focus inside the dialog in %s", async function (lang) {
    await start({ lang: lang });
    node("settings-open").focus();
    node("settings-open").click();
    expect(document.activeElement).toBe(node("settings-close"));

    var backwards = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(backwards);
    expect(backwards.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(node("data-import-btn"));

    var forwards = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(forwards);
    expect(forwards.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(node("settings-close"));

    node<HTMLButtonElement>("data-import-btn").disabled = true;
    node("settings-close").dispatchEvent(new KeyboardEvent("keydown", {
      key: "Tab", shiftKey: true, bubbles: true, cancelable: true
    }));
    expect(document.activeElement).toBe(node("data-export-btn"));

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    expect(node("settings-overlay").classList.contains("hidden")).toBe(true);
    expect(document.activeElement).toBe(node("settings-open"));

    node("settings-open").click();
    node("settings-overlay").click();
    expect(document.activeElement).toBe(node("settings-open"));
    node("settings-open").click();
    node("settings-close").click();
    expect(document.activeElement).toBe(node("settings-open"));
  });

  it.each(["saved-list", "b-saved-list"])("restores rename focus to the same slot after saving in %s", async function (listId) {
    await start({
      lang: "en",
      saved: [
        { lat: 44.8176, lon: 20.4633, name: "Home" },
        { lat: 45.2671, lon: 19.8335, name: "Work" }
      ],
      compare: { on: true, loc: { type: "city", cityIndex: 1 } }
    });
    var trigger = node(listId).querySelectorAll<HTMLButtonElement>(".saved-chip-edit")[1];
    trigger.focus();
    trigger.click();
    expect(document.activeElement).toBe(node("rename-input"));

    var save = document.querySelector<HTMLButtonElement>("#rename-form button[type=submit]")!;
    save.focus();
    save.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(node("rename-close"));
    node("rename-close").dispatchEvent(new KeyboardEvent("keydown", {
      key: "Tab", shiftKey: true, bubbles: true, cancelable: true
    }));
    expect(document.activeElement).toBe(save);

    node<HTMLInputElement>("rename-input").value = "Office";
    node("rename-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(persisted().saved![1].name).toBe("Office");
    expect(node("rename-overlay").classList.contains("hidden")).toBe(true);
    expect(trigger.isConnected).toBe(false);
    expect(document.activeElement).toBe(node(listId).querySelectorAll(".saved-chip-edit")[1]);
  });

  it.each(["rename-close", "rename-cancel", "rename-overlay", "Escape"])("returns focus without renaming via %s", async function (action) {
    await start({ saved: [{ lat: 44.8176, lon: 20.4633, name: "Home" }] });
    var trigger = node("saved-list").querySelector<HTMLButtonElement>(".saved-chip-edit")!;
    trigger.focus();
    trigger.click();
    node<HTMLInputElement>("rename-input").value = "Unsaved";
    if (action === "Escape") {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    } else {
      node(action).click();
    }
    expect(node("rename-overlay").classList.contains("hidden")).toBe(true);
    expect(document.activeElement).toBe(trigger);
    expect(persisted().saved![0].name).toBe("Home");
  });

  it("restores saved locations, comparison, forecast, threshold and visibility preferences", async function () {
    await start({
      lang: "en",
      loc: { type: "manual", lat: 44.8176, lon: 20.4633 },
      saved: [{ lat: 44.8176, lon: 20.4633, name: "Home" }],
      compare: { on: true, loc: { type: "city", cityIndex: 1 } },
      forecast: true,
      selectorCollapsed: true,
      rainThreshold: { on: true, mm: 1 },
      showLocationTime: false
    });

    await vi.waitFor(function () {
      expect(node("location-badge").textContent).toBe("Home");
      expect(node("b-cur-temp").textContent).toBe("18°C");
    });
    expect(document.documentElement.lang).toBe("en");
    expect(node("b-location-badge").textContent).toBe("Novi Sad");
    expect(node("saved-list").textContent).toContain("Home");
    expect(node("b-saved-list").textContent).toContain("Home");
    expect(node("selector-section").classList.contains("hidden")).toBe(true);
    expect(node("selector-section-b").classList.contains("hidden")).toBe(true);
    expect(node("slot-card-b").classList.contains("hidden")).toBe(false);
    expect(node("forecast-section").classList.contains("hidden")).toBe(false);
    expect(node("forecast-list").textContent).toContain("Today");
    expect(node("forecast-list-b").textContent).toContain("Today");
    expect(node<HTMLInputElement>("rain-threshold-toggle").checked).toBe(true);
    expect(node<HTMLInputElement>("rain-threshold-input").value).toBe("1");
    expect(node("precip-banner").classList.contains("dry")).toBe(true);
    expect(node("threshold-note-a").classList.contains("hidden")).toBe(false);
    expect(node("b-precip-banner").classList.contains("rain")).toBe(true);
    expect(node("location-time").classList.contains("hidden")).toBe(true);
    expect(node("b-location-time").classList.contains("hidden")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("loads Belgrade for a first visit and persists comparison toggles", async function () {
    fetchMock.mockResolvedValueOnce(weather(12, 0));
    await start({ lang: "en" });
    await vi.waitFor(function () {
      expect(node("location-badge").textContent).toBe("Belgrade");
      expect(node("cur-temp").textContent).toBe("12°C");
    });
    expect(persisted().loc).toEqual({ type: "city", cityIndex: 0 });
    expect(node("header-title").textContent).toBe("Leave umbrella 🌤️");

    toggle("compare-toggle", true);
    await vi.waitFor(function () {
      expect(node("b-cur-temp").textContent).toBe("18°C");
    });
    expect(node("slot-card-b").classList.contains("hidden")).toBe(false);
    expect(node("selector-section-b").classList.contains("hidden")).toBe(false);
    expect(node("header-title").textContent).toBe("You need an umbrella ☔");
    expect(persisted().compare).toEqual({ on: true, loc: { type: "city", cityIndex: 1 } });

    toggle("compare-toggle", false);
    expect(node("slot-card-b").classList.contains("hidden")).toBe(true);
    expect(node("header-title").textContent).toBe("Leave umbrella 🌤️");
    expect(persisted().compare!.on).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("ignores an older weather response after the user selects another city", async function () {
    var resolveOld!: (response: Response) => void;
    fetchMock.mockImplementationOnce(function () {
      return new Promise<Response>(function (resolve) { resolveOld = resolve; });
    });
    await start({ lang: "en" });
    expect(node("loading").classList.contains("hidden")).toBe(false);
    var city = node<HTMLSelectElement>("city-select");
    city.value = "1";
    city.dispatchEvent(new Event("change", { bubbles: true }));
    await vi.waitFor(function () {
      expect(node("cur-temp").textContent).toBe("18°C");
    });

    resolveOld(weather(99, 9));
    await vi.advanceTimersByTimeAsync(0);
    expect(node("location-badge").textContent).toBe("Novi Sad");
    expect(node("cur-temp").textContent).toBe("18°C");
    expect(node("precip-banner").textContent).toContain("2.0 mm");
    expect(persisted().loc).toEqual({ type: "city", cityIndex: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("switches both slots to English even when the primary language refetch fails", async function () {
    await start({
      lang: "sr",
      compare: { on: true, loc: { type: "city", cityIndex: 1 } },
      forecast: true
    });
    await vi.waitFor(function () {
      expect(node("cur-temp").textContent).toBe("12°C");
      expect(node("b-cur-temp").textContent).toBe("18°C");
    });
    expect(node("location-badge").textContent).toBe("Beograd");
    expect(node("forecast-list").textContent).toContain("Danas");
    var clock = node("location-time-value").textContent;
    expect(clock).toMatch(/^\d{2}:\d{2}:\d{2}$/);

    fetchMock.mockRejectedValueOnce(new Error("offline"));
    fetchMock.mockResolvedValueOnce(weather(23, 2));
    node("lang-en").click();

    await vi.waitFor(function () {
      expect(node("b-cur-temp").textContent).toBe("23°C");
    });
    expect(document.documentElement.lang).toBe("en");
    expect(node("settings-title").textContent).toBe("Settings");
    expect(node("forecast-list").textContent).toContain("Today");
    expect(node("forecast-list-b").textContent).toContain("Today");
    expect(node("cur-temp").textContent).toBe("12°C");
    expect(node("weather").classList.contains("hidden")).toBe(false);
    expect(node("error").classList.contains("hidden")).toBe(true);
    expect(node("location-time").classList.contains("hidden")).toBe(false);
    expect(node("location-time-value").textContent).toBe(clock);
    expect(persisted().lang).toBe("en");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it.each(["network", "HTTP", "empty"])("shows a foreground %s failure instead of stale weather", async function (failure) {
    if (failure === "network") {
      fetchMock.mockRejectedValueOnce(new Error("offline"));
    } else if (failure === "HTTP") {
      fetchMock.mockResolvedValueOnce(new Response("unavailable", { status: 503 }));
    } else {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ properties: { timeseries: [] } })));
    }
    await start({ lang: "en" });
    await vi.waitFor(function () {
      expect(node("error").classList.contains("hidden")).toBe(false);
    });
    expect(node("error").textContent).toContain(failure === "network" ? "offline"
      : failure === "HTTP" ? "HTTP 503" : "No forecast data");
    expect(node("loading").classList.contains("hidden")).toBe(true);
    expect(node("weather").classList.contains("hidden")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps primary weather visible when a new secondary location fails", async function () {
    await start({ lang: "en", compare: { on: true, loc: { type: "city", cityIndex: 1 } } });
    await vi.waitFor(function () {
      expect(node("b-cur-temp").textContent).toBe("18°C");
    });
    expect(node("rain-summary-b").textContent).not.toBe("");
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    var city = node<HTMLSelectElement>("b-city-select");
    city.value = "2";
    city.dispatchEvent(new Event("change", { bubbles: true }));
    await vi.waitFor(function () {
      expect(node("b-location-badge").textContent).toContain("offline");
    });
    expect(node("cur-temp").textContent).toBe("12°C");
    expect(node("location-badge").textContent).toBe("Belgrade");
    expect(node("weather").classList.contains("hidden")).toBe(false);
    expect(node("error").classList.contains("hidden")).toBe(true);
    expect(node("rain-summary-b").textContent).toBe("");
    expect(persisted().compare!.loc).toEqual({ type: "city", cityIndex: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

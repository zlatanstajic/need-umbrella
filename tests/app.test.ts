import markup from "../index.html?raw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MetResponse, StoreData } from "../src/types";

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

function fetchWeather(input: RequestInfo | URL): Promise<Response> {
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
  // A separate document keeps the entry point's document-level listeners from
  // accumulating across imports. Markup comes from the actual shipped page.
  vi.stubGlobal("document", new DOMParser().parseFromString(markup, "text/html"));
  fetchMock.mockReset();
  fetchMock.mockImplementation(fetchWeather);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(function () {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("application flows with the real page markup", function () {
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

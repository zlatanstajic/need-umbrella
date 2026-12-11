import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readGeoCache, reverseGeocode } from "../src/geo";
import { setCurrentLang } from "../src/state";

beforeEach(function () {
  localStorage.clear();
  setCurrentLang("en");
});

afterEach(function () {
  vi.unstubAllGlobals();
});

describe("stored geocache validation", function () {
  it.each([null, [], 12, "bad"])("ignores malformed cache roots: %j", function (geo) {
    localStorage.setItem("nu:data", JSON.stringify({ geo: geo }));
    expect(readGeoCache()).toEqual({});
  });

  it("preserves string labels and safely copies special own keys", function () {
    localStorage.setItem("nu:data", '{"geo":{"en|1|2":"Home","empty":"","bad":false,"__proto__":"label"}}');
    var cache = readGeoCache();
    expect(cache["en|1|2"]).toBe("Home");
    expect(cache.empty).toBe("");
    expect(Object.prototype.hasOwnProperty.call(cache, "bad")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cache, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(cache)).toBe(Object.prototype);
    expect(cache["__proto__"]).toBe("label");
  });

  it("fetches a replacement for an invalid cached value and reuses its valid label", async function () {
    localStorage.setItem("nu:data", JSON.stringify({ geo: { "en|1|2": { city: "bad" } } }));
    var fetchMock = vi.fn(function () {
      return Promise.resolve(new Response(JSON.stringify({ city: "Home" })));
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await reverseGeocode(1, 2)).toBe("Home");
    expect(await reverseGeocode(1, 2)).toBe("Home");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(readGeoCache()).toEqual({ "en|1|2": "Home" });
  });
});

import { CalendarParts } from "./types";

var calendarFormatters: Record<string, Intl.DateTimeFormat> = {};

// ---- Pure helpers -------------------------------------------------------
export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

// Zero-padded location-local label, including fractional time-zone offsets.
export function hourText(ms: number, timeZone?: string): string {
  var parts = calendarParts(ms, timeZone);
  return (parts.hour < 10 ? "0" : "") + parts.hour + ":" +
    (parts.minute < 10 ? "0" : "") + parts.minute;
}

// Convert wind-from-direction in degrees to a 16-point compass label.
export function degreesToCompass(deg: number): string {
  var points = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"
  ];
  var idx = Math.round(deg / 22.5) % 16;
  if (idx < 0) { idx += 16; }
  return points[idx];
}

// True when lat/lon are numbers within geographic bounds.
export function validLatLon(lat: unknown, lon: unknown): boolean {
  return typeof lat === "number" && typeof lon === "number" &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

// Read numeric Gregorian parts directly, never parse a localized date string.
// Missing/unsupported zones fall back to the browser's local calendar.
export function calendarParts(ms: number, timeZone?: string): CalendarParts {
  if (timeZone) {
    try {
      var formatter = calendarFormatters[timeZone];
      if (!formatter) {
        formatter = new Intl.DateTimeFormat("en-GB-u-ca-gregory-hc-h23", {
          timeZone: timeZone, year: "numeric", month: "numeric", day: "numeric",
          hour: "2-digit", minute: "2-digit"
        });
        calendarFormatters[timeZone] = formatter;
      }
      var parts = formatter.formatToParts(new Date(ms));
      var values: Record<string, number> = {};
      parts.forEach(function (part) {
        if (part.type !== "literal") { values[part.type] = Number(part.value); }
      });
      return { year: values.year, month: values.month, day: values.day,
        hour: values.hour, minute: values.minute };
    } catch (e) { /* fall back to the browser's calendar */ }
  }
  var date = new Date(ms);
  return { year: date.getFullYear(), month: date.getMonth() + 1,
    day: date.getDate(), hour: date.getHours(), minute: date.getMinutes() };
}

# Need Umbrella? ☔

[![CI](https://github.com/zlatanstajic/need-umbrella/actions/workflows/deploy.yml/badge.svg)](https://github.com/zlatanstajic/need-umbrella/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE.md)
[![Live App](https://img.shields.io/badge/live-GitHub%20Pages-blue.svg)](https://zlatanstajic.github.io/need-umbrella/)
[![Made with TypeScript](https://img.shields.io/badge/Made%20with-TypeScript-3178c6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tested with Vitest](https://img.shields.io/badge/tested%20with-Vitest-6e9f18.svg?logo=vitest&logoColor=white)](https://vitest.dev/)

> A single-page worldwide weather app with current conditions, a 24-hour rain
> outlook, an optional 7-day forecast, location comparison, and Serbian / English
> support — entirely client-side, with no backend.

☔ **Open the app:**
[zlatanstajic.github.io/need-umbrella](https://zlatanstajic.github.io/need-umbrella/)

Nothing to install. Add it to your phone's home screen for quick access (see
[Home screen install](#home-screen-install-ios--android)).

<img src="assets/img/og-image.png" alt="Need Umbrella? social preview" width="100%">

## Table of Contents

- [Features](#features)
  - [Current conditions and precipitation](#current-conditions-and-precipitation)
  - [Three ways to pick a location](#three-ways-to-pick-a-location)
  - [Saved locations](#saved-locations)
  - [Compare two cities](#compare-two-cities)
  - [7-day forecast](#7-day-forecast)
  - [Location time](#location-time)
  - [Settings](#settings)
  - [Home screen install (iOS / Android)](#home-screen-install-ios--android)
- [Building from source](#building-from-source)
- [Data and attribution](#data-and-attribution)
- [Contributing and community](#contributing-and-community)
- [Security](#security)
- [License](#license)

---

## Features

### Current conditions and precipitation

Current conditions (large temperature, weather emoji, description) plus detail
tiles for relative humidity, wind speed with 16-point compass direction, air
pressure, and cloud cover. After weather loads, the page title and header update
to reflect whether rain is expected. A 24-hour section sums hourly precipitation,
displays a rain / no-rain banner, and renders a scrollable hourly bar chart. Next
to the section heading, a bracketed summary shows when rain starts and stops plus
the total amount for that window — no scrolling needed for the overview.
Hourly labels and the rain-window summary use the selected location's local
time, including half-hour and quarter-hour time-zone offsets.

### Three ways to pick a location

1. **GPS** — tap the GPS chip to use your device location via the browser
   geolocation API. On denial, error, or unavailability it falls back to
   Belgrade with a notice.
2. **City** — a dropdown of ten preset cities (Belgrade, Novi Sad, Kragujevac, Nis, Pozarevac, Jagodina, Krusevac, Cacak, Uzice, Kraljevo) with coordinates, offered as a
   convenience shortcut. Option labels follow the active language.
3. **Search** — type a place name and press Enter; results are fetched from the
   [Nominatim / OpenStreetMap](https://nominatim.openstreetmap.org/) geocoding
   API (up to 6 results) and displayed as clickable buttons.

The last-loaded location is remembered and restored on the next visit; Belgrade
is the fallback (and loads automatically on first visit).

Weather, place searches, and reverse-geocoding requests time out after 15
seconds. Weather and search timeouts show a message so you can try again;
reverse-geocoding failures keep the coordinate label. A timed-out language
refresh keeps weather that is already displayed. Choosing another location,
editing a search, or switching languages cancels superseded requests without
interrupting the other weather card.

### Saved locations

GPS and searched coordinates can be saved with a **Save location** button (on
the GPS and Search tabs). Saved entries appear as clickable chips in the GPS
tab — each loads instantly, can be renamed (✎) or removed (✕). A custom name,
when set, is shown verbatim and wins over reverse-geocoding; otherwise the chip
label is reverse-geocoded (and cached). The save button is disabled when the
current location is a preset city or already saved.

### Compare two cities

A **Compare** toggle in settings enables a side-by-side view of two locations.
The second slot has its own full set of GPS / City / Search inputs and its own
saved-location chips. The header rain indicator turns to "need umbrella" when
*either* location expects rain. The compare state (on/off plus the second
location) is remembered and restored on the next visit.

### 7-day forecast

A **7-day forecast** toggle in settings reveals a daily outlook (high/low
temperature, a weather emoji, and precipitation total per day) below the 24-hour
chart — it's additive, so the hourly view stays. The toggle state is remembered
across visits. Daily totals and weekday labels follow each selected location's
calendar, with "Today" shown only for that location's current day. Forecast
timezones apply even when the location-time clock is switched off.

### Location time

Each weather card can show the selected location's current local time. The
clock is derived from the card's coordinates with `tz-lookup`, formatted by
the browser's `Intl` implementation as a 24-hour `HH:mm:ss` value, and refreshed
on second boundaries without fetching weather again. A localized date appears
only when the location's Gregorian calendar day differs from the browser's
local day. The setting applies to both comparison cards and is enabled by
default. The time remains available to screen-reader users without requesting
an automatic announcement on every tick.

### Settings

A gear button (⚙️) fixed in the top-right corner opens a settings modal
containing:

- **Language** — switch between Serbian (Latin script) and English. The
  first-ever visit defaults to Serbian; the choice is remembered and restored on
  later visits. Switching re-fetches the current location so all dynamic text
  reloads in the new language.
- **Show location selector** — a toggle to hide or reveal the entire location
  selector panel.
- **Compare** — a toggle that enables the two-location comparison view (see
  above).
- **7-day forecast** — a toggle that shows or hides the daily outlook (see
  above).
- **Location time** — a toggle that immediately shows or hides the live local
  clock on every displayed weather card. The preference is remembered.
- **Rain threshold (mm)** — enable a custom cutoff from 0.1 to 100 mm for rain
  verdicts and the rain-window summary. The setting is off by default, using
  the built-in 0.1 mm cutoff; the custom value starts at 0.5 mm. Changes apply
  immediately to both locations without refetching weather, and the toggle
  and value are remembered. Precipitation amounts and chart bars stay unchanged;
  a note appears when the custom cutoff changes the 24-hour verdict to dry
  despite at least 0.1 mm of precipitation.
- **Data** — **Export** downloads all your saved settings (language, saved
  locations, compare/forecast preferences, and location-time preference) as a
  `nu-data.json` file;
  **Import** reads such a file back to restore that state — useful for backup or
  moving to another browser or device. Importing replaces your current data and
  reloads the app. Unknown fields and invalid entries are dropped; valid saved
  coordinates remain even if their optional name is malformed, and cached place
  labels are kept only when they are strings. A file with no recognized settings
  or an invalid JSON root is rejected and leaves your data untouched.

Settings and location-name dialogs move keyboard focus inside when opened,
keep Tab / Shift+Tab navigation within the dialog, and return focus to the
opening button when closed. Escape closes either dialog.

All settings and saved data are stored locally in your browser (in
`localStorage`). Weather requests send the selected coordinates to MET Norway;
reverse-geocoding sends coordinates to BigDataCloud, and place searches send
your search text to Nominatim / OpenStreetMap. Export and import process your
settings file locally in the browser.

### Home screen install (iOS / Android)

The app can be saved to the home screen for an app-like experience:

- **iOS (Safari):** Share → Add to Home Screen. Launches full-screen without
  browser chrome, using `assets/img/apple-touch-icon.png` (180×180) as the icon.
- **Android (Chrome):** Menu → Add to Home Screen to save a shortcut. Menu
  wording and launch behavior depend on the browser version; full-screen
  launch is not guaranteed.

The app includes Apple home-screen metadata and an icon, plus a `theme-color`
meta tag. It does not include a web-app manifest; these instructions describe
home-screen access rather than a guaranteed browser installation prompt.

[⬆ back to top](#table-of-contents)

---

## Building from source

The app is written in TypeScript under `src/` and bundled by
[esbuild](https://esbuild.github.io/) into `assets/js/app.js`. To build it
yourself, use Node.js 24 to match CI and install with npm:

```bash
npm ci               # installs locked toolchain and coordinate time-zone data
npm run typecheck    # type-check with tsc (strict)
npm run test:coverage # tests and the 90% global line-coverage gate
npm run build        # bundle src/ -> assets/js/app.js
python3 -m http.server 7000   # then open http://localhost:7000
```

`assets/js/app.js` is a generated artifact (committed so the site runs from a
plain checkout) — edit `src/`, not the bundle. Pull requests targeting `master`
run typecheck, coverage, and build checks, then verify that the rebuilt bundle
matches the committed `assets/js/app.js`. Pushes to `master` and manual workflow
runs on `master` also deploy to GitHub Pages after those checks pass.

The separate browser workflow runs `npm run test:browser` on pull requests and
`master`. To run it locally after `npm ci`:

```bash
npx playwright install chromium
npm run test:browser
```

This rebuilds the bundle, starts an isolated local static server, and checks
Serbian/English at desktop and mobile widths in Chromium. Weather responses are
mocked, and unexpected external requests fail the tests. The suite checks
comparison, forecast, reload persistence, dialog focus, keyboard chart scrolling,
console errors, and axe WCAG 2/2.1 A/AA rules. It does not replace manual checks
of GPS, other browsers, screen readers, or live providers. To use an existing
Google Chrome installation instead, run
`PLAYWRIGHT_CHANNEL=chrome npm run test:browser`. Browser failures retain traces
under the ignored `test-results/` directory. This separate workflow does not
gate the Pages deployment job; require its PR status in GitHub branch protection
if it must block merging.

The social-preview image (`assets/img/og-image.png`, 1200×630, used for link
previews on social platforms) is generated by a committed Pillow script and can
be regenerated with:

```bash
python3 scripts/gen-og-image.py   # requires Pillow (pip install Pillow)
```

The generator also requires a DejaVu Sans Bold or Liberation Sans Bold TrueType
font at one of the paths listed in `scripts/gen-og-image.py`. Reproducibility
depends on using the same font and Pillow/rendering environment; a different
font can change the PNG.

The 180×180 home-screen icon is generated from editable, font-independent Pillow
shapes in [`scripts/gen-touch-icon.py`](scripts/gen-touch-icon.py):

```bash
python3 -B scripts/gen-touch-icon.py   # requires Pillow
```

This drawing recreates the earlier raster icon's composition rather than its
exact pixels or original source. Keep the generated `assets/img/apple-touch-icon.png`
with generator changes. A fixed Pillow/rendering environment produces repeatable
PNG output.

[⬆ back to top](#table-of-contents)

---

## Data and attribution

Weather data from [MET Norway](https://www.met.no/) via the Locationforecast
2.0 compact API, licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

[⬆ back to top](#table-of-contents)

---

## Contributing and community

See [CONTRIBUTING.md](CONTRIBUTING.md) for the contribution workflow and follow
the [Code of Conduct](CODE_OF_CONDUCT.md) in project spaces.

For dependency changes and before release, run `npm run audit:deps`. This
network-dependent npm registry check fails on moderate-or-higher advisories or
registry errors. A separate [dependency security audit workflow](.github/workflows/dependency-audit.yml)
runs on PRs, pushes to `master`, weekly on Monday at 08:30 UTC, and manual
dispatches. It does not gate the Pages deployment workflow; see
[Dependency maintenance](CONTRIBUTING.md#dependency-maintenance) for the policy.

[⬆ back to top](#table-of-contents)

---

## Security

Report suspected vulnerabilities privately using the
[security policy](SECURITY.md).

[⬆ back to top](#table-of-contents)

---

## License

MIT — see [LICENSE](LICENSE.md).

[⬆ back to top](#table-of-contents)

# Contributing

Contributions are welcome.

Use Node.js 24 and npm to match CI; `package.json` declares the Node 24 range.
Follow [`.editorconfig`](.editorconfig): UTF-8, LF line endings, two-space
indentation (four spaces for Python), and a final newline. Markdown trailing
spaces are preserved for hard line breaks. Python 3 is needed only for the optional
local static-server command below; social-image generation additionally needs
Pillow and a font listed in [`scripts/gen-og-image.py`](scripts/gen-og-image.py).
The touch-icon generator also uses Pillow, but needs no font.

To propose a change:

1. **Open an issue, fork, and branch.** Open or identify the issue for the
   change, fork the repository, then create a branch off `master`. Every
   contribution branch must use the `issues/` prefix; use
   `issues/<issue-number>-<short-description>`, all lowercase kebab-case (for
   example, `issues/12-fix-location-search`). Do not use `feature/`, `fix/`, or
   other branch prefixes.
2. **Edit the source files.** Application logic belongs in [`src/`](src/),
   markup in [`index.html`](index.html), and styles in
   [`assets/css/style.css`](assets/css/style.css). Never edit the generated
   [`assets/js/app.js`](assets/js/app.js) bundle by hand. Tests belong in
   [`tests/`](tests/) as `*.test.ts` files.
3. **Match the conventions.** Keep TypeScript strict and follow the existing
   module style (`var`, function declarations, string concatenation, and no
   template literals inside module bodies). Add every user-facing string to
   both the Serbian Latin and English bundles in
   [`src/strings.ts`](src/strings.ts). Reuse existing CSS custom properties,
   and use DOM methods rather than `innerHTML` when building UI. See
   [`AGENTS.md`](AGENTS.md) for the full architecture and conventions.
4. **Rebuild generated assets.** After changing TypeScript, run
   `npm run build` and include the regenerated `assets/js/app.js`. If the
   social-preview image changes, update
   [`scripts/gen-og-image.py`](scripts/gen-og-image.py), regenerate the image,
   and include the resulting `assets/img/og-image.png`.
   For the home-screen icon, edit the shapes in
   [`scripts/gen-touch-icon.py`](scripts/gen-touch-icon.py), run
   `python3 -B scripts/gen-touch-icon.py`, and include the resulting
   `assets/img/apple-touch-icon.png`. It recreates the earlier raster drawing;
   identical Pillow/rendering environments produce repeatable output.
5. **Test before submitting.** Run the same checks used by CI:

   ```bash
   npm ci
   npm run typecheck
   npm run test:coverage
   npm run build
   npx playwright install chromium
   npm run test:browser
   ```

   CI also compares the rebuilt `assets/js/app.js` with the checked-out commit
   and fails if they differ. Include the rebuilt bundle with any source or
   dependency change that affects it; staging alone does not satisfy that check.

   The separate browser workflow rebuilds and tests the shipped bundle with
   Playwright and axe in Chromium at desktop and mobile widths, in both
   languages. External weather calls are mocked; unexpected network requests
   fail. It checks comparison/forecast, persistence, dialog focus, keyboard chart
   scrolling, console errors, and WCAG 2/2.1 A/AA rules. Existing Google Chrome
   can be used locally with `PLAYWRIGHT_CHANNEL=chrome npm run test:browser`.
   Failed tests retain traces in the ignored `test-results/` directory.

   Then serve the app with `python3 -m http.server 8000` and exercise the
   affected behavior in a browser. For UI changes, check both languages,
   responsive layouts, persistence after reload, and the browser console.
   For dialog changes, also check initial focus, Tab / Shift+Tab wrapping,
   Escape, and focus restoration after closing or saving a location name in
   either comparison slot.
   For request changes, check the 15-second deadline with fake timers,
   cancellation of superseded work, independent comparison slots, search-button
   recovery, and preservation of existing weather on background-refresh failure.
   For forecast-time changes, use fixed UTC instants and explicit location zones;
   check different calendar days in both cards, fractional offsets, and daylight
   saving boundaries, including with the location-time clock disabled.
6. **Open a pull request.** Push the `issues/` branch and open a PR against
   `master`. PRs run typecheck, coverage, build, and separate browser/accessibility
   checks without deploying.
   Keep the PR focused, link the issue (for example, `Fixes #123`),
   explain what changed and why, list the checks you ran, and include
   screenshots for visible UI changes.

## Dependency maintenance

Run `npm run audit:deps` when changing dependencies and before release. It checks
the lockfile's production and development dependencies against the npm registry
and exits nonzero for moderate-or-higher advisories or registry failures. It
requires network access; it does not install packages, update the lockfile, or
apply fixes. Review findings and update dependencies deliberately rather than
running `npm audit fix --force`.

The separate [dependency security audit](.github/workflows/dependency-audit.yml)
workflow runs this command for PRs targeting `master`, pushes to `master`, every
Monday at 08:30 UTC, and manual dispatches. Failures make that workflow fail;
whether its status blocks merging depends on GitHub branch-protection settings.
It is independent of the Pages workflow, so registry availability does not
become a deployment prerequisite. The pre-commit hook and deterministic
typecheck/test/build checks do not run this network-dependent audit.

[Dependabot](.github/dependabot.yml) checks npm packages and GitHub Actions
weekly on Monday at 09:00 Europe/Belgrade time and proposes update PRs. Vitest
and its coverage provider are grouped together, including major updates. Other
npm packages and Actions are grouped for minor/patch updates; their major
updates are proposed separately. Each ecosystem allows up to five open version
update PRs. Automated Dependabot PRs are exempt from the issue and branch-name
requirements above.

Review update PRs and their CI results before merging. If an update changes
the generated bundle, run `npm run build` with the updated dependencies and
include `assets/js/app.js` in that PR; the committed-bundle gate still applies.
The configuration does not enable automatic merging. Scheduled version updates
are separate from Dependabot alerts and security updates, which are controlled
in the repository's GitHub settings.

By contributing, you agree that your contribution will be licensed under the
repository's [MIT License](LICENSE.md). Be respectful in issues and pull
requests and follow the [Code of Conduct](CODE_OF_CONDUCT.md).

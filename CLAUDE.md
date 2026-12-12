# CLAUDE.md

Guidance for AI coding agents (and humans in a hurry) working in this repository.

## What this is

**Firedog** is a macOS (Apple Silicon only) desktop UI for Kubernetes, inspired by k9s. Electron + plain JavaScript, no framework, no bundler. It shells out to the user's own `kubectl` (and optionally the `claude` CLI), so it has **no server, no telemetry and no credentials of its own**. Licensed MIT; the repo is public and takes outside PRs.

## Map

| Path | Responsibility |
|---|---|
| `main.js` | Electron main process. Every IPC handler validates its arguments, then runs `kubectl` (`execFile`), pty shells (`node-pty`), log streams, the `claude` CLI. Owns the application menu (the pane shortcuts live here) and `scope.json` persistence. |
| `preload.js` | Narrow `window.kube` API. Add an IPC channel here *and* in `main.js`. |
| `renderer/app.js` | The entire UI as one classic script: resource definitions (`KINDS`), the `Pane` class, the layout tree, command bar, side pane, find, shell, Ask Claude, key handling. |
| `renderer/style.css`, `renderer/index.html` | Styling / page shell. CSS variables in `:root`. |
| `test/e2e/` | Runner (`run.js`), per-suite launcher (`launch.js`) and suites (`suites/NN-name.test.js`). |
| `test/fixtures/bin/kubectl`, `claude` | **Fake CLIs** with deterministic made-up data; selected via the `FIREDOG_PATH_PREPEND` env hook. |
| `scripts/` | `package-mac.sh`, `make-dmg.sh`, `release-notes.js`, `screenshots.js`. |
| `.github/workflows/` | CI (`ci.yml`), `release.yml`, `release-please.yml`, CodeQL, dependency review, PR-title check. |

## Commands

```sh
npm install
npm start                 # run the app against the real kubeconfig
npm run lint              # ESLint (also catches syntax errors)
npm test                  # all e2e suites (~30 s); npm test -- layout  runs suites whose filename contains "layout"
npm run snap -- --kind=pods --keys=Enter --out=/tmp/x.png   # render a screen to a PNG (no window)
npm run dev               # run from source (isolated settings)
npm run try               # build the .app and run it from dist/ (isolated settings, installs nothing)
npm run package           # build + ad-hoc sign + sanity-check dist/Firedog-darwin-arm64/Firedog.app
npm run dist              # package + .dmg/.zip/checksums in dist/release
npm run screenshots       # regenerate docs/screenshots from fake data
```

## Trying your changes (read before launching anything)

| I want to… | Run | Notes |
|---|---|---|
| check behaviour | `npm test` (or `npm test -- layout`) | real app, fake cluster, **windows hidden**; ~30 s |
| **see** what a UI change looks like | `npm run snap -- --kind=pods --keys=Enter,ArrowDown --out=/tmp/x.png`, then open the PNG | renders a screen from the fake data with **no window on screen** (options in `scripts/snap.js`); for anything fancier write a suite and call `t.screenshot('name')` |
| run my change against my real clusters | `npm run dev` | opens a window; uses an isolated settings folder (`Firedog-dev`) |
| run the packaged `.app` with my change | `npm run try` | builds it, runs it from `dist/`, isolated settings (`Firedog-try`); **installs nothing** |
| install my build as *the* app | `./build.sh --yes` | **replaces `/Applications/Firedog.app`** and quits it: only when the person explicitly asks |

Rules for agents working on someone's machine:
* A visible window takes the person's keyboard focus. **Tell them before** `npm run dev` / `npm run try`. Prefer `npm test` and `npm run snap`, which never show a window.
* Never run `./build.sh --yes` unless asked: it overwrites their installed Firedog.
* Don't loop the whole suite; one run is enough locally (CI re-checks stability).
* Settings are per profile (`FIREDOG_PROFILE=<name>` → `~/Library/Application Support/Firedog-<name>`), so experiments never touch their real saved panes and layout.
* For a UI change, run `npm run snap` for the affected screen(s) and include the picture in the PR description.

## Before you open a PR (do all of these)

1. `npm run lint` is clean.
2. `npm test` is green. Add or update a suite for every behaviour change; a bug fix needs a test that fails without the fix.
3. The **PR title is a Conventional Commit** (`feat: …`, `fix: …`, `docs: …`, `refactor: …`, `test: …`, `ci: …`, `chore: …`; `!` or a `BREAKING CHANGE:` footer for breaking changes). PRs are squash-merged and release-please builds the changelog and version from these titles.
4. **Do not** edit `CHANGELOG.md`, the `version` in `package.json`, or `.release-please-manifest.json`. Releases are automated (`docs/RELEASING.md`).
5. No real cluster names, hostnames, account IDs, emails, tokens, kubeconfigs or secrets anywhere: code, tests, fixtures, screenshots, commit messages. Fixtures use generic names (`payments-east-1`, `checkout`, …). gitleaks runs in CI over the full history.
6. UI change visible in the README images? run `npm run screenshots` and commit the result.
7. Docs: if you changed a key binding or user-visible behaviour, update `README.md` (key table), the in-app help (`help()` in `renderer/app.js`) and the footer hints in `renderer/index.html`.

## Rules the code relies on (don't break them)

* **Security-sensitive handlers** in `main.js` (`check()`, `CRD_RES`, `NAME`, the `SHELL` allow-list) exist to stop argument injection into `kubectl`/the shell. New IPC handlers must validate every argument and must use `execFile`/`spawn` with an argument array, never a shell string.
* **Secrets never reach the page by default.** `list` strips `data`/`stringData` for secrets, `yaml` redacts them, and only `secret:decode` (user pressed `x`) returns values. Decoded values must stay out of logs, the Ask Claude prompt (`data-secret` views are excluded), saved settings and screenshots.
* **Production confirmations.** `envOf()` classifies a cluster from its name (`<name>-<region>` or containing `prod` ⇒ production; `stag` ⇒ staging; `dev`/minikube ⇒ dev). Shell, secret reveal, delete, restart and scale must keep asking on production. Dialog default focus is **Cancel**.
* **Ask Claude** spawns the local `claude` CLI with `--tools ""`, `--strict-mcp-config`, `--no-session-persistence`, `--disable-slash-commands`. Keep it sandboxed.
* `node-pty` resolves executables against the *parent* PATH, so `main.js` resolves `kubectl` itself (`resolveBin`). A Finder-launched app has a minimal PATH.
* The layout is a tree (`LAYOUT`: leaves are panes, splits are `row`/`col` with weights). `APP.panes` is always the tree's reading order; after any structural change call `afterLayoutChange()`. Layout and settings are persisted in `scope.json` (sanitised again in `main.js`).
* Keyboard model: each pane is either *list-focused* or *side-pane-focused* (`drawerFocus`). In the side pane arrows scroll the document (or pick a container); `←` closes it. Keys typed in the terminal (`.xterm`) must never reach the global handler.

## Testing notes

* Tests launch the **real app** with isolated settings and the fake CLIs first on `PATH`, then drive it with `executeJavaScript`, synthetic key events and the real menu (`t.menu('pane-new')`). Mutating kubectl calls (`delete`, `rollout`, `scale`, `exec`) are only *recorded* by the fake (`t.fakeLog()`).
* Windows are created **hidden** and the test process is an "accessory" app, so running tests never steals focus. Don't change that, and don't loop the whole suite on someone's machine. Use `FIREDOG_E2E_SHOW=1` only when you need to watch.
* Use `t.waitFor` / `t.waitUntil` instead of fixed sleeps, and give every new suite deterministic data (extend the fake kubectl if needed). Flaky tests are bugs; fix the cause, don't add retries.
* Never point tests at a real cluster, never run mutating `kubectl` for real, never read real secrets while developing.

## Conventions

* Plain modern JS. One file for the renderer is intentional; keep helper functions small and comment the *why*.
* Match the surrounding style (ESLint enforces the rest). No new runtime dependencies without a strong reason: they ship inside the app.
* UI strings are in English; the app is macOS-only for now, so macOS shortcuts (`⌘`) are the reference.

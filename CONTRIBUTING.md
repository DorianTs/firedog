# Contributing to Firedog

Thanks for helping! Bug reports, feature ideas, docs fixes and pull requests are all welcome.

## Ground rules

* Be kind: see the [code of conduct](CODE_OF_CONDUCT.md).
* **Never include real cluster names, hostnames, account IDs, tokens, kubeconfigs or secrets** in issues, PRs, tests or screenshots. Test data is fake on purpose (`test/fixtures/`).
* Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Getting set up

You need macOS on Apple Silicon, Node.js 20+ and `kubectl` (a real cluster is *not* needed for development or tests).

```sh
git clone https://github.com/<you>/firedog.git && cd firedog
npm install
npm run dev          # run the app from source against your real kubeconfig (isolated settings)
```

## Trying your changes

| I want to… | Run | Notes |
|---|---|---|
| check behaviour | `npm test` (or `npm test -- layout`) | real app, fake cluster, **windows hidden**; ~30 s |
| **see** what a UI change looks like | `npm run snap -- --kind=pods --keys=Enter,ArrowDown --out=/tmp/x.png`, then open the PNG | renders a screen from the fake data with **no window on screen** (options in `scripts/snap.js`); for anything fancier write a suite and call `t.screenshot('name')` |
| run my change against my real clusters | `npm run dev` | opens a window; uses an isolated settings folder (`Firedog-dev`) |
| run the packaged `.app` with my change | `npm run try` | builds it, runs it from `dist/`, isolated settings (`Firedog-try`); **installs nothing** |
| install my build as *the* app | `./build.sh --yes` | **replaces `/Applications/Firedog.app`** and quits it: only when the person explicitly asks |

Using an AI coding agent? Point it at [CLAUDE.md](CLAUDE.md); it knows these commands.

## Project layout

| Path | What |
|---|---|
| `main.js` | Electron main process: runs `kubectl` / pty shells / the `claude` CLI, owns the menu and saved settings |
| `preload.js` | the narrow API exposed to the page (`window.kube`) |
| `renderer/app.js` | the whole UI (one classic script): panes, tables, side pane, command bar, layout tree |
| `renderer/style.css`, `index.html` | styling and page shell |
| `test/e2e/` | end-to-end runner and suites |
| `test/fixtures/bin/` | **fake `kubectl` and `claude`** that serve deterministic made-up data |
| `scripts/` | packaging (`package-mac.sh`, `make-dmg.sh`), `screenshots.js` |

## Before you open a PR

```sh
npm run lint        # ESLint
npm test            # all e2e suites, ~30 s, windows stay hidden and never steal focus
```

* Add or update a test for every behaviour change. Suites live in `test/e2e/suites/` and drive the real app through its real menu and key events. Need new cluster data? Extend `test/fixtures/bin/kubectl`.
* Debug a test by watching it: `FIREDOG_E2E_SHOW=1 npm test -- layout` (the argument filters suite file names).
* Touching the UI? Refresh the README images with `npm run screenshots` if they changed.
* Don't hand-edit `CHANGELOG.md` or the version in `package.json`. Releases are automated ([docs/RELEASING.md](docs/RELEASING.md)).

## Pull requests

1. Fork, branch from `master`, make a focused change.
2. Open a PR. **The title must follow [Conventional Commits](https://www.conventionalcommits.org)**, because PRs are squash-merged and the title becomes the changelog entry:
   `feat: add pod events tab` · `fix: keep scroll position on refresh` · `docs: clarify install steps`
   (use `feat!:` or a `BREAKING CHANGE:` footer for breaking changes).
3. CI runs lint, secret scanning (gitleaks), `npm audit`, CodeQL, dependency review, a macOS build and the e2e suite. All must be green.
4. A maintainer reviews and squash-merges.

### What CI checks

| Check | Why |
|---|---|
| lint (ESLint) | code quality and syntax |
| secrets (gitleaks) | no credentials or tokens in the history |
| npm audit | known-vulnerable runtime dependencies |
| actionlint | mistakes in workflow files |
| CodeQL | static security analysis |
| dependency review | risky or incompatibly-licensed new dependencies |
| PR title | Conventional Commit format |
| build (macOS) | the app packages, signs and its terminal module works |
| e2e (macOS) | behaviour, against fake cluster data |

## Adding a resource type

Add an entry to `KINDS` in `renderer/app.js` (alias list, columns, `cluster: true` if cluster-scoped; custom resources use the id `plural.group`). If it needs a new kubectl call, add it to the allow-lists in `main.js`, teach `test/fixtures/bin/kubectl` to serve sample objects, and cover it in a suite.

## Style

Plain modern JavaScript, no build step, no framework. Keep functions small and comment the *why*. Follow the surrounding code; ESLint enforces the rest.

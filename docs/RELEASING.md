# How releases work

Releases are automated. You never edit the version number or `CHANGELOG.md` by hand.

## The 30-second version

1. Contributors open PRs whose **title is a [Conventional Commit](https://www.conventionalcommits.org)**: `feat: add pod events tab`, `fix: keep scroll position on refresh`.
2. PRs are **squash-merged** into `master`, so the PR title becomes the commit message.
3. After every merge to `master`, a bot ([release-please](https://github.com/googleapis/release-please)) opens or updates a pull request called **"chore(master): release X.Y.Z"**. It contains the new version number and a changelog assembled from every commit since the last release.
4. When you want to ship, **merge that release PR**. The bot tags `vX.Y.Z` and creates the GitHub Release. The *Release* workflow then runs the tests, builds the macOS app, and attaches `Firedog-X.Y.Z-arm64.dmg`, a `.zip`, checksums and a build attestation to the release.

That's it: merging the release PR *is* the release.

## What decides the version number

While Firedog is below 1.0 (`0.x`):

| Commit type | Example | Version bump |
|---|---|---|
| `fix:`, `perf:` | `fix: crash on empty namespace` | patch: 0.1.0 → 0.1.1 |
| `feat:` | `feat: add port-forward` | minor: 0.1.0 → 0.2.0 |
| breaking change (`feat!:` or a `BREAKING CHANGE:` footer) | `feat!: change settings location` | minor: 0.1.0 → 0.2.0 |
| `docs:`, `refactor:` | `docs: fix typo` | appears in the changelog, no release on its own |
| `chore:`, `ci:`, `test:`, `build:` | `ci: bump actions` | hidden from the changelog, no release on its own |

After 1.0.0, breaking changes bump the major version (edit `bump-minor-pre-major` in `release-please-config.json`).

## What ends up in the changelog

Everything merged to `master` since the previous release, grouped under **Features**, **Bug Fixes**, **Performance**, **Refactoring** and **Documentation**, each linked to its commit. To change which types show up, edit `changelog-sections` in `release-please-config.json`.

## Releasing manually (rare)

* **Re-build the assets of an existing release**: Actions → *Release* → *Run workflow* → enter the tag, e.g. `v0.1.0`.
* **Test the release pipeline without publishing** (for example after bumping an action): Actions → *Release* → *Run workflow* → enter an existing tag and tick **dry_run**. It runs the tests, builds the DMG and attests it, then stops; the built files are attached to the run for 3 days and the GitHub Release is not touched.
* **Force a particular version**: add a commit with the footer `Release-As: 0.3.0`.
* **Emergency without the bot**: bump `package.json` + `CHANGELOG.md` in a PR, merge, then `git tag v0.3.0 && git push origin v0.3.0`. The *Release* workflow builds it. The tag must match `package.json`, or the workflow refuses.

## One-time repository settings

These are already applied to this repository; they are listed in case you fork it:

* Settings → Actions → General → *Workflow permissions*: **Read and write**, and tick **Allow GitHub Actions to create and approve pull requests** (release-please needs it to open the release PR).
* Settings → General → Pull Requests: allow **squash merging** (default message: *Pull request title*).
* Branch protection on `master`: require the CI checks and a pull request.

## About signing

Builds are currently signed ad-hoc, **not** with an Apple Developer ID, and not notarized. macOS therefore shows a one-time Gatekeeper warning on first launch (see the README for the two-click workaround). Notarization needs a paid Apple Developer account; once available, add the certificate and credentials as repository secrets and extend `scripts/package-mac.sh`.

## What and why

<!-- What does this change, and why? Link the issue: "Closes #123". -->

## Checklist

- [ ] PR title follows [Conventional Commits](https://www.conventionalcommits.org) (`feat: …`, `fix: …`, `docs: …`). It becomes the changelog entry.
- [ ] `npm run lint` and `npm test` pass locally
- [ ] New behaviour has a test (`test/e2e/suites/`) using the fake cluster data in `test/fixtures/`
- [ ] No real cluster names, hostnames, account IDs, tokens or secrets in code, tests, screenshots or logs
- [ ] UI change? Screenshots attached (regenerate with `npm run screenshots` if the README images changed)
- [ ] Destructive actions on production-looking clusters still ask for confirmation

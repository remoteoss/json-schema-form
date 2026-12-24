## Legacy v0 (maintenance only)

- `v0/` is legacy JavaScript maintained for bug fixes only. Report new features, unrequested refactors or unintended behavior changes.
- Check that the fix is minimal and covered by v0 tests.
- `v0/` is its own `npm` package (`v0/README.legacy.md`): `v0/package.json` version must end in `-beta.0`, and intentional v0 test changes must update `test/v0-baseline-test-results.json`.

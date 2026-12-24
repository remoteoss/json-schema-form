## Tests

- Apply the `AGENTS.md` conventions.
- Test conditional changes in a root `allOf`, inside a fieldset, and inside group-array `items`.
- Review changed tests for meaningful assertions and placement: validation tests belong in `test/validation/<keyword>.test.ts`, field output tests in `test/fields/` (`array.test.ts` for group-arrays), and `test/modify-schema.test.ts` only for `modifySchema`.
- Use `errorLike` and `mockConsole` / `restoreConsoleAndEnsureItWasNotCalled` from `test/test-utils.ts`.
- Report skipped or focused tests without an issue link, deleted assertions, and fix tests that would still pass without the fix.
- New tests must use `inputType`, not deprecated `field.type`.

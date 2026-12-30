## Spec

- Target: draft 2020-12. Unsupported keywords are the ones skipped in `test/json-schema-test-suite/failed-json-schema-test-suite.json`. Adding support removes their entries.
- Validate the value, never the schema. A contradictory schema gets normal value errors.
- Each `validate*` returns `[]` when its keyword is absent or the value type doesn't apply. `validateSchema` calls them all without guards.
- Test keyword presence with `!== undefined`, so `minLength: 0` and `contains: false` apply.
- Validators never throw. Only invalid JSF input throws, prefixed `[json-schema-form]`.
- Never mutate the caller's `schema` or `initialValues`. Clone first.
- `type` can be an array: gate on `schemaTypeIncludes`, not `schema.type === 'x'`.
- `format` is enforced on purpose (the spec says annotation only).
- `const`, `enum`, `uniqueItems` and option identity use deep equality, not `JSON.stringify`.

## Conditionals

- Hide a field with `then: { properties: { x: false } }`. It gets `isVisible: false`, keeps `default`, and still builds child fields.
- A property set to `true` creates no field and is skipped on merge.
- A `false` in a property map stays `false` when a branch adds constraints. `additionalProperties: false` can still be relaxed.
- Only the node's own `if` and `allOf[*].if` (plus `x-jsf-logic.allOf`) change fields. `anyOf`, `oneOf` and `not` never do.
- Merging a branch (`mergeSchemaBranch`): `required` is unioned, other arrays are replaced, objects merge deeply. Option arrays follow `disallowNewConditionalOptions`.
- Applied `then` / `else` are deleted from the cloned schema.
- A key in `if.properties` but not in `if.required` matches when the value is absent, so the branch fires on an empty form.
- A `type` error on an `if.required` field makes the rule not match.
- Value-based `items` conditionals run per row during validation. `groupArrayFields` exposes resolved fields per item; `fields` remains the shared template.
- `handleValidation` updates `fields` in place.
- Keep `modifySchema` JSDoc and `CODE_REVIEW*.md` updated when changing rules or caveats.

## json-logic

- Root `x-jsf-logic-computedAttrs` doesn't walk `items`. Item-local computed values resolve per row in `groupArrayFields`.
- `null` and `undefined` become `NaN`.
- Custom operators go into one global registry. Add and remove them around every entry point.
- Ensure custom operators never leak across calls or when an error is thrown.

## Errors

- Error text and the `formErrors` shape are public API. Consumers' E2E tests assert them.
- A valid form has no `formErrors` key at all.
- A new `validation` name needs a message in `src/errors/messages.ts`.
- Report unintended error wording or `formErrors` shape changes.

## Legacy

v1 keeps these v0 behaviors on purpose, because production forms depend on them. "Fixing" one needs an opt-in option.

- `legacyOptions.treatNullAsUndefined`: `null` counts as missing. `legacyOptions.allowForbiddenValues`: values under `false` schemas pass. Both are off by default.
- `required` treats an empty array or object as missing.
- `value` is a fallback for `const`.
- `inputType: 'file'` skips `type` validation. `maxFileSize` is in KB. `accept` passes if any file matches.
- `minDate` / `maxDate` use `yyyy-MM-dd`.
- Every schema key is copied onto the field except those in `excludedSchemaProps`. Extend that list; don't add per-key `if`s.
- `field.type` is a deprecated alias of `inputType`. New logic and tests use `inputType`.
- Options come from the first of `oneOf`, `items.anyOf`, `anyOf`, `enum`. `const: null` options are dropped. They're cached module-wide, so treat them as read-only.
- Never mutate cached option arrays or objects.
- Defaults come from the base `properties` tree only, not from `allOf` or branches.

## v1 TypeScript conventions

- Fix root causes with no workarounds that hide symptoms and no special cases for one field type (such as group-array) in shared logic.
- Use `unknown` and narrow it, never `any`; every `as` cast needs a type guard or a short comment explaining why it is safe.
- Encode invariants in types (`JsfObjectSchema`, `NonBooleanJsfSchema`) instead of redundant runtime checks.
- Curly braces are required on all control blocks.
- Behavior changes must ship behind an opt-in option with a one-time deprecation warning naming the exact option to set and a `MIGRATING.md` entry; legacy switches belong under `legacyOptions` and are named for what they do, not a version.
- Every fix or feature ships with a test where the bug lives (`test/validation/<keyword>.test.ts` for validation, `test/fields/` for field output with `array.test.ts` for group-arrays, `test/modify-schema.test.ts` only for `modifySchema`), and conditional changes must be tested in a root `allOf`, inside a fieldset, and inside group-array `items`.

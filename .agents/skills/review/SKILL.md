---
name: review
description: Review json-schema-form changes against the JSON Schema spec and JSF. Use when writing code or reviewing a PR.
---

# Review JSON Schema changes

## Steps

1. **Load context.** For a PR: its description, diff and every review thread, resolved ones included. For local work: the diff against `main`. Read each changed file in full, not just the hunks.
2. **Check every rule below** against the changed code. Flag older code only when the diff makes it worse or newly relevant.
3. **Report** the findings (format in [Report](#report)).
4. **Self-review of your own changes:** fix all findings. **Reviewing someone else's PR:** post them only when the person says so (see [Posting](#posting)).

Done when every rule has been checked against the diff and every finding has a `file:line`.

## Rules

The repository's `CODE_REVIEW.md` and `CODE_REVIEW.*.md` files are the single source of truth for all review rules. Always read the root `CODE_REVIEW.md` plus every `CODE_REVIEW*.md` file matching the changed paths (including scoped `paths:` headers).

## Report

Number the findings. Each has `file:line`, the rule, and a schema plus value that breaks.

```
**Critical / High** (must fix before merge)
**Medium** (fix or justify)
**Low / style**
**Passed** (areas checked, no issues)
```

Bugs and regressions are never Low. A clean diff gets a short "no issues".

## Posting

- Default to Critical, High and Medium; nitpicks only on request.
- Comment inline on the changed line, or reply in an existing thread (re-open it if resolved). Never at the PR's top level.
- Use [conventional comments](https://conventionalcomments.org/): `issue (blocking):` for Critical / High, `issue:`, `suggestion:`, `question:` when unsure of intent, `nitpick:`, `praise:`.
- End every comment with `[by <AI tool>]`, e.g. `[by Claude]`.

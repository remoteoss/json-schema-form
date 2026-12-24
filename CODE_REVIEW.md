---
targets:
  ocr:
    merge_system_rule: true
    include:
      - "**/*.test.ts"
      - "**/*.test.js"
      - "**/*.md"
      - ".opencodereview/**"
    exclude:
      - "**/node_modules/**"
      - "**/dist/**"
      - "**/coverage/**"
      - "pnpm-lock.yaml"
      - "v0/package-lock.json"
      - "json-schema-test-suite/**"
      - "test/v0-baseline-test-results.json"
      - "CHANGELOG.md"
---

## General review rules

- Review changed or added code only. Flag older code only when the diff makes it worse or newly relevant.
- When several findings share one root cause, report them as one comment.
- This is a public repository (`remoteoss/json-schema-form`): flag any internal issue IDs, internal URLs, internal hostnames, internal repository names, local filesystem paths, or company-internal terminology in code, comments, tests, configuration, workflows, or documentation.

## Comments

Most code needs no comment. Flag comments that shouldn't be there;
- Inline comments say *why*, not *what* the code already says.
- JSDoc on exported symbols describes behavior the caller sees, not internal mechanism.
- A comment deleted while its subject still exists, should have been updated instead.

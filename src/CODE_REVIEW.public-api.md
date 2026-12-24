---
paths:
  - "index.ts"
  - "form.ts"
  - "modify-schema.ts"
  - "field/type.ts"
  - "types.ts"
  - "validation/schema.ts"
---

## Public API surface

This package is consumed by external users and downstream form applications (`src/index.ts` and the functions and types it re-exports from `src/form.ts`, `src/modify-schema.ts` as `modify`, `src/field/type.ts`, `src/types.ts`, and `src/validation/schema.ts`), so prefer additive changes.
- Report any removed or renamed export, or any breaking change to function signatures, parameter or return shapes, exported types, or option defaults.
- Behavior changes must ship behind an opt-in option with a one-time deprecation warning naming the exact option to set and a `MIGRATING.md` entry; legacy switches belong under `legacyOptions` and are named for what they do, not a version.

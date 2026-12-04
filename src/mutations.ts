import type { Field } from './field/type'
import type { CreateHeadlessFormOptions } from './form'
import type { JsfObjectSchema, JsfSchema, JsonLogicContext, NonBooleanJsfSchema, ObjectValue, SchemaValue } from './types'
import { buildFieldSchema } from './field/schema'
import { mergeFieldProperties, mergeSchemaBranch } from './utils'
import { evaluateIfCondition } from './validation/conditions'
import { applyComputedAttrsToSchema, getJsonLogicContextFromSchema } from './validation/json-logic'
import { isMissingForRequired, validateSchema } from './validation/schema'
import { isObjectValue, safeDeepClone } from './validation/util'

/**
 * Creates a new version of the schema with all the computed attrs applied, as well as the
 * final version of each property (taking into account conditional rules)
 * @param params - The parameters for the function
 * @param params.schema - The original schema
 * @param params.values - The current form values
 * @param params.options - Validation options
 * @returns The new schema
 */
export function calculateFinalSchema({
  schema,
  values,
  options = {},
}: {
  schema: JsfObjectSchema
  values: SchemaValue
  options?: CreateHeadlessFormOptions
}): JsfObjectSchema {
  const jsonLogicContext = schema['x-jsf-logic'] ? getJsonLogicContextFromSchema(schema['x-jsf-logic'], values) : undefined
  const schemaCopy = safeDeepClone(schema)

  applySchemaRules(schemaCopy, values, options, jsonLogicContext)

  if (jsonLogicContext?.schema.computedValues) {
    applyComputedAttrsToSchema(schemaCopy, jsonLogicContext.schema.computedValues, values)
    // If we had computed values applied to the schema,
    // we need to re-apply the schema rules to update the fields
    applySchemaRules(schemaCopy, values, options, jsonLogicContext)
  }

  return schemaCopy
}

/**
 * A value the form holds for a field that the schema hides (sets to `false`) for the current values.
 */
export interface HiddenValue {
  path: string[]
  value: SchemaValue
}

/**
 * The schema as the user sees it, worked out from the values of visible fields only.
 */
export interface VisibleFormState {
  /** The final schema (see `calculateFinalSchema`) for `values`. */
  schema: JsfObjectSchema
  /** The given values without the values of hidden fields. A new object: the given one is never changed. */
  values: SchemaValue
  /** The values left out of `values`, with their path. */
  hiddenValues: HiddenValue[]
}

let hasWarnedAboutHiddenFieldValues = false
let hasWarnedAboutUnsettledVisibility = false

function hiddenPathsForMessage(hiddenValues: HiddenValue[]): string {
  return JSON.stringify(hiddenValues.map(({ path }) => path.join('.')))
}

function warnAboutHiddenFieldValues(hiddenValues: HiddenValue[]): void {
  // An empty fieldset value ({} from the defaults) changes nothing, so it isn't worth a warning.
  const filledHiddenValues = hiddenValues.filter(({ value }) => !isMissingForRequired(value))
  if (!hasWarnedAboutHiddenFieldValues && filledHiddenValues.length > 0) {
    hasWarnedAboutHiddenFieldValues = true
    console.warn(
      `[json-schema-form] Hidden fields have values: ${hiddenPathsForMessage(filledHiddenValues)}. `
      + 'Conditions and validation still read them, so they can change what other fields require. '
      + 'This is deprecated and will change in the next major version. '
      + 'Set `ignoreHiddenFieldValues: true` to opt into the new behavior now.',
    )
  }
}

function warnAboutUnsettledVisibility(hiddenValues: HiddenValue[]): void {
  if (!hasWarnedAboutUnsettledVisibility) {
    hasWarnedAboutUnsettledVisibility = true
    console.warn(
      `[json-schema-form] The fields the schema hides never settle once hidden values are ignored (around ${hiddenPathsForMessage(hiddenValues)}). `
      + 'The form is validated with every value, as without `ignoreHiddenFieldValues`. Check the schema for fields that hide each other.',
    )
  }
}

/**
 * Lists the values held for fields that `schema` sets to `false`. A hidden object field is listed
 * as a whole. Array items aren't walked: their conditionals run per row during validation, still
 * with the row's hidden values, and per-row visibility isn't supported.
 */
function collectHiddenValues(schema: JsfObjectSchema, values: SchemaValue, path: string[] = []): HiddenValue[] {
  if (!isObjectValue(values) || !schema.properties) {
    return []
  }

  const hiddenValues: HiddenValue[] = []
  for (const [key, property] of Object.entries(schema.properties)) {
    const value = values[key]
    if (!Object.hasOwn(values, key) || value === undefined) {
      continue
    }
    if (property === false) {
      hiddenValues.push({ path: [...path, key], value })
    }
    else if (typeof property === 'object' && property.properties) {
      // An object property with `properties` is an object schema (a fieldset).
      hiddenValues.push(...collectHiddenValues(property as JsfObjectSchema, value, [...path, key]))
    }
  }
  return hiddenValues
}

/**
 * Returns a copy of `values` without the given paths. Only the objects on the way to a removed
 * path are copied; other values (files, arrays) are kept as they are.
 */
function withoutValuesAt(values: SchemaValue, paths: string[][]): SchemaValue {
  if (paths.length === 0 || !isObjectValue(values)) {
    return values
  }

  const result: ObjectValue = { ...values }
  const nestedPaths = new Map<string, string[][]>()
  for (const [key, ...rest] of paths) {
    if (rest.length === 0) {
      delete result[key]
    }
    else {
      nestedPaths.set(key, [...(nestedPaths.get(key) ?? []), rest])
    }
  }
  for (const [key, rest] of nestedPaths) {
    if (Object.hasOwn(result, key)) {
      result[key] = withoutValuesAt(result[key], rest)
    }
  }
  return result
}

function countObjectValues(values: SchemaValue): number {
  if (!isObjectValue(values)) {
    return 0
  }
  return Object.values(values).reduce<number>((count, value) => count + 1 + countObjectValues(value), 0)
}

function hiddenPathsKey(hiddenValues: HiddenValue[]): string {
  return JSON.stringify(hiddenValues.map(({ path }) => JSON.stringify(path)).sort())
}

/**
 * Works out the final schema from the values of the fields it shows, so that a value left in a
 * hidden field doesn't change the other fields (making one required, say).
 *
 * Without `options.ignoreHiddenFieldValues`, this is `calculateFinalSchema` with every value,
 * and `hiddenValues` is empty (a one-time deprecation warning is logged when hidden fields have values).
 *
 * With it, hidden values are dropped and the schema is worked out again, until the fields it hides
 * stop changing: dropping one hidden value can hide or show other fields. A schema whose visibility
 * never settles (two fields that hide each other, say) gets the result with every value, as without
 * the option.
 */
export function calculateVisibleState({
  schema,
  values,
  options = {},
}: {
  schema: JsfObjectSchema
  values: SchemaValue
  options?: CreateHeadlessFormOptions
}): VisibleFormState {
  const schemaWithAllValues = calculateFinalSchema({ schema, values, options })
  const resultWithAllValues = { schema: schemaWithAllValues, values, hiddenValues: [] }
  let hiddenValues = collectHiddenValues(schemaWithAllValues, values)

  if (hiddenValues.length === 0) {
    return resultWithAllValues
  }

  if (!options.ignoreHiddenFieldValues) {
    warnAboutHiddenFieldValues(hiddenValues)
    return resultWithAllValues
  }

  // Each pass drops the values the previous pass found hidden. Once a set of hidden paths comes
  // back, the passes are going round in a loop. The cap bounds the work on very large forms.
  const seenHiddenPaths = new Set([hiddenPathsKey(hiddenValues)])
  const maxPasses = countObjectValues(values) + 1
  for (let pass = 0; pass < maxPasses; pass++) {
    const visibleValues = withoutValuesAt(values, hiddenValues.map(({ path }) => path))
    const visibleSchema = calculateFinalSchema({ schema, values: visibleValues, options })
    const nextHiddenValues = collectHiddenValues(visibleSchema, values)
    const nextKey = hiddenPathsKey(nextHiddenValues)

    if (nextKey === hiddenPathsKey(hiddenValues)) {
      return { schema: visibleSchema, values: visibleValues, hiddenValues }
    }
    if (seenHiddenPaths.has(nextKey)) {
      break
    }
    seenHiddenPaths.add(nextKey)
    hiddenValues = nextHiddenValues
  }

  warnAboutUnsettledVisibility(hiddenValues)
  return resultWithAllValues
}

/**
 * Evaluates the conditional rules for a field
 * @param values - The current field values
 * @param schema - The JSON schema definition
 * @param rule - Schema identifying the conditional rule
 * @param options - Validation options
 * @returns An object containing the rule and whether it matches
 */
function evaluateConditional(
  values: ObjectValue,
  schema: JsfObjectSchema,
  rule: NonBooleanJsfSchema,
  options: CreateHeadlessFormOptions = {},
  jsonLogicContext: JsonLogicContext | undefined,
) {
  // At this point, we know that the rule has an if property
  const conditionIsTrue = evaluateIfCondition(values, rule.if!, options.legacyOptions ?? {}, jsonLogicContext)

  // Prevent fields from being shown when required fields have type errors
  let hasTypeErrors = false
  if (conditionIsTrue && rule.if?.required) {
    const requiredFields = rule.if.required
    hasTypeErrors = requiredFields.some((fieldName) => {
      if (!schema.properties || !schema.properties[fieldName]) {
        return false
      }
      const fieldSchema = schema.properties[fieldName]
      const fieldValue = values[fieldName]
      const fieldErrors = validateSchema(fieldValue, fieldSchema, options.legacyOptions ?? {}, [], jsonLogicContext)
      return fieldErrors.some(error => error.validation === 'type')
    })
  }

  return { rule, matches: conditionIsTrue && !hasTypeErrors }
}

/**
 * Checks whether a conditional rule should be pre-applied to the schema
 * @param ifNode - The rule's `if` schema
 * @param constantIfsOnly - When true, only constant (boolean) conditionals qualify
 * @returns Whether the rule should be processed
 */
function shouldProcessRule(ifNode: JsfSchema | undefined, constantIfsOnly: boolean): boolean {
  return typeof ifNode !== 'undefined' && (!constantIfsOnly || typeof ifNode === 'boolean')
}

/**
 * Applies JSON Schema conditional rules to determine updated field properties
 * @param schema - The JSON schema containing the rules
 * @param values - The current form values
 * @param options - Validation options
 * @param jsonLogicContext - JSON Logic context
 */
function applySchemaRules(
  schema: JsfObjectSchema,
  values: SchemaValue = {},
  options: CreateHeadlessFormOptions = {},
  jsonLogicContext: JsonLogicContext | undefined,
  constantIfsOnly: boolean = false,
) {
  if (!isObjectValue(values)) {
    return
  }

  const conditionalRules: { rule: NonBooleanJsfSchema, matches: boolean }[] = []

  // If the schema has an if property, evaluate it and add it to the conditional rules array
  if (shouldProcessRule(schema.if, constantIfsOnly)) {
    conditionalRules.push(evaluateConditional(values, schema, schema, options, jsonLogicContext))
  }

  // If the schema has an allOf property, evaluate each rule and add it to the conditional rules array
  const allOf = schema.allOf ?? []
  const jsonLogicAllOf = schema['x-jsf-logic']?.allOf ?? [];

  [...allOf, ...jsonLogicAllOf].filter((rule: JsfSchema) => shouldProcessRule(rule.if, constantIfsOnly)).forEach((rule) => {
    const result = evaluateConditional(values, schema, rule, options, jsonLogicContext)
    conditionalRules.push(result)
  })

  // Process the conditional rules
  for (const { rule, matches } of conditionalRules) {
    // If the rule matches, process the then branch
    if (matches && rule.then) {
      processBranch(schema, values, rule.then, options, jsonLogicContext, constantIfsOnly)
      // Delete the then branch to avoid processing it again when validating the schema
      delete rule.then
    }
    // If the rule doesn't match, process the else branch
    else if (!matches && rule.else) {
      processBranch(schema, values, rule.else, options, jsonLogicContext, constantIfsOnly)
      // Delete the else branch to avoid processing it again when validating the schema
      delete rule.else
    }
  }

  if (schema.properties) {
    for (const [key, property] of Object.entries(schema.properties)) {
      if (typeof property === 'object') {
        const propertySchema = property as JsfObjectSchema
        if (propertySchema.type === 'object') {
          applySchemaRules(propertySchema, values[key] as ObjectValue, options, jsonLogicContext, constantIfsOnly)
        }
        if (propertySchema.items) {
          /*
          * An array property has one shared `items` schema but many row values, so a
          * value-dependent then/else branch cannot be baked into the schema — it would
          * be wrong for any row where the condition evaluates differently. The previous
          * workaround evaluated every rule against an empty object, which permanently
          * merged (and deleted) whichever branch matched `{}`; rules with an `else` or
          * a negated `if` were then wrong for every row and for validation too.
          *
          * Only constant conditionals (`if: true` / `if: false`) are pre-applied here —
          * their branch is the same for every row, so baking them is safe and keeps
          * schema-driven visibility inside items working. Value-dependent rules are
          * left intact so `validateSchema` (via `validateCondition`) evaluates them per
          * item with the row's actual value. Per-row FIELD mutations (visibility /
          * required flags) remain unsupported for group-array items.
          */
          applySchemaRules(propertySchema.items as JsfObjectSchema, {}, options, jsonLogicContext, true)
        }
      }
    }
  }
}

/**
 * Processes a branch of a conditional rule, updating the properties of fields based on the branch's schema
 * @param schema - The JSON schema containing the rules
 * @param values - The current form values
 * @param branch - The branch (schema representing and then/else) to process
 * @param options - Validation options
 * @param jsonLogicContext - JSON Logic context
 * @param constantIfsOnly - When true, only constant (boolean) conditionals are pre-applied
 */
function processBranch(schema: JsfObjectSchema, values: SchemaValue, branch: JsfSchema, options: CreateHeadlessFormOptions = {}, jsonLogicContext: JsonLogicContext | undefined, constantIfsOnly: boolean = false) {
  const branchSchema = branch as JsfObjectSchema

  applySchemaRules(branchSchema, values, options, jsonLogicContext, constantIfsOnly)
  mergeSchemaBranch(schema, branchSchema, options)
}

/**
 * Updates fields (in place) based on a schema, recursively if needed
 * @param fields - The fields array to mutate
 * @param schema - The schema to use for updating fields
 */
export function updateFieldProperties(fields: Field[], schema: JsfObjectSchema, originalSchema: JsfSchema): void {
  // Get new fields from schema
  const newFields = buildFieldSchema({
    schema,
    name: 'root',
    required: true,
    originalSchema,
    strictInputType: false,
  })?.fields || []

  // cycle through the original fields and merge the new fields with the original fields
  for (const field of fields) {
    const newField = newFields.find(f => f.name === field.name)

    if (newField) {
      // Properties might have been removed with the most recent schema (due to most recent form values)
      // so we need to remove them from the original field
      removeNonExistentProperties(field, newField)
      mergeFieldProperties(field, newField)

      const fieldSchema = schema.properties?.[field.name]
      const originalFieldSchema = originalSchema.properties?.[field.name]

      if (fieldSchema && typeof fieldSchema === 'object') {
        if (field.fields && fieldSchema.type === 'object') {
          updateFieldProperties(field.fields, fieldSchema as JsfObjectSchema, originalFieldSchema as JsfObjectSchema)
        }
      }
    }
  }
}

/**
 * Recursively removes properties that don't exist in newObj
 * @param obj - The object to remove properties from
 * @param newObj - The object to compare with
 */
function removeNonExistentProperties(obj: Field, newObj: Field) {
  for (const [key] of Object.entries(obj)) {
    if (!newObj[key]) {
      delete obj[key]
    }
    else if (obj[key] && typeof obj[key] === 'object' && !Array.isArray(obj[key])
      && newObj[key] && typeof newObj[key] === 'object' && !Array.isArray(newObj[key])) {
      // Recursively process nested objects
      removeNonExistentProperties(obj[key] as Field, newObj[key] as Field)
    }
  }
}

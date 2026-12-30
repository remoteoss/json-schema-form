import type { Field } from './field/type'
import type { CreateHeadlessFormOptions } from './form'
import type { JsfObjectSchema, JsfSchema, JsonLogicContext, NonBooleanJsfSchema, ObjectValue, SchemaValue } from './types'
import { buildArrayItemFields, buildFieldSchema } from './field/schema'
import { mergeFieldProperties, mergeSchemaBranch } from './utils'
import { evaluateIfCondition } from './validation/conditions'
import { applyComputedAttrsToSchema, getJsonLogicContextFromSchema } from './validation/json-logic'
import { schemaTypeIncludes, validateSchema } from './validation/schema'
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
 * Evaluates the conditional rules for a field
 * @param values - The current field values
 * @param schema - The JSON schema definition
 * @param rule - Schema identifying the conditional rule
 * @param options - Validation options
 * @returns An object containing the rule and whether it matches
 */
function evaluateConditional(
  values: ObjectValue,
  schema: NonBooleanJsfSchema,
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
  schema: NonBooleanJsfSchema,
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
      if (typeof property === 'object' && property !== null) {
        const propertySchema = property
        if (propertySchema.properties && schemaTypeIncludes(propertySchema, 'object')) {
          applySchemaRules(propertySchema, values[key], options, jsonLogicContext, constantIfsOnly)
        }
        if (typeof propertySchema.items === 'object' && propertySchema.items !== null) {
          // Only constant branches belong in the shared item template. Value-dependent
          // rules stay intact for per-row validation; `groupArrayFields` holds each
          // row's resolved field state separately.
          applySchemaRules(propertySchema.items, {}, options, jsonLogicContext, true)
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
function processBranch(schema: NonBooleanJsfSchema, values: SchemaValue, branch: JsfSchema, options: CreateHeadlessFormOptions = {}, jsonLogicContext: JsonLogicContext | undefined, constantIfsOnly: boolean = false) {
  if (typeof branch !== 'object' || branch === null) {
    return
  }
  const branchSchema = branch

  applySchemaRules(branchSchema, values, options, jsonLogicContext, constantIfsOnly)
  mergeSchemaBranch(schema, branchSchema, options)
}

/**
 * Updates fields (in place) based on a schema, recursively if needed
 * @param fields - The fields array to mutate
 * @param schema - The schema to use for updating fields
 */
export function updateFieldProperties(fields: Field[], schema: NonBooleanJsfSchema, originalSchema: JsfSchema): void {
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
        if (field.fields && fieldSchema.properties && schemaTypeIncludes(fieldSchema, 'object')) {
          updateFieldProperties(field.fields, fieldSchema, originalFieldSchema || fieldSchema)
        }
      }
    }
  }
}

/** Refreshes per-item field definitions without changing the shared array field template. */
export function populateGroupArrayFields({
  fields,
  schema,
  originalSchema,
  values,
  options = {},
  jsonLogicContext,
  strictInputType,
  parentHidden = false,
}: {
  fields: Field[]
  schema: JsfSchema
  originalSchema: JsfSchema
  values: SchemaValue
  options?: CreateHeadlessFormOptions
  jsonLogicContext?: JsonLogicContext
  strictInputType?: boolean
  parentHidden?: boolean
}): void {
  for (const field of fields) {
    const propertySchema = typeof schema === 'object' && schema !== null ? schema.properties?.[field.name] : undefined
    const originalPropertySchema = typeof originalSchema === 'object' && originalSchema !== null ? originalSchema.properties?.[field.name] : undefined
    const isHidden = parentHidden || !field.isVisible || propertySchema === false
    // Hidden containers still have child templates, recovered from the original schema.
    const fieldSchema = typeof propertySchema === 'object' && propertySchema !== null ? propertySchema : originalPropertySchema
    if (!field.fields || typeof fieldSchema !== 'object' || fieldSchema === null) {
      continue
    }

    const fieldValue = isObjectValue(values) ? values[field.name] : undefined
    if (fieldSchema.properties) {
      populateGroupArrayFields({ fields: field.fields, schema: fieldSchema, originalSchema: originalPropertySchema ?? fieldSchema, values: fieldValue, options, jsonLogicContext, strictInputType, parentHidden: isHidden })
    }
    else if (!field.options && fieldSchema.items !== undefined) {
      if (isHidden || !Array.isArray(fieldValue)) {
        field.groupArrayFields = []
        continue
      }

      const rowFieldsList: Field[][] = []
      for (let i = 0; i < fieldValue.length; i++) {
        const rowValue = fieldValue[i]
        const itemSchema = fieldSchema.items
        if (typeof itemSchema !== 'object' || itemSchema === null) {
          rowFieldsList.push([])
          continue
        }
        const originalItemSchema = (typeof originalPropertySchema === 'object' && originalPropertySchema !== null && originalPropertySchema.items) || itemSchema
        const rowSchemaCopy = safeDeepClone(itemSchema)
        const itemLogic = rowSchemaCopy['x-jsf-logic']
        const rowJsonLogicContext = jsonLogicContext ?? (itemLogic ? getJsonLogicContextFromSchema(itemLogic, rowValue) : undefined)
        if (rowSchemaCopy.properties && schemaTypeIncludes(rowSchemaCopy, 'object') && isObjectValue(rowValue)) {
          applySchemaRules(rowSchemaCopy, rowValue, options, rowJsonLogicContext, false)
          if (itemLogic?.computedValues) {
            // The computed-attribute walker only uses properties; nullable and typeless objects are safe too.
            applyComputedAttrsToSchema(rowSchemaCopy as JsfObjectSchema, itemLogic.computedValues, rowValue)
            applySchemaRules(rowSchemaCopy, rowValue, options, rowJsonLogicContext, false)
          }
        }
        const rowFields = buildArrayItemFields(rowSchemaCopy, originalItemSchema, strictInputType)
        populateGroupArrayFields({ fields: rowFields, schema: rowSchemaCopy, originalSchema: originalItemSchema, values: rowValue, options, jsonLogicContext: rowJsonLogicContext, strictInputType })
        rowFieldsList.push(rowFields)
      }
      field.groupArrayFields = rowFieldsList
    }
  }
}

/**
 * Recursively removes properties that don't exist in newObj
 * @param obj - The object to remove properties from
 * @param newObj - The object to compare with
 */
function removeNonExistentProperties(obj: Field, newObj: Field) {
  if (obj === newObj) {
    return
  }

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

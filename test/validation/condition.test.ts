import type { JsfObjectSchema, NonBooleanJsfSchema } from '../../src/types'
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { createHeadlessForm } from '../../src'
import { calculateVisibleState } from '../../src/mutations'
import { getField } from '../../src/utils'
import { evaluateIfCondition } from '../../src/validation/conditions'
import { mockConsole } from '../test-utils'

describe('condition validators', () => {
  describe('evaluateIfCondition', () => {
    describe('boolean conditions', () => {
      it('should return true for boolean true condition', () => {
        const result = evaluateIfCondition('any-value', true, {}, undefined)
        expect(result).toBe(true)
      })

      it('should return false for boolean false condition', () => {
        const result = evaluateIfCondition('any-value', false, {}, undefined)
        expect(result).toBe(false)
      })

      it('should ignore `allowForbiddenValues` option for boolean conditions', () => {
        // With allowForbiddenValues: true, boolean false should still return false
        let result = evaluateIfCondition('any-value', false, { allowForbiddenValues: true }, undefined)
        expect(result).toBe(false)

        result = evaluateIfCondition('any-value', true, { allowForbiddenValues: true }, undefined)
        expect(result).toBe(true)
      })

      it('takes into account `allowForbiddenValues` for non-boolean conditions', () => {
        let result = evaluateIfCondition({ foo: 'bar' }, { properties: { foo: false } }, { allowForbiddenValues: false }, undefined)
        expect(result).toBe(false)

        result = evaluateIfCondition({ foo: 'bar' }, { properties: { foo: false } }, { allowForbiddenValues: true }, undefined)
        expect(result).toBe(true)
      })
    })
  })
})

describe('ignoreHiddenFieldValues', () => {
  const yesNo: NonBooleanJsfSchema = { type: 'string', enum: ['yes', 'no'] }

  // Carryover details are required when carry forward is "yes", and both fields are hidden
  // when the time off is unlimited.
  const timeOffSchema: JsfObjectSchema = {
    type: 'object',
    properties: {
      pto_type: { type: 'string', enum: ['fixed', 'unlimited'] },
      carry_forward: yesNo,
      carryover_details: { type: 'string' },
    },
    required: ['pto_type'],
    allOf: [
      {
        if: { properties: { carry_forward: { const: 'yes' } }, required: ['carry_forward'] },
        then: { required: ['carryover_details'] },
        else: { properties: { carryover_details: false } },
      },
      {
        if: { properties: { pto_type: { const: 'unlimited' } }, required: ['pto_type'] },
        then: { properties: { carry_forward: false, carryover_details: false } },
      },
    ],
  }

  const legacyOptions = { allowForbiddenValues: true }

  beforeEach(mockConsole)
  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('a value left in a hidden field', () => {
    const leftoverValues = { pto_type: 'unlimited', carry_forward: 'yes' }

    it('makes a hidden field required when the option is off (legacy behavior)', () => {
      const form = createHeadlessForm(timeOffSchema, { legacyOptions })

      expect(form.handleValidation(leftoverValues).formErrors).toEqual({ carryover_details: 'Required field' })
      expect(getField(form.fields, 'carryover_details')?.isVisible).toBe(false)
    })

    it('is ignored by conditions when the option is on', () => {
      const form = createHeadlessForm(timeOffSchema, { legacyOptions, ignoreHiddenFieldValues: true })

      expect(form.handleValidation(leftoverValues).formErrors).toBeUndefined()
      expect(getField(form.fields, 'carry_forward')?.isVisible).toBe(false)
      expect(getField(form.fields, 'carryover_details')?.isVisible).toBe(false)
      expect(getField(form.fields, 'carryover_details')?.required).toBe(false)
    })

    it('is ignored when it comes from the initial values', () => {
      const form = createHeadlessForm(timeOffSchema, {
        legacyOptions,
        ignoreHiddenFieldValues: true,
        initialValues: leftoverValues,
      })

      expect(getField(form.fields, 'carryover_details')?.isVisible).toBe(false)
      expect(getField(form.fields, 'carryover_details')?.required).toBe(false)
    })

    it('still drives conditions once its field is visible again', () => {
      const form = createHeadlessForm(timeOffSchema, { legacyOptions, ignoreHiddenFieldValues: true })

      expect(form.handleValidation({ pto_type: 'fixed', carry_forward: 'yes' }).formErrors).toEqual({ carryover_details: 'Required field' })
      expect(getField(form.fields, 'carryover_details')?.isVisible).toBe(true)
    })

    it('still gets a forbidden error without allowForbiddenValues', () => {
      const form = createHeadlessForm(timeOffSchema, { ignoreHiddenFieldValues: true })

      expect(form.handleValidation(leftoverValues).formErrors).toEqual({ carry_forward: 'Not allowed' })

      const formTreatingNullAsUndefined = createHeadlessForm(timeOffSchema, { ignoreHiddenFieldValues: true, legacyOptions: { treatNullAsUndefined: true } })
      expect(formTreatingNullAsUndefined.handleValidation({ pto_type: 'unlimited', carry_forward: null }).formErrors).toBeUndefined()
    })

    it('still meets a required rule on its own field', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: { kind: { type: 'string' }, details: { type: 'string' } },
        required: ['details'],
        allOf: [{ if: { properties: { kind: { const: 'none' } }, required: ['kind'] }, then: { properties: { details: false } } }],
      }
      const form = createHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true })

      expect(form.handleValidation({ kind: 'none', details: 'kept' }).formErrors).toBeUndefined()
      expect(form.handleValidation({ kind: 'none' }).formErrors).toEqual({ details: 'Required field' })
    })

    it('is ignored when it comes from a default', () => {
      const schemaWithDefaults: JsfObjectSchema = {
        ...timeOffSchema,
        properties: {
          ...timeOffSchema.properties,
          pto_type: { type: 'string', enum: ['fixed', 'unlimited'], default: 'unlimited' },
          carry_forward: { ...yesNo, default: 'yes' },
        },
      }

      const legacyForm = createHeadlessForm(schemaWithDefaults, { legacyOptions })
      expect(getField(legacyForm.fields, 'carryover_details')?.required).toBe(true)

      const form = createHeadlessForm(schemaWithDefaults, { legacyOptions, ignoreHiddenFieldValues: true })
      expect(getField(form.fields, 'carryover_details')?.isVisible).toBe(false)
      expect(getField(form.fields, 'carryover_details')?.required).toBe(false)
    })

    it('counts as never filled in for a rule that matches an absent value', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: { pto_type: { type: 'string' }, carry_forward: yesNo, no_carry_reason: { type: 'string' } },
        allOf: [
          // No `required` in the `if`, so it matches when carry_forward has no value.
          { if: { properties: { carry_forward: { const: 'no' } } }, then: { required: ['no_carry_reason'] } },
          { if: { properties: { pto_type: { const: 'unlimited' } }, required: ['pto_type'] }, then: { properties: { carry_forward: false } } },
        ],
      }
      const form = createHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true })

      expect(form.handleValidation({ pto_type: 'unlimited', carry_forward: 'yes' }).formErrors).toEqual({ no_carry_reason: 'Required field' })
    })

    it('logs a one-time deprecation warning when the option is off', async () => {
      jest.resetModules()
      const { createHeadlessForm: freshCreateHeadlessForm } = await import('../../src')
      const form = freshCreateHeadlessForm(timeOffSchema, { legacyOptions })
      form.handleValidation(leftoverValues)
      form.handleValidation(leftoverValues)

      expect(console.warn).toHaveBeenCalledTimes(1)
      expect((console.warn as jest.Mock).mock.calls[0][0]).toEqual(
        '[json-schema-form] Hidden fields have values: ["carry_forward"]. Conditions and validation still read them, so they can change what other fields require. '
        + 'This is deprecated and will change in the next major version. Set `ignoreHiddenFieldValues: true` to opt into the new behavior now.',
      )
    })
  })

  it('validates in one pass when no hidden field has a value', () => {
    const values = { pto_type: 'fixed', carry_forward: 'no' }
    const state = calculateVisibleState({ schema: timeOffSchema, values, options: { ignoreHiddenFieldValues: true } })

    expect(state.values).toBe(values)
    expect(state.hiddenValues).toEqual([])
    expect(console.warn).not.toHaveBeenCalled()
  })

  it('shows a field again when the hidden value that hid it is dropped', () => {
    const schema: JsfObjectSchema = {
      type: 'object',
      properties: { policy: { type: 'string' }, extra: { type: 'string' }, note: { type: 'string' } },
      allOf: [
        { if: { properties: { policy: { const: 'off' } }, required: ['policy'] }, then: { properties: { extra: false } } },
        {
          if: { properties: { extra: { const: 'yes' } }, required: ['extra'] },
          then: { properties: { note: false } },
          else: { required: ['note'] },
        },
      ],
    }
    const form = createHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true })

    expect(form.handleValidation({ policy: 'off', extra: 'yes', note: 'Kept' }).formErrors).toBeUndefined()
    expect(getField(form.fields, 'extra')?.isVisible).toBe(false)
    expect(getField(form.fields, 'note')?.isVisible).toBe(true)

    expect(form.handleValidation({ policy: 'off', extra: 'yes' }).formErrors).toEqual({ note: 'Required field' })
  })

  it('settles a chain of hidden fields that needs a pass per field', () => {
    const schema: JsfObjectSchema = {
      type: 'object',
      properties: Object.fromEntries([0, 1, 2, 3, 4].map(step => [`step_${step}`, { type: 'string' }])),
      allOf: [
        { if: { properties: { step_0: { const: 'off' } }, required: ['step_0'] }, then: { properties: { step_1: false } } },
        ...[1, 2, 3].map(step => ({
          if: { properties: { [`step_${step}`]: { const: 'yes' } }, required: [`step_${step}`] },
          then: { properties: { [`step_${step + 1}`]: false } },
        })),
      ],
    }
    const form = createHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true })

    // step_1 is hidden, so its "yes" no longer hides step_2, whose "yes" no longer hides step_3, and so on.
    form.handleValidation({ step_0: 'off', step_1: 'yes', step_2: 'yes', step_3: 'yes', step_4: 'yes' })

    expect(getField(form.fields, 'step_1')?.isVisible).toBe(false)
    expect(getField(form.fields, 'step_2')?.isVisible).toBe(true)
    expect(getField(form.fields, 'step_3')?.isVisible).toBe(false)
    expect(getField(form.fields, 'step_4')?.isVisible).toBe(true)
  })

  it('settles even when it takes more passes than the form has values', () => {
    const schema: JsfObjectSchema = {
      type: 'object',
      properties: { f0: { type: 'string' }, f1: { type: 'string' }, f2: { type: 'string' } },
      allOf: [
        { if: { required: ['f0'] }, else: { properties: { f1: false } } },
        { if: { not: { required: ['f0'] } }, else: { properties: { f2: false } } },
        { if: { required: ['f1'] }, else: { properties: { f0: false } } },
        { if: { required: ['f2'] }, then: { properties: { f1: false } } },
      ],
    }
    const values = { f0: 'v', f1: 'v', f2: 'v' }
    const state = calculateVisibleState({ schema, values, options: { ignoreHiddenFieldValues: true } })

    expect(state.hiddenValues.length).toBeGreaterThan(0)
    expect(console.warn).not.toHaveBeenCalled()
  })

  it('ignores hidden values in json-logic validations', () => {
    const schema: JsfObjectSchema = {
      'type': 'object',
      'properties': {
        has_contract_end: { type: 'string', enum: ['yes', 'no'] },
        contract_days: { type: 'number' },
        probation_days: { 'type': 'number', 'x-jsf-logic-validations': ['probation_within_contract'] },
      },
      'allOf': [
        { if: { properties: { has_contract_end: { const: 'no' } }, required: ['has_contract_end'] }, then: { properties: { contract_days: false } } },
      ],
      'x-jsf-logic': {
        validations: {
          probation_within_contract: {
            errorMessage: 'Probation must fit in the contract.',
            rule: { or: [{ '!': { var: 'contract_days' } }, { '<=': [{ var: 'probation_days' }, { var: 'contract_days' }] }] },
          },
        },
      },
    }
    const values = { has_contract_end: 'no', contract_days: 10, probation_days: 30 }

    expect(createHeadlessForm(schema, { legacyOptions }).handleValidation(values).formErrors).toEqual({ probation_days: 'Probation must fit in the contract.' })
    expect(createHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true }).handleValidation(values).formErrors).toBeUndefined()
  })

  it('ignores hidden values in a root if', () => {
    const schema: JsfObjectSchema = {
      type: 'object',
      properties: { pto_type: { type: 'string' }, carry_forward: yesNo, carryover_details: { type: 'string' } },
      if: { properties: { pto_type: { const: 'unlimited' } }, required: ['pto_type'] },
      then: { properties: { carry_forward: false, carryover_details: false } },
      allOf: [{ if: { properties: { carry_forward: { const: 'yes' } }, required: ['carry_forward'] }, then: { required: ['carryover_details'] } }],
    }
    const form = createHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true })

    expect(form.handleValidation({ pto_type: 'unlimited', carry_forward: 'yes' }).formErrors).toBeUndefined()
  })

  it('falls back to every value when visibility never settles', async () => {
    const schema: JsfObjectSchema = {
      type: 'object',
      properties: { first: { type: 'string' }, second: { type: 'string' } },
      required: ['first'],
      allOf: [
        { if: { required: ['second'] }, then: { properties: { first: false } } },
        { if: { required: ['first'] }, then: { properties: { second: false } } },
      ],
    }
    jest.resetModules()
    const { createHeadlessForm: freshCreateHeadlessForm } = await import('../../src')
    const form = freshCreateHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true })

    expect(form.handleValidation({ first: 'a', second: 'b' }).formErrors).toBeUndefined()
    expect(getField(form.fields, 'first')?.isVisible).toBe(false)
    expect(getField(form.fields, 'second')?.isVisible).toBe(false)
    expect(console.warn).toHaveBeenCalledTimes(1)
    expect((console.warn as jest.Mock).mock.calls[0][0]).toContain('never settle')
  })

  describe('inside fieldsets', () => {
    const schema: JsfObjectSchema = {
      type: 'object',
      properties: {
        time_off: {
          type: 'object',
          properties: {
            pto_type: { type: 'string', enum: ['fixed', 'unlimited'] },
            carry_forward: yesNo,
            carryover: {
              type: 'object',
              properties: { carryover_details: { type: 'string' }, expiry_months: { type: 'number' } },
            },
            expiry_note: { type: 'string' },
          },
          allOf: [
            {
              if: {
                properties: { carryover: { properties: { expiry_months: { const: 0 } }, required: ['expiry_months'] } },
                required: ['carryover'],
              },
              then: { required: ['expiry_note'] },
              else: { properties: { expiry_note: false } },
            },
            {
              if: { properties: { carry_forward: { const: 'yes' } }, required: ['carry_forward'] },
              then: { required: ['carryover'] },
              else: { properties: { carryover: false } },
            },
            {
              if: { properties: { pto_type: { const: 'unlimited' } }, required: ['pto_type'] },
              then: { properties: { carry_forward: false, carryover: false } },
            },
          ],
        },
      },
    }

    it('ignores a hidden value inside a fieldset', () => {
      const form = createHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true })

      expect(form.handleValidation({ time_off: { pto_type: 'unlimited', carry_forward: 'yes' } }).formErrors).toBeUndefined()
      expect(form.handleValidation({ time_off: { pto_type: 'fixed', carry_forward: 'yes' } }).formErrors).toEqual({ time_off: { carryover: 'Required field' } })
    })

    it('ignores the values inside a hidden nested fieldset', () => {
      const values = { time_off: { pto_type: 'unlimited', carry_forward: 'yes', carryover: { expiry_months: 0 } } }
      const form = createHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true })

      expect(form.handleValidation(values).formErrors).toBeUndefined()
      expect(getField(form.fields, 'time_off', 'expiry_note')?.isVisible).toBe(false)
      expect(form.handleValidation({ time_off: { ...values.time_off, pto_type: 'fixed' } }).formErrors).toEqual({ time_off: { expiry_note: 'Required field' } })
      expect(values).toEqual({ time_off: { pto_type: 'unlimited', carry_forward: 'yes', carryover: { expiry_months: 0 } } })
    })
  })

  it('keeps validating group-array rows with their own values', () => {
    const schema: JsfObjectSchema = {
      type: 'object',
      properties: {
        leaves: {
          type: 'array',
          items: {
            type: 'object',
            properties: { kind: { type: 'string' }, reason: { type: 'string' } },
            allOf: [{ if: { properties: { kind: { const: 'other' } }, required: ['kind'] }, then: { required: ['reason'] } }],
          },
        },
      },
    }
    const form = createHeadlessForm(schema, { legacyOptions, ignoreHiddenFieldValues: true })

    expect(form.handleValidation({ leaves: [{ kind: 'sick' }, { kind: 'other' }] }).formErrors).toEqual({ leaves: [undefined, { reason: 'Required field' }] })
  })

  // Per-row visibility isn't supported, so a row's conditions still read the row's hidden values.
  // TODO: link the public issue for this gap.
  it.todo('ignores hidden values inside group-array rows')
})

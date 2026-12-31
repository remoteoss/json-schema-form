import { describe, expect, it, jest } from '@jest/globals'
import { createHeadlessForm } from '../../src'

describe('string validation', () => {
  it('validates values against string type schemas', () => {
    const result = createHeadlessForm({
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
    }).handleValidation({ name: 10 })

    expect(result).toMatchObject({
      formErrors: {
        name: 'The value must be a string',
      },
    })
  })

  it('checks patterns without segmenting strings when no length limit is set', () => {
    const form = createHeadlessForm({
      type: 'object',
      properties: {
        code: { type: 'string', pattern: '^[a-z]+$' },
      },
    })
    const segment = jest.spyOn(Intl.Segmenter.prototype, 'segment')
    try {
      expect(form.handleValidation({ code: 'abc' })).not.toHaveProperty('formErrors')
      expect(form.handleValidation({ code: '123' })).toHaveProperty('formErrors.code')
      expect(segment).not.toHaveBeenCalled()
    }
    finally {
      segment.mockRestore()
    }
  })

  it('counts grapheme clusters when both length limits apply', () => {
    const form = createHeadlessForm({
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 2, maxLength: 2 },
      },
    })

    expect(form.handleValidation({ name: '👩‍💻' })).toHaveProperty('formErrors.name')
    expect(form.handleValidation({ name: '👩‍💻e\u0301' })).not.toHaveProperty('formErrors')
    expect(form.handleValidation({ name: '👩‍💻e\u0301a' })).toHaveProperty('formErrors.name')
  })

  it('validates the string length against the minLength property', () => {
    const result = createHeadlessForm({
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 3 },
      },
    })

    expect(result.handleValidation({ name: 'ab' })).toMatchObject({
      formErrors: {
        name: 'Please insert at least 3 characters',
      },
    })

    expect(result.handleValidation({ name: 'abc' })).not.toHaveProperty('formErrors')
  })

  it('validates minLength 0 correctly', () => {
    const form = createHeadlessForm({
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 0 },
      },
    })

    expect(form.handleValidation({ name: '' })).not.toHaveProperty('formErrors')
    expect(form.handleValidation({ name: 'a' })).not.toHaveProperty('formErrors')
  })

  it('validates the string length against the maxLength property', () => {
    const result = createHeadlessForm({
      type: 'object',
      properties: {
        name: { type: 'string', maxLength: 10 },
      },
    })

    expect(result.handleValidation({ name: 'abc' })).not.toHaveProperty('formErrors')
    expect(result.handleValidation({ name: 'abcde' })).not.toHaveProperty('formErrors')
  })

  it('validates maxLength 0 correctly', () => {
    const form = createHeadlessForm({
      type: 'object',
      properties: {
        name: { type: 'string', maxLength: 0 },
      },
    })

    expect(form.handleValidation({ name: '' })).not.toHaveProperty('formErrors')
    expect(form.handleValidation({ name: 'a' })).toMatchObject({
      formErrors: {
        name: 'Please insert up to 0 characters',
      },
    })
  })

  it('validates the string length against the minLength and maxLength properties', () => {
    const result = createHeadlessForm({
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 3, maxLength: 10 },
      },
    })

    expect(result.handleValidation({ name: 'ab' })).toMatchObject({
      formErrors: {
        name: 'Please insert at least 3 characters',
      },
    })

    expect(result.handleValidation({ name: '0123456789' })).not.toHaveProperty('formErrors')

    expect(result.handleValidation({ name: '01234567890' })).toMatchObject({
      formErrors: {
        name: 'Please insert up to 10 characters',
      },
    })
  })

  it('validates the string pattern against the pattern property', () => {
    const result = createHeadlessForm({
      type: 'object',
      properties: {
        name: { type: 'string', pattern: '^[a-z]+$' },
      },
    })

    expect(result.handleValidation({ name: 'abc' })).not.toHaveProperty('formErrors')

    const response = result.handleValidation({ name: '123' })
    expect(response).toHaveProperty('formErrors.name')

    // Error message now includes a random example, so we can't do an exact match
    expect(response.formErrors?.name).toMatch(/^Must have a valid format. E.g./)
  })

  it('validates string keywords when the type also allows null', () => {
    const { handleValidation } = createHeadlessForm({
      type: 'object',
      properties: {
        short: { type: ['string', 'null'], maxLength: 3 },
        long: { type: ['string', 'null'], minLength: 3 },
        code: { type: ['null', 'string'], pattern: '^[a-z]+$' },
      },
    })

    expect(handleValidation({ short: null, long: null, code: null })).not.toHaveProperty('formErrors')
    expect(handleValidation({ short: 'abc', long: 'abc', code: 'abc' })).not.toHaveProperty(
      'formErrors',
    )

    expect(handleValidation({ short: 'abcd', long: 'ab', code: '123' })).toMatchObject({
      formErrors: {
        short: 'Please insert up to 3 characters',
        long: 'Please insert at least 3 characters',
        code: expect.stringMatching(/^Must have a valid format. E.g./),
      },
    })
  })
})

import type { Field } from '../../src/field/type'
import type { JsfObjectSchema, JsfSchema, JsfSchemaType, ObjectValue, SchemaValue } from '../../src/types'
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import jsonLogic from 'json-logic-js'
import { createHeadlessForm } from '../../src'
import { buildFieldSchema as buildField } from '../../src/field/schema'
import { getField } from '../../src/utils'
import { mockConsole, restoreConsoleAndEnsureItWasNotCalled } from '../test-utils'

describe('buildFieldArray', () => {
  function buildFieldSchema(schema: JsfSchema, name: string, required: boolean = false, strictInputType?: boolean, type?: JsfSchemaType) {
    return buildField({
      schema,
      name,
      required,
      type,
      originalSchema: schema,
      strictInputType,
    })
  }
  it('should build a field from an array schema', () => {
    const schema: JsfSchema = {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
        },
      },
    }

    const field = buildFieldSchema(schema, 'root', true)

    expect(field).toEqual({
      inputType: 'group-array',
      type: 'group-array',
      jsonType: 'array',
      isVisible: true,
      name: 'root',
      required: true,
      items: expect.any(Object),
      fields: [
        {
          inputType: 'text',
          type: 'text',
          jsonType: 'string',
          name: 'name',
          isVisible: true,
          nameKey: 'name',
          required: false,
        },
      ],
    })

    expect(field?.items).toEqual({
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
    })
  })

  it('respects x-jsf-order', () => {
    const schema: JsfSchema = {
      'type': 'array',
      'x-jsf-presentation': {
        inputType: 'group-array',
      },
      'items': {
        'type': 'object',
        'properties': {
          first_item: { type: 'string' },
          second_item: { type: 'string' },
          third_item: { type: 'string' },
        },
        'x-jsf-order': ['second_item', 'first_item', 'third_item'],
      },
    }

    const field = buildFieldSchema(schema, 'root', true)

    expect(field?.fields?.map(f => f.name)).toEqual(['second_item', 'first_item', 'third_item'])
  })

  it('should handle required arrays', () => {
    const schema: JsfSchema = {
      type: 'object',
      required: ['addresses'],
      title: 'Address book',
      properties: {
        addresses: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              address: { type: 'string' },
            },
          },
        },
      },
    }

    const rootField = buildFieldSchema(schema, 'root', true)
    const arrayField = rootField?.fields?.[0]

    expect(arrayField).toEqual({
      inputType: 'group-array',
      type: 'group-array',
      jsonType: 'array',
      isVisible: true,
      name: 'addresses',
      required: true,
      items: expect.any(Object),
      fields: [
        {
          inputType: 'text',
          type: 'text',
          jsonType: 'string',
          name: 'name',
          isVisible: true,
          nameKey: 'name',
          required: false,
        },
        {
          inputType: 'text',
          type: 'text',
          jsonType: 'string',
          name: 'address',
          isVisible: true,
          nameKey: 'address',
          required: false,
        },
      ],
    })
  })

  it('should handle arrays with object items (fields) inside', () => {
    const schema: JsfSchema = {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', title: 'Name' },
          age: { type: 'number', title: 'Age' },
        },
        required: ['name'],
      },
    }

    const field = buildFieldSchema(schema, 'objectArray', true)

    expect(field).toEqual(expect.objectContaining({
      inputType: 'group-array',
      type: 'group-array',
      jsonType: 'array',
      isVisible: true,
      name: 'objectArray',
      required: true,
      fields: [
        {
          inputType: 'text',
          type: 'text',
          jsonType: 'string',
          name: 'name',
          label: 'Name',
          isVisible: true,
          nameKey: 'name',
          required: true,
        },
        {
          inputType: 'number',
          type: 'number',
          jsonType: 'number',
          name: 'age',
          label: 'Age',
          isVisible: true,
          nameKey: 'age',
          required: false,
        },
      ],
    }))
  })

  it('should handle arrays with custom presentation', () => {
    const schema: JsfSchema = {
      'type': 'array',
      'title': 'Tasks',
      'description': 'List of tasks to complete',
      'x-jsf-presentation': {
        foo: 'bar',
        bar: 'baz',
      },
      'items': {
        type: 'object',
        properties: {
          title: { type: 'string' },
        },
      },
    }

    const field = buildFieldSchema(schema, 'tasksArray', true)

    expect(field).toEqual({
      inputType: 'group-array',
      type: 'group-array',
      jsonType: 'array',
      isVisible: true,
      name: 'tasksArray',
      label: 'Tasks',
      required: true,
      foo: 'bar',
      bar: 'baz',
      description: 'List of tasks to complete',
      fields: [
        {
          inputType: 'text',
          type: 'text',
          jsonType: 'string',
          name: 'title',
          isVisible: true,
          nameKey: 'title',
          required: false,
        },
      ],
      items: expect.any(Object),
    })
  })

  it('should handle nested group-arrays', () => {
    const schema: JsfSchema = {
      type: 'array',
      title: 'Matrix',
      items: {
        type: 'object',
        properties: {
          nested: {
            type: 'array',
            title: 'Nested',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
              },
            },
          },
        },
      },
    }

    const field = buildFieldSchema(schema, 'matrix', true)

    expect(field).toEqual({
      inputType: 'group-array',
      type: 'group-array',
      jsonType: 'array',
      isVisible: true,
      name: 'matrix',
      label: 'Matrix',
      required: true,
      items: expect.any(Object),
      fields: [
        {
          inputType: 'group-array',
          type: 'group-array',
          jsonType: 'array',
          isVisible: true,
          name: 'nested',
          nameKey: 'nested',
          label: 'Nested',
          required: false,
          items: expect.any(Object),
          fields: [
            {
              inputType: 'text',
              type: 'text',
              jsonType: 'string',
              name: 'name',
              required: false,
              nameKey: 'name',
              isVisible: true,
            },
          ],
        },
      ],
    })
  })

  it('allows non-object items', () => {
    const groupArray = () => expect.objectContaining({
      inputType: 'group-array',
      fields: [expect.anything()],
    })

    expect(buildFieldSchema({ 'type': 'array', 'x-jsf-presentation': { inputType: 'group-array' }, 'items': { type: 'string' } }, 'root', true)).toEqual(groupArray())
    expect(buildFieldSchema({ 'type': 'array', 'x-jsf-presentation': { inputType: 'group-array' }, 'items': { type: 'number' } }, 'root', true)).toEqual(groupArray())
    expect(buildFieldSchema({ 'type': 'array', 'x-jsf-presentation': { inputType: 'group-array' }, 'items': { type: 'array' } }, 'root', true)).toEqual(groupArray())
    expect(buildFieldSchema({ 'type': 'array', 'x-jsf-presentation': { inputType: 'group-array' }, 'items': { type: 'enum' } }, 'root', true)).toEqual(groupArray())
    expect(buildFieldSchema({ 'type': 'array', 'x-jsf-presentation': { inputType: 'group-array' }, 'items': { type: 'boolean' } }, 'root', true)).toEqual(groupArray())
  })

  it('propagates schema properties to the field', () => {
    const schema: JsfSchema & Record<string, unknown> = {
      'type': 'array',
      'label': 'My array',
      'description': 'My array description',
      'x-jsf-presentation': {
        inputType: 'group-array',
      },
      'x-jsf-errorMessage': {
        minItems: 'At least one item is required',
      },
      'x-custom-prop': 'custom value',
      'foo': 'bar',
      'items': {
        type: 'object',
        properties: {
          name: { type: 'string' },
        },
      },
    }

    const field = buildFieldSchema(schema, 'myArray', true)

    expect(field).toEqual({
      'inputType': 'group-array',
      'type': 'group-array',
      'jsonType': 'array',
      'label': 'My array',
      'description': 'My array description',
      'foo': 'bar',
      'items': expect.any(Object),
      'x-custom-prop': 'custom value',
      'isVisible': true,
      'name': 'myArray',
      'required': true,
      'errorMessage': {
        minItems: 'At least one item is required',
      },
      'fields': [
        {
          inputType: 'text',
          type: 'text',
          jsonType: 'string',
          name: 'name',
          required: false,
          isVisible: true,
          nameKey: 'name',
        },
      ],
    })
  })

  describe('validation error handling', () => {
    it('creates correct form errors validation errors in array items', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          list: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                a: {
                  type: 'string',
                },
              },
              required: ['a'],
            },
          },
        },
        required: ['list'],
      }

      const form = createHeadlessForm(schema)

      expect(form.handleValidation({}).formErrors).toEqual({ list: 'Required field' })
      expect(form.handleValidation({ list: [] }).formErrors).toEqual({ list: 'Required field' })
      expect(form.handleValidation({ list: [{ a: 'test' }] }).formErrors).toEqual(undefined)
      expect(form.handleValidation({ list: [{}] }).formErrors).toEqual({ list: [{ a: 'Required field' }] })
      expect(form.handleValidation({ list: [{ a: 'a' }, {}, { a: 'c' }] }).formErrors).toEqual({ list: [undefined, { a: 'Required field' }, undefined] })
    })

    it('handles validation of arrays with multiple required fields', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          people: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                firstName: { type: 'string' },
                lastName: { type: 'string' },
                age: { type: 'number' },
              },
              required: ['firstName', 'lastName'],
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      // Test array with multiple validation errors in one item
      expect(form.handleValidation({ people: [{}] }).formErrors).toEqual({
        people: [{ firstName: 'Required field', lastName: 'Required field' }],
      })

      // Test array with validation errors in different items
      expect(form.handleValidation({
        people: [
          { firstName: 'John' },
          { lastName: 'Smith' },
          { firstName: 'Jane', lastName: 'Doe' },
        ],
      }).formErrors).toEqual({
        people: [
          { lastName: 'Required field' },
          { firstName: 'Required field' },
          undefined,
        ],
      })
    })

    it('handles validation of nested group-arrays', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          departments: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                employees: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      role: { type: 'string' },
                    },
                    required: ['name', 'role'],
                  },
                },
              },
              required: ['name', 'employees'],
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      // Test validation with nested array errors
      const data = {
        departments: [
          // missing employees
          {
            name: 'Engineering',
          },
          // missing name
          {
            employees: [
              { name: 'Charlie', role: 'Designer' }, // valid
            ],
          },
          // Valid
          {
            name: 'Sales',
            employees: [
              { name: 'Alice', role: 'Manager' },
            ],
          },
          {
            name: 'Customer Support',
            employees: [
              { name: 'Bob', role: 'Support Agent' }, // valid
              { name: 'Peter' }, // missing role
            ],
          },
        ],
      }

      const result = form.handleValidation(data)

      expect(result.formErrors).toEqual({
        departments: [
          {
            employees: 'Required field',
          },
          {
            name: 'Required field',
          },
          undefined,
          {
            employees: [
              undefined,
              { role: 'Required field' },
            ],
          },
        ],
      })
    })

    it('handles string format validation in array items', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          contacts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                email: {
                  'type': 'string',
                  'format': 'email',
                  'x-jsf-errorMessage': {
                    format: 'Please enter a valid email address',
                  },
                },
              },
              required: ['email'],
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      // Test email format validation in array items
      expect(form.handleValidation({
        contacts: [
          { email: 'invalid-email' },
          { email: 'valid@example.com' },
          { email: 'another-invalid' },
        ],
      }).formErrors).toEqual({
        contacts: [
          { email: 'Please enter a valid email address' },
          undefined,
          { email: 'Please enter a valid email address' },
        ],
      })
    })

    it('handles validation of sparse arrays', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                value: { type: 'string' },
              },
              required: ['value'],
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      // Test array with empty slots (sparse array)
      const data = {
        items: [],
      }
      // @ts-expect-error - Creating a sparse array
      data.items[0] = { value: 'first' }
      // @ts-expect-error - Creating a sparse array
      data.items[3] = {}
      // @ts-expect-error - Creating a sparse array
      data.items[5] = { value: 'last' }

      expect(form.handleValidation(data).formErrors).toEqual({
        items: [
          undefined,
          undefined,
          undefined,
          { value: 'Required field' },
          undefined,
          undefined,
        ],
      })
    })

    it('handles minItems and maxItems validation for arrays', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          tags: {
            'type': 'array',
            'minItems': 2,
            'maxItems': 4,
            'x-jsf-errorMessage': {
              minItems: 'Please add at least 2 tags',
              maxItems: 'You cannot add more than 4 tags',
            },
            'items': {
              type: 'object',
              properties: {
                name: { type: 'string' },
              },
            },
          },
        },
        required: ['tags'],
      }

      const form = createHeadlessForm(schema)

      // Test minItems validation
      expect(form.handleValidation({ tags: [{ name: 'tag1' }] }).formErrors).toEqual({
        tags: 'Please add at least 2 tags',
      })

      // Test maxItems validation
      expect(form.handleValidation({
        tags: [
          { name: 'tag1' },
          { name: 'tag2' },
          { name: 'tag3' },
          { name: 'tag4' },
          { name: 'tag5' },
        ],
      }).formErrors).toEqual({
        tags: 'You cannot add more than 4 tags',
      })

      // Test valid number of items
      expect(form.handleValidation({
        tags: [{ name: 'tag1' }, { name: 'tag2' }],
      }).formErrors).toEqual(undefined)
    })

    it('handles validation of arrays with complex conditional validation', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          products: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: {
                  type: 'string',
                  enum: ['physical', 'digital'],
                },
                weight: { type: 'number' },
                fileSize: { type: 'number' },
              },
              required: ['type'],
              allOf: [
                {
                  if: {
                    properties: { type: { const: 'physical' } },
                    required: ['type'],
                  },
                  then: {
                    required: ['weight'],
                    properties: {
                      weight: { 'x-jsf-errorMessage': { required: 'Weight is required for physical products' } },
                    },
                  },
                },
                {
                  if: {
                    properties: { type: { const: 'digital' } },
                    required: ['type'],
                  },
                  then: {
                    required: ['fileSize'],
                    properties: {
                      fileSize: { 'x-jsf-errorMessage': { required: 'File size is required for digital products' } },
                    },
                  },
                },
              ],
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      // Test conditional validation in array items
      expect(form.handleValidation({
        products: [
          { type: 'physical' }, // missing weight
          { type: 'digital', weight: 2 }, // missing fileSize
          { type: 'physical', weight: 5 }, // valid
          { type: 'digital', fileSize: 100 }, // valid
        ],
      }).formErrors).toEqual({
        products: [
          { weight: 'Weight is required for physical products' },
          { fileSize: 'File size is required for digital products' },
          undefined,
          undefined,
        ],
      })
    })

    it('evaluates conditionals with an else branch per array item', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          rules: {
            type: 'array',
            items: {
              type: 'object',
              required: ['name'],
              properties: {
                name: { type: 'string' },
                flat_rate: { type: 'string' },
                banding: {
                  type: ['object', 'null'],
                  properties: {
                    period: { type: 'string', enum: ['daily', 'weekly'] },
                    bands: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: ['rate'],
                        properties: { rate: { type: 'string' } },
                      },
                    },
                  },
                },
              },
              allOf: [
                {
                  if: {
                    properties: {
                      banding: {
                        type: 'object',
                        properties: { bands: { minItems: 1 } },
                        required: ['bands'],
                      },
                    },
                    required: ['banding'],
                  },
                  then: { required: ['banding'] },
                  else: { required: ['flat_rate'] },
                },
              ],
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      expect(form.handleValidation({
        rules: [
          { name: 'flat', flat_rate: '1.5' },
          { name: 'banded', banding: { period: 'daily', bands: [{ rate: '2.0' }] } },
        ],
      }).formErrors).toEqual(undefined)

      expect(form.handleValidation({
        rules: [
          { name: 'flat missing rate' },
          { name: 'banded', banding: { period: 'daily', bands: [{ rate: '2.0' }] } },
        ],
      }).formErrors).toEqual({
        rules: [{ flat_rate: 'Required field' }, undefined],
      })

      expect(form.handleValidation({
        rules: [{ name: 'banded', banding: { period: 'daily', bands: [{ rate: '2.0' }] } }],
      }).formErrors).toEqual(undefined)
    })

    it('evaluates negated conditionals per array item', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          rules: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                mode: { type: 'string' },
                detail: { type: 'string' },
              },
              allOf: [
                {
                  if: { not: { properties: { mode: { const: 'auto' } }, required: ['mode'] } },
                  then: { required: ['detail'] },
                },
              ],
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      expect(form.handleValidation({
        rules: [{ mode: 'auto' }, { mode: 'manual', detail: 'x' }],
      }).formErrors).toEqual(undefined)

      expect(form.handleValidation({
        rules: [{ mode: 'manual' }],
      }).formErrors).toEqual({
        rules: [{ detail: 'Required field' }],
      })
    })

    it('applies an if: true allOf conditional on an object property', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          address: {
            'type': 'object',
            'x-jsf-presentation': { inputType: 'fieldset' },
            'properties': {
              city: { type: 'string' },
              zip: { type: 'string' },
            },
            'allOf': [
              {
                if: true,
                then: { required: ['city'], properties: { zip: false } },
                else: { required: ['zip'], properties: { city: false } },
              },
            ],
          },
        },
      }

      const form = createHeadlessForm(schema, { initialValues: { address: {} } })

      const addressFields = form.fields.find(({ name }) => name === 'address')?.fields
      expect(addressFields?.find(({ name }) => name === 'city')?.isVisible).toBe(true)
      expect(addressFields?.find(({ name }) => name === 'zip')?.isVisible).toBe(false)

      expect(form.handleValidation({ address: {} }).formErrors).toEqual({
        address: { city: 'Required field' },
      })
      expect(form.handleValidation({ address: { city: 'Porto' } }).formErrors).toEqual(undefined)
    })

    it('applies an if: true conditional directly on an object property', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          config: {
            type: 'object',
            properties: {
              a: { type: 'string' },
              b: { type: 'string' },
            },
            if: true,
            then: { required: ['a'] },
            else: { required: ['b'] },
          },
        },
      }

      const form = createHeadlessForm(schema, { initialValues: { config: {} } })

      const configFields = form.fields.find(({ name }) => name === 'config')?.fields
      expect(configFields?.find(({ name }) => name === 'a')?.required).toBe(true)
      expect(configFields?.find(({ name }) => name === 'b')?.required).toBe(false)

      expect(form.handleValidation({ config: {} }).formErrors).toEqual({
        config: { a: 'Required field' },
      })
      expect(form.handleValidation({ config: { a: 'x' } }).formErrors).toEqual(undefined)
    })

    it('applies an if: true conditional directly on array items', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                a: { type: 'string' },
                b: { type: 'string' },
              },
              if: true,
              then: { required: ['a'] },
              else: { required: ['b'] },
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      const taskFields = form.fields.find(({ name }) => name === 'tasks')?.fields
      expect(taskFields?.find(({ name }) => name === 'a')?.required).toBe(true)
      expect(taskFields?.find(({ name }) => name === 'b')?.required).toBe(false)

      expect(form.handleValidation({ tasks: [{}, { a: 'x' }] }).formErrors).toEqual({
        tasks: [{ a: 'Required field' }, undefined],
      })
      expect(form.handleValidation({ tasks: [{ a: 'x' }] }).formErrors).toEqual(undefined)
    })

    it('evaluates value-dependent conditionals nested in a constant branch per array item', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                mode: { type: 'string' },
                detail: { type: 'string' },
              },
              allOf: [
                {
                  if: true,
                  then: {
                    allOf: [
                      {
                        if: { properties: { mode: { const: 'auto' } }, required: ['mode'] },
                        then: {},
                        else: { required: ['detail'] },
                      },
                    ],
                  },
                },
              ],
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      expect(form.handleValidation({
        tasks: [{ mode: 'auto' }, { mode: 'manual', detail: 'x' }],
      }).formErrors).toEqual(undefined)

      expect(form.handleValidation({
        tasks: [{ mode: 'manual' }],
      }).formErrors).toEqual({
        tasks: [{ detail: 'Required field' }],
      })
    })

    it('handles uniqueItems validation for arrays', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          colors: {
            'type': 'array',
            'uniqueItems': true,
            'x-jsf-errorMessage': {
              uniqueItems: 'All colors must be unique',
            },
            'items': {
              type: 'object',
              properties: {
                code: { type: 'string' },
              },
              required: ['code'],
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      // Test uniqueItems validation - array has duplicate objects (based on value equality)
      expect(form.handleValidation({
        colors: [
          { code: 'red' },
          { code: 'blue' },
          { code: 'red' }, // duplicate
        ],
      }).formErrors).toEqual({
        colors: 'All colors must be unique',
      })

      // Valid case - all items unique
      expect(form.handleValidation({
        colors: [
          { code: 'red' },
          { code: 'blue' },
          { code: 'green' },
        ],
      }).formErrors).toEqual(undefined)
    })

    it('handles validation of arrays with pattern property errors', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          contacts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                phone: {
                  'type': 'string',
                  'pattern': '^\\d{3}-\\d{3}-\\d{4}$',
                  'x-jsf-errorMessage': {
                    pattern: 'Phone must be in format: 123-456-7890',
                  },
                },
                zipCode: {
                  'type': 'string',
                  'pattern': '^\\d{5}(-\\d{4})?$',
                  'x-jsf-errorMessage': {
                    pattern: 'Invalid zip code format',
                  },
                },
              },
            },
          },
        },
      }

      const form = createHeadlessForm(schema)

      // Test pattern validation in array items
      expect(form.handleValidation({
        contacts: [
          { phone: '123-456-7890', zipCode: '12345' }, // valid
          { phone: '1234567890', zipCode: '12345-6789' }, // invalid phone, valid zip
          { phone: '123-456-7890', zipCode: '1234' }, // valid phone, invalid zip
        ],
      }).formErrors).toEqual({
        contacts: [
          undefined,
          { phone: 'Phone must be in format: 123-456-7890' },
          { zipCode: 'Invalid zip code format' },
        ],
      })
    })
  })

  describe('with visibility logic', () => {
    describe('with constant logic', () => {
      it('correctly applies visibility when the condition is true', () => {
        const schema: JsfObjectSchema = {
          type: 'object',
          additionalProperties: false,
          properties: {
            children: {
              'items': {
                'properties': {
                  full_name: {
                    'x-jsf-presentation': {
                      inputType: 'text',
                    },
                    'title': 'Child Full Name',
                    'type': 'string',
                  },
                  field_1: {
                    'x-jsf-presentation': {
                      inputType: 'text',
                    },
                    'title': 'Field 1',
                    'type': 'string',
                  },
                  field_2: {
                    'x-jsf-presentation': {
                      inputType: 'text',
                    },
                    'title': 'Field 2',
                    'type': 'string',
                  },
                },
                'x-jsf-order': ['full_name', 'field_1', 'field_2'],
                'required': ['full_name'],
                'type': 'object',
                'allOf': [
                  {
                    if: true,
                    then: {
                      required: ['field_1'],
                      properties: {
                        field_2: false,
                      },
                    },
                    else: {
                      required: ['field_2'],
                      properties: {
                        field_1: false,
                      },
                    },
                  },
                ],
              },
              'x-jsf-presentation': {
                inputType: 'group-array',
                addFieldText: 'Add new field',
              },
              'title': 'Children',
              'type': 'array',
            },
          },
          required: ['children'],
        }

        const form = createHeadlessForm(schema, { initialValues: { children: [{ full_name: 'name' }] } })

        expect(form.fields.find(({ name }) => name === 'children')?.fields?.find(({ name }) => name === 'field_1')?.isVisible).toBe(true)
        expect(form.fields.find(({ name }) => name === 'children')?.fields?.find(({ name }) => name === 'field_2')?.isVisible).toBe(false)
      })

      it('correctly applies visibility when the condition is false', () => {
        const schema: JsfObjectSchema = {
          type: 'object',
          additionalProperties: false,
          properties: {
            children: {
              'items': {
                'properties': {
                  full_name: {
                    'x-jsf-presentation': {
                      inputType: 'text',
                    },
                    'title': 'Child Full Name',
                    'type': 'string',
                  },
                  field_1: {
                    'x-jsf-presentation': {
                      inputType: 'text',
                    },
                    'title': 'Field 1',
                    'type': 'string',
                  },
                  field_2: {
                    'x-jsf-presentation': {
                      inputType: 'text',
                    },
                    'title': 'Field 2',
                    'type': 'string',
                  },
                },
                'x-jsf-order': ['full_name', 'field_1', 'field_2'],
                'required': ['full_name'],
                'type': 'object',
                'allOf': [
                  {
                    if: false,
                    then: {
                      required: ['field_1'],
                      properties: {
                        field_2: false,
                      },
                    },
                    else: {
                      required: ['field_2'],
                      properties: {
                        field_1: false,
                      },
                    },
                  },
                ],
              },
              'x-jsf-presentation': {
                inputType: 'group-array',
                addFieldText: 'Add new field',
              },
              'title': 'Children',
              'type': 'array',
            },
          },
          required: ['children'],
        }

        const form = createHeadlessForm(schema, { initialValues: { children: [{ full_name: 'name' }] } })

        expect(form.fields.find(({ name }) => name === 'children')?.fields?.find(({ name }) => name === 'field_1')?.isVisible).toBe(false)
        expect(form.fields.find(({ name }) => name === 'children')?.fields?.find(({ name }) => name === 'field_2')?.isVisible).toBe(true)
      })
    })

    describe('with logic based on answers', () => {
      it('correctly handles visibility', () => {
        const schema: JsfObjectSchema = {
          type: 'object',
          additionalProperties: false,
          properties: {
            children: {
              'items': {
                'properties': {
                  full_name: {
                    'x-jsf-presentation': {
                      inputType: 'text',
                    },
                    'title': 'Child Full Name',
                    'type': 'string',
                  },
                  field_1: {
                    'x-jsf-presentation': {
                      inputType: 'text',
                    },
                    'title': 'Field 1',
                    'type': 'string',
                  },
                  field_2: {
                    'x-jsf-presentation': {
                      inputType: 'text',
                    },
                    'title': 'Field 2',
                    'type': 'string',
                  },
                },
                'x-jsf-order': ['full_name', 'field_1', 'field_2'],
                'required': ['full_name'],
                'type': 'object',
                'allOf': [
                  {

                    if: {
                      properties: {
                        full_name: {
                          const: 'john',
                        },
                      },
                      required: ['full_name'],
                    },
                    then: {
                      required: ['field_1'],
                      properties: {
                        field_2: false,
                      },
                    },
                    else: {
                      required: ['field_2'],
                      properties: {
                        field_1: false,
                      },
                    },
                  },
                ],
              },
              'x-jsf-presentation': {
                inputType: 'group-array',
                addFieldText: 'Add new field',
              },
              'title': 'Children',
              'type': 'array',
            },
          },
          required: ['children'],
        }

        // Assert when the condition is true
        const form = createHeadlessForm(schema, {
          initialValues: {
            children: [
              { full_name: 'john' },
              { full_name: 'kim' },
            ],
          },
        })

        const children = getField(form.fields, 'children')
        const template = children?.fields
        expect(getField(children?.groupArrayFields?.[0] ?? [], 'field_2')?.isVisible).toBe(false)
        expect(getField(children?.groupArrayFields?.[0] ?? [], 'field_1')?.isVisible).toBe(true)
        expect(getField(children?.groupArrayFields?.[1] ?? [], 'field_2')?.isVisible).toBe(true)
        expect(getField(children?.groupArrayFields?.[1] ?? [], 'field_1')?.isVisible).toBe(false)
        expect(template?.every(field => field.isVisible)).toBe(true)

        // Assert when the condition is false
        form.handleValidation({
          children: [
            { full_name: 'kim' },
            { full_name: 'john' },
          ],
        })
        expect(getField(children?.groupArrayFields?.[0] ?? [], 'field_2')?.isVisible).toBe(true)
        expect(getField(children?.groupArrayFields?.[0] ?? [], 'field_1')?.isVisible).toBe(false)
        expect(getField(children?.groupArrayFields?.[1] ?? [], 'field_2')?.isVisible).toBe(false)
        expect(getField(children?.groupArrayFields?.[1] ?? [], 'field_1')?.isVisible).toBe(true)
        expect(children?.fields).toEqual(template)
      })
    })
  })

  describe('mutation of array items', () => {
    // This schema describes a list of animals, where each animal has a kind which is either dog or cat and a name.
    // When the kind is dog, the name's title is set to "Dog name" and when the kind is cat, the name's title is set to "Cat name".
    const schema: JsfObjectSchema = {
      type: 'object',
      properties: {
        animals: {
          type: 'array',
          items: {
            type: 'object',
            required: ['kind', 'name'],
            properties: {
              kind: { type: 'string', enum: ['dog', 'cat'] },
              name: { type: 'string', title: 'Animal Name' },
            },
            allOf: [
              {
                if: {
                  properties: { kind: { const: 'dog' } },
                  required: ['kind'],
                },
                then: {
                  properties: { name: { title: 'Dog Name' } },
                },
              },
              {
                if: {
                  properties: { kind: { const: 'cat' } },
                  required: ['kind'],
                },
                then: {
                  properties: { name: { title: 'Cat name' } },
                },
              },
            ],
          },
        },
      },
      required: ['animals'],
    }

    it('mutates array items correctly when there is only one item', () => {
      const form = createHeadlessForm(schema)

      expect(form.handleValidation({ animals: [{ kind: 'dog', name: 'Buddy' }] }).formErrors).toBeUndefined()
      const firstField = form.fields[0]?.groupArrayFields?.[0]?.[1]

      expect(firstField?.label).toBe('Dog Name')
      expect(form.fields[0]?.fields?.[1]?.label).toBe('Animal Name')
    })

    it('mutates array items correctly when there are multiple items', () => {
      const form = createHeadlessForm(schema)
      expect(form.handleValidation({ animals: [{ kind: 'dog', name: 'Buddy' }, { kind: 'cat', name: 'Whiskers' }] }).formErrors).toBeUndefined()
      expect(form.fields[0]?.groupArrayFields?.[0]?.[1]?.label).toBe('Dog Name')
      expect(form.fields[0]?.groupArrayFields?.[1]?.[1]?.label).toBe('Cat name')
      expect(form.fields[0]?.fields?.[1]?.label).toBe('Animal Name')
    })
  })

  describe('per-item fields', () => {
    beforeEach(mockConsole)
    afterEach(restoreConsoleAndEnsureItWasNotCalled)

    const itemSchema: JsfSchema = {
      'type': 'object',
      'properties': {
        active: { type: 'boolean' },
        detail: { type: 'string', title: 'Detail', default: 'saved' },
        choice: { type: 'string', enum: ['a', 'b'] },
      },
      'x-jsf-order': ['choice', 'active', 'detail'],
      'if': { properties: { active: { const: true } }, required: ['active'] },
      'then': {
        required: ['detail'],
        properties: {
          detail: { 'title': 'Active detail', 'x-jsf-presentation': { inputType: 'textarea', rows: 4 } },
          choice: { enum: ['a', 'new'] },
        },
      },
      'else': { properties: { detail: false, choice: { enum: ['b'] } } },
    }
    const arraySchema: JsfSchema = { type: 'array', items: itemSchema }
    const schema: JsfObjectSchema = { type: 'object', properties: { entries: arraySchema } }
    const options = { disallowNewConditionalOptions: true }

    function rowField(field: Field | undefined, row: number, name: string) {
      return getField(field?.groupArrayFields?.[row] ?? [], name)
    }

    it('resolves each row independently and leaves the shared template intact', () => {
      const form = createHeadlessForm(schema, { ...options, initialValues: { entries: [{ active: true }, { active: false }] } })
      const entries = getField(form.fields, 'entries')
      const template = entries?.fields
      expect(entries?.groupArrayFields).toHaveLength(2)
      expect(rowField(entries, 0, 'detail')).toMatchObject({ isVisible: true, required: true, label: 'Active detail', inputType: 'textarea', rows: 4, nameKey: 'detail' })
      expect(rowField(entries, 1, 'detail')).toMatchObject({ isVisible: false, required: false, default: 'saved', nameKey: 'detail' })
      expect(rowField(entries, 0, 'choice')?.options).toEqual([{ label: 'a', value: 'a' }])
      expect(rowField(entries, 1, 'choice')?.options).toEqual([{ label: 'b', value: 'b' }])
      expect(template?.map(field => field.name)).toEqual(['choice', 'active', 'detail'])
      expect(template?.find(field => field.name === 'detail')).toMatchObject({ required: false, isVisible: true, label: 'Detail', inputType: 'text' })
      expect(template?.find(field => field.name === 'choice')?.options).toHaveLength(2)
      for (const row of entries?.groupArrayFields ?? []) {
        expect(row.map(field => field.name)).toEqual(['choice', 'active', 'detail'])
        expect(row.every(field => field.nameKey === field.name)).toBe(true)
      }

      expect(form.handleValidation({ entries: [{ active: true }, { active: false }] }).formErrors).toEqual({ entries: [{ detail: 'Required field' }] })
      expect(entries?.fields).toEqual(template)
      expect(rowField(entries, 0, 'detail')?.required).toBe(true)
      expect(rowField(entries, 1, 'detail')?.isVisible).toBe(false)
    })

    it('refreshes the same parent field after edits, additions, removals and missing values', () => {
      const form = createHeadlessForm(schema, options)
      const fields = form.fields
      const entries = getField(fields, 'entries')
      const template = entries?.fields
      expect(entries?.groupArrayFields).toEqual([])
      form.handleValidation({ entries: [{ active: false }, { active: true, detail: 'ok' }] })
      const secondRow = entries?.groupArrayFields?.[1]
      form.handleValidation({ entries: [{ active: true, detail: 'ok' }, { active: true, detail: 'ok' }, { active: false }] })
      expect(form.fields).toBe(fields)
      expect(getField(form.fields, 'entries')).toBe(entries)
      expect(entries?.groupArrayFields).toHaveLength(3)
      expect(rowField(entries, 0, 'detail')?.isVisible).toBe(true)
      expect(entries?.groupArrayFields?.[1]).toEqual(secondRow)
      expect(rowField(entries, 2, 'detail')?.isVisible).toBe(false)
      form.handleValidation({ entries: [{ active: false }] })
      expect(entries?.groupArrayFields).toHaveLength(1)
      expect(rowField(entries, 0, 'detail')?.isVisible).toBe(false)
      for (const values of [{ entries: [] }, {}, { entries: null }]) {
        form.handleValidation(values)
        expect(entries?.groupArrayFields).toEqual([])
      }
      expect(entries?.fields).toEqual(template)
    })

    it.each<JsfSchemaType>(['object', ['object', 'null'], undefined])('walks a %j fieldset and clears rows under a hidden ancestor', (type) => {
      const containerSchema: JsfObjectSchema = {
        type: 'object',
        properties: {
          show: { type: 'boolean' },
          section: {
            'type': type,
            'x-jsf-presentation': { inputType: 'fieldset' },
            'properties': { enabled: { type: 'boolean' }, entries: arraySchema },
            'if': { properties: { enabled: { const: true } }, required: ['enabled'] },
            'then': { properties: { entries: { title: 'Enabled entries' } } },
          },
        },
        allOf: [{ if: { properties: { show: { const: false } }, required: ['show'] }, then: { properties: { section: false } } }],
      }
      const visibleValues = { show: true, section: { enabled: true, entries: [{ active: true }, { active: false }] } }
      const form = createHeadlessForm(containerSchema, { ...options, initialValues: visibleValues })
      let entries = getField(form.fields, 'section', 'entries')
      expect(entries?.label).toBe('Enabled entries')
      expect(rowField(entries, 0, 'detail')?.required).toBe(true)
      expect(rowField(entries, 1, 'detail')?.isVisible).toBe(false)
      form.handleValidation({ ...visibleValues, section: { ...visibleValues.section, enabled: false } })
      entries = getField(form.fields, 'section', 'entries')
      expect(entries?.label).toBeUndefined()
      expect(entries?.groupArrayFields).toHaveLength(2)
      form.handleValidation({ ...visibleValues, show: false })
      entries = getField(form.fields, 'section', 'entries')
      expect(getField(form.fields, 'section')?.isVisible).toBe(false)
      expect(entries?.groupArrayFields).toEqual([])
      expect(entries?.fields).toHaveLength(3)
      form.handleValidation(visibleValues)
      expect(getField(form.fields, 'section', 'entries')?.groupArrayFields).toHaveLength(2)
    })

    it.each<JsfSchemaType>(['object', ['object', 'null'], undefined])('resolves %j items with nested fieldsets and nested arrays', (type) => {
      const nestedSchema: JsfObjectSchema = {
        type: 'object',
        properties: {
          entries: {
            type: 'array',
            items: {
              type,
              properties: {
                section: { 'type': ['object', 'null'], 'x-jsf-presentation': { inputType: 'fieldset' }, 'properties': { entries: arraySchema } },
                nested: arraySchema,
              },
            },
          },
        },
      }
      const values = { entries: [{ section: { entries: [{ active: true }] }, nested: [{ active: false }, { active: true }] }] }
      const form = createHeadlessForm(nestedSchema, { ...options, initialValues: values })
      for (let pass = 0; pass < 2; pass++) {
        const entries = getField(form.fields, 'entries')
        const section = rowField(entries, 0, 'section')
        expect(rowField(getField(section?.fields ?? [], 'entries'), 0, 'detail')?.required).toBe(true)
        const nested = rowField(entries, 0, 'nested')
        expect(rowField(nested, 0, 'detail')?.isVisible).toBe(false)
        expect(rowField(nested, 1, 'detail')?.required).toBe(true)
        expect(rowField(entries, 0, 'nested')?.nameKey).toBe('nested')
        form.handleValidation(values)
      }
      form.handleValidation({ entries: [{ nested: [] }] })
      expect(rowField(getField(form.fields, 'entries'), 0, 'nested')?.groupArrayFields).toEqual([])
    })

    it('resolves conditionals inside a fieldset inside an item', () => {
      const form = createHeadlessForm({
        type: 'object',
        properties: { entries: { type: 'array', items: { type: 'object', properties: { section: itemSchema } } } },
      }, { ...options, initialValues: { entries: [{ section: { active: true } }, { section: { active: false } }] } })
      const entries = getField(form.fields, 'entries')
      expect(getField(rowField(entries, 0, 'section')?.fields ?? [], 'detail')?.required).toBe(true)
      expect(getField(rowField(entries, 1, 'section')?.fields ?? [], 'detail')?.isVisible).toBe(false)
      form.handleValidation({ entries: [{ section: { active: false } }, { section: { active: true } }] })
      expect(getField(rowField(entries, 0, 'section')?.fields ?? [], 'detail')?.isVisible).toBe(false)
      expect(getField(rowField(entries, 1, 'section')?.fields ?? [], 'detail')?.required).toBe(true)
    })

    it('walks properties before items when a container defines both', () => {
      const form = createHeadlessForm({
        type: 'object',
        properties: {
          section: {
            type: 'object',
            properties: { entries: arraySchema },
            items: { type: 'string' },
          },
        },
      }, { ...options, initialValues: { section: { entries: [{ active: true }] } } })
      expect(getField(form.fields, 'section')?.groupArrayFields).toBeUndefined()
      expect(rowField(getField(form.fields, 'section', 'entries'), 0, 'detail')?.required).toBe(true)
      form.handleValidation({ section: { entries: [{ active: false }] } })
      expect(getField(form.fields, 'section')?.groupArrayFields).toBeUndefined()
      expect(rowField(getField(form.fields, 'section', 'entries'), 0, 'detail')?.isVisible).toBe(false)
    })

    it('clears hidden arrays while keeping their defaults and field templates', () => {
      const defaultRows = [{ active: false }]
      const hiddenSchema: JsfObjectSchema = {
        type: 'object',
        properties: { show: { type: 'boolean' }, children: { ...arraySchema, default: defaultRows } },
        allOf: [{ if: { properties: { show: { const: false } }, required: ['show'] }, then: { properties: { children: false } } }],
      }
      const form = createHeadlessForm(hiddenSchema, { ...options, initialValues: { show: false } })
      const children = getField(form.fields, 'children')
      expect(children).toMatchObject({ isVisible: false, groupArrayFields: [], default: defaultRows })
      expect(children?.fields).toHaveLength(3)
      form.handleValidation({ show: true, children: [{ active: true }] })
      expect(children?.groupArrayFields).toHaveLength(1)
      form.handleValidation({ show: false, children: [{ active: true }] })
      expect(children?.groupArrayFields).toEqual([])
      expect(children?.default).toEqual(defaultRows)
      expect(children?.fields).toHaveLength(3)
    })

    it.each([true, false])('keeps nested value rules after applying a constant %j branch', (condition) => {
      const form = createHeadlessForm({
        type: 'object',
        properties: {
          entries: {
            type: 'array',
            items: {
              type: 'object',
              properties: { active: { type: 'boolean' }, detail: { type: 'string' }, constant: { type: 'string' } },
              if: condition,
              then: { allOf: [itemSchema], properties: { constant: { title: 'Then constant' } } },
              else: { allOf: [itemSchema], properties: { constant: { title: 'Else constant' } } },
            },
          },
        },
      }, { ...options, initialValues: { entries: [{ active: true }, { active: false }] } })
      const entries = getField(form.fields, 'entries')
      expect(rowField(entries, 0, 'constant')?.label).toBe(condition ? 'Then constant' : 'Else constant')
      expect(rowField(entries, 0, 'detail')?.required).toBe(true)
      expect(rowField(entries, 1, 'detail')?.isVisible).toBe(false)
      expect(getField(entries?.fields ?? [], 'detail')?.isVisible).toBe(true)
      expect(form.handleValidation({ entries: [{ active: false }, { active: true }] }).formErrors).toEqual({ entries: [undefined, { detail: 'Required field' }] })
      expect(rowField(entries, 0, 'detail')?.isVisible).toBe(false)
      expect(rowField(entries, 1, 'detail')?.required).toBe(true)
    })

    it('uses root JSON Logic and cleans up custom operators on success and exceptions', () => {
      const customSchema: JsfObjectSchema = {
        'type': 'object',
        'x-jsf-logic': { validations: { enabled: { rule: { row_fields_enabled: [{ var: 'enabled' }] } } } },
        'properties': {
          enabled: { type: 'boolean' },
          entries: {
            type: 'array',
            items: {
              type: 'object',
              properties: { detail: { type: 'string', title: 'Detail' } },
              if: { 'x-jsf-logic-validations': ['enabled'] },
              then: { properties: { detail: { title: 'Enabled' } } },
              else: { properties: { detail: false } },
            },
          },
        },
      }
      const customJsonLogicOps = { row_fields_enabled: (value: unknown) => value === true }
      const failingOperator = () => {
        throw new Error('operator failed')
      }
      const rule = { row_fields_enabled: [true] }
      const form = createHeadlessForm(customSchema, { ...options, customJsonLogicOps, initialValues: { enabled: true, entries: [{}, {}] } })
      const entries = getField(form.fields, 'entries')
      expect(rowField(entries, 0, 'detail')?.label).toBe('Enabled')
      expect(rowField(entries, 1, 'detail')?.label).toBe('Enabled')
      expect(() => jsonLogic.apply(rule)).toThrow(/Unrecognized operation/)
      form.handleValidation({ enabled: false, entries: [{}, {}] })
      expect(rowField(entries, 0, 'detail')?.isVisible).toBe(false)
      expect(() => jsonLogic.apply(rule)).toThrow(/Unrecognized operation/)
      expect(() => createHeadlessForm(customSchema, { ...options, customJsonLogicOps: { row_fields_enabled: failingOperator }, initialValues: { entries: [{}] } })).toThrow('operator failed')
      expect(() => jsonLogic.apply(rule)).toThrow(/Unrecognized operation/)
      const throwingForm = createHeadlessForm(customSchema, { ...options, customJsonLogicOps: { row_fields_enabled: failingOperator } })
      expect(() => throwingForm.handleValidation({ entries: [{}] })).toThrow('operator failed')
      expect(() => jsonLogic.apply(rule)).toThrow(/Unrecognized operation/)
    })

    it('uses item-local JSON Logic when there is no root context', () => {
      const form = createHeadlessForm({
        type: 'object',
        properties: {
          entries: {
            type: 'array',
            items: {
              'type': 'object',
              'properties': { active: { type: 'boolean' }, detail: { type: 'string' } },
              'x-jsf-logic': {
                validations: { active: { rule: { '==': [{ var: 'active' }, true] } } },
                allOf: [{ if: { 'x-jsf-logic-validations': ['active'] }, then: { required: ['detail'] }, else: { properties: { detail: false } } }],
              },
            },
          },
        },
      }, { ...options, initialValues: { entries: [{ active: true }, { active: false }] } })
      const entries = getField(form.fields, 'entries')
      expect(rowField(entries, 0, 'detail')?.required).toBe(true)
      expect(rowField(entries, 1, 'detail')?.isVisible).toBe(false)
      form.handleValidation({ entries: [{ active: false }, { active: true }] })
      expect(rowField(entries, 0, 'detail')?.isVisible).toBe(false)
      expect(rowField(entries, 1, 'detail')?.required).toBe(true)
    })

    it('computes item attributes from row values without rerunning root computations per row', () => {
      const rootComputation = jest.fn((value: unknown) => value)
      const form = createHeadlessForm({
        'type': 'object',
        'x-jsf-logic': { computedValues: { root: { rule: { root_label: [{ var: 'title' }] } } } },
        'properties': {
          title: { type: 'string' },
          summary: { 'type': 'string', 'x-jsf-logic-computedAttrs': { title: 'root' } },
          entries: {
            type: 'array',
            items: {
              'type': 'object',
              'x-jsf-logic': { computedValues: { label: { rule: { var: 'title' } } } },
              'properties': { title: { type: 'string' }, detail: { 'type': 'string', 'x-jsf-logic-computedAttrs': { title: 'label' } } },
            },
          },
        },
      }, { ...options, customJsonLogicOps: { root_label: rootComputation }, initialValues: { title: 'Root', entries: [{ title: 'First' }, { title: 'Second' }] } })
      const entries = getField(form.fields, 'entries')
      expect(rootComputation).toHaveBeenCalledTimes(1)
      expect(getField(form.fields, 'summary')?.label).toBe('Root')
      expect(rowField(entries, 0, 'detail')?.label).toBe('First')
      expect(rowField(entries, 1, 'detail')?.label).toBe('Second')
      form.handleValidation({ title: 'Updated', entries: [{ title: 'Third' }] })
      expect(rootComputation).toHaveBeenCalledTimes(2)
      expect(rowField(entries, 0, 'detail')?.label).toBe('Third')
    })

    it('keeps sparse positions and does not apply object rules to invalid rows', () => {
      const invalidSchema: JsfObjectSchema = {
        type: 'object',
        properties: {
          entries: {
            type: 'array',
            items: {
              type: 'object',
              properties: { active: { type: 'boolean' }, detail: { type: 'string', title: 'Base' } },
              if: { properties: { active: { const: true } } },
              then: { properties: { detail: { title: 'Matched' } } },
            },
          },
        },
      }
      const sparse: SchemaValue[] = []
      sparse[0] = { active: true }
      sparse[2] = { active: false }
      for (const rows of [sparse, [null, 123]]) {
        const form = createHeadlessForm(invalidSchema, { ...options, initialValues: { entries: rows } })
        const entries = getField(form.fields, 'entries')
        expect(entries?.groupArrayFields).toHaveLength(rows.length)
        for (let i = 0; i < rows.length; i++) {
          expect(rowField(entries, i, 'detail')?.label).toBe(i === 0 && rows === sparse ? 'Matched' : 'Base')
        }
        expect(() => form.handleValidation({ entries: rows })).not.toThrow()
        for (let i = 0; i < rows.length; i++) {
          expect(rowField(entries, i, 'detail')?.label).toBe(i === 0 && rows === sparse ? 'Matched' : 'Base')
        }
      }
    })

    it('wraps primitive items and does not add row fields to option arrays', () => {
      const form = createHeadlessForm({
        type: 'object',
        properties: {
          entries: { 'type': 'array', 'items': { type: 'string' }, 'x-jsf-presentation': { inputType: 'group-array' } },
          choices: { type: 'array', items: { anyOf: [{ const: 'a', title: 'A' }] } },
        },
      }, { initialValues: { entries: ['first', 'second'], choices: ['a'] } })
      const entries = getField(form.fields, 'entries')
      expect(entries?.groupArrayFields).toHaveLength(2)
      expect(entries?.groupArrayFields?.[0]).toEqual(entries?.fields)
      expect(entries?.groupArrayFields?.[0]?.[0]).toMatchObject({ name: 'item', inputType: 'text' })
      expect(getField(form.fields, 'choices')?.groupArrayFields).toBeUndefined()
      form.handleValidation({ entries: ['updated'] })
      expect(entries?.groupArrayFields).toHaveLength(1)
      expect(entries?.groupArrayFields?.[0]?.[0]?.name).toBe('item')
    })

    it('skips non-group-array arrays and matches nested strictInputType handling', () => {
      const form = createHeadlessForm({
        type: 'object',
        properties: {
          attachments: {
            'type': 'array',
            'title': 'Attachments',
            'items': {
              type: 'object',
              required: ['id'],
              properties: { id: { type: 'string' }, filename: { type: 'string' } },
            },
            'x-jsf-presentation': { inputType: 'file' },
          },
          entries: {
            'type': 'array',
            'title': 'Entries',
            'items': {
              type: 'object',
              properties: {
                active: { type: 'boolean' },
                note: { type: 'string', title: 'Note' },
              },
              if: { properties: { active: { const: true } }, required: ['active'] },
              then: { required: ['note'] },
              else: { properties: { note: false } },
            },
            'x-jsf-presentation': { inputType: 'group-array' },
          },
        },
      }, {
        strictInputType: true,
        initialValues: {
          attachments: [{ id: 'file-1', filename: 'receipt.pdf' }],
          entries: [{ active: true, note: 'Keep' }, { active: false }],
        },
      })

      expect(getField(form.fields, 'attachments')?.groupArrayFields).toBeUndefined()
      const entries = getField(form.fields, 'entries')
      expect(entries?.groupArrayFields).toHaveLength(2)
      expect(rowField(entries, 0, 'note')).toMatchObject({ isVisible: true, required: true, inputType: 'text' })
      expect(rowField(entries, 1, 'note')).toMatchObject({ isVisible: false, required: false, inputType: 'text' })
    })

    it('does not mutate caller values or schemas and retains presentation references', () => {
      function deepFreeze<T>(value: T): T {
        if (value !== null && typeof value === 'object') {
          Object.values(value).forEach(deepFreeze)
          Object.freeze(value)
        }
        return value
      }
      const component = () => null
      const customSchema: JsfObjectSchema = deepFreeze({
        type: 'object',
        properties: {
          entries: {
            type: 'array',
            items: {
              ...itemSchema,
              properties: { ...itemSchema.properties, detail: { 'type': 'string', 'x-jsf-presentation': { inputType: 'text', component, meta: { component, note: 'original' } } } },
            },
          },
        },
      })
      const initialValues: ObjectValue = deepFreeze({ entries: [{ active: true }, { active: false }] })
      const form = createHeadlessForm(customSchema, { ...options, initialValues })
      const entries = getField(form.fields, 'entries')
      expect(rowField(entries, 0, 'detail')?.isVisible).toBe(true)
      expect(rowField(entries, 0, 'detail')?.component).toBe(component)
      expect(rowField(entries, 0, 'detail')?.meta).toEqual({ component, note: 'original' })
      expect(rowField(entries, 1, 'detail')?.isVisible).toBe(false)
      expect(rowField(entries, 1, 'detail')?.component).toBeUndefined()
      expect(rowField(entries, 1, 'detail')?.meta).toBeUndefined()
      const nextValues: ObjectValue = deepFreeze({ entries: [{ active: false }, { active: true }] })
      form.handleValidation(nextValues)
      expect(rowField(entries, 0, 'detail')?.isVisible).toBe(false)
      expect(rowField(entries, 0, 'detail')?.component).toBeUndefined()
      expect(rowField(entries, 0, 'detail')?.meta).toBeUndefined()
      expect(rowField(entries, 1, 'detail')?.isVisible).toBe(true)
      expect(rowField(entries, 1, 'detail')?.component).toBe(component)
      expect(rowField(entries, 1, 'detail')?.meta).toEqual({ component, note: 'original' })
      expect(initialValues).toEqual({ entries: [{ active: true }, { active: false }] })
      expect(nextValues).toEqual({ entries: [{ active: false }, { active: true }] })
      expect(customSchema.properties?.entries.items?.properties?.detail['x-jsf-presentation']?.component).toBe(component)
    })

    it('omits presentation props on hidden non-array fields and restores them when visible', () => {
      const component = () => null
      const form = createHeadlessForm({
        type: 'object',
        properties: {
          active: { type: 'boolean' },
          secret: { 'type': 'string', 'x-jsf-presentation': { inputType: 'text', placeholder: 'Secret', component } },
        },
        allOf: [{
          if: { properties: { active: { const: true } }, required: ['active'] },
          then: {},
          else: { properties: { secret: false } },
        }],
      }, { initialValues: { active: false } })

      function expectHiddenSecret() {
        expect(getField(form.fields, 'secret')?.isVisible).toBe(false)
        expect(getField(form.fields, 'secret')?.placeholder).toBeUndefined()
        expect(getField(form.fields, 'secret')?.component).toBeUndefined()
      }

      expectHiddenSecret()
      form.handleValidation({ active: false })
      expectHiddenSecret()
      form.handleValidation({ active: true })
      expect(getField(form.fields, 'secret')?.isVisible).toBe(true)
      expect(getField(form.fields, 'secret')?.placeholder).toBe('Secret')
      expect(getField(form.fields, 'secret')?.component).toBe(component)
      form.handleValidation({ active: false })
      expectHiddenSecret()
    })
  })

  describe('default values', () => {
    it('should preserve default values for GROUP_ARRAY fields', () => {
      const schema: JsfSchema = {
        type: 'array',
        default: [
          { title: 'Book 1', pages: 100 },
          { title: 'Book 2', pages: 200 },
        ],
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            pages: { type: 'number' },
          },
        },
      }

      const field = buildFieldSchema(schema, 'books', false)

      expect(field?.default).toEqual([
        { title: 'Book 1', pages: 100 },
        { title: 'Book 2', pages: 200 },
      ])
    })

    it('should preserve default values from originalSchema when processed schema loses it', () => {
      const originalSchema: JsfSchema = {
        type: 'array',
        default: [{ title: 'Test Book', pages: 300 }],
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            pages: { type: 'number' },
          },
        },
      }

      // Simulate a processed schema where default was lost (e.g., during conditional merging)
      const processedSchema: JsfSchema = {
        type: 'array',
        // default is missing here
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            pages: { type: 'number' },
          },
        },
      }

      const field = buildField({
        schema: processedSchema,
        name: 'books',
        required: false,
        originalSchema,
        strictInputType: false,
      })

      expect(field?.default).toEqual([{ title: 'Test Book', pages: 300 }])
    })

    it('should use processed schema default if both exist', () => {
      const originalSchema: JsfSchema = {
        type: 'array',
        default: [{ title: 'Original Book', pages: 150 }],
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            pages: { type: 'number' },
          },
        },
      }

      const processedSchema: JsfSchema = {
        type: 'array',
        default: [{ title: 'Updated Book', pages: 250 }],
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            pages: { type: 'number' },
          },
        },
      }

      const field = buildField({
        schema: processedSchema,
        name: 'books',
        required: false,
        originalSchema,
        strictInputType: false,
      })

      // Should use processed schema's default, not originalSchema's
      expect(field?.default).toEqual([{ title: 'Updated Book', pages: 250 }])
    })

    it('should preserve default values for GROUP_ARRAY fields that become visible conditionally', () => {
      const schema: JsfObjectSchema = {
        type: 'object',
        properties: {
          has_books: {
            type: 'string',
            default: 'no',
            oneOf: [
              { const: 'yes', title: 'Yes' },
              { const: 'no', title: 'No' },
            ],
          },
          books: {
            type: 'array',
            default: [
              { title: 'Book 1', pages: 100 },
              { title: 'Book 2', pages: 200 },
            ],
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                pages: { type: 'number' },
              },
            },
          },
        },
        allOf: [
          {
            if: {
              properties: {
                has_books: { const: 'yes' },
              },
            },
            then: {
              required: ['books'],
            },
            else: {
              properties: {
                books: false,
              },
            },
          },
        ],
      }

      // Initially, field should be hidden but still have default
      const formInitial = createHeadlessForm(schema, { initialValues: { has_books: 'no' } })
      const fieldInitial = formInitial.fields.find(f => f.name === 'books')
      expect(fieldInitial?.isVisible).toBe(false)
      // Default should be preserved even when hidden
      expect(fieldInitial?.default).toEqual([
        { title: 'Book 1', pages: 100 },
        { title: 'Book 2', pages: 200 },
      ])

      // When field becomes visible, default should still be available
      formInitial.handleValidation({ has_books: 'yes' })
      const fieldVisible = formInitial.fields.find(f => f.name === 'books')
      expect(fieldVisible?.isVisible).toBe(true)
      expect(fieldVisible?.default).toEqual([
        { title: 'Book 1', pages: 100 },
        { title: 'Book 2', pages: 200 },
      ])
    })
  })

  describe('inner field defaults', () => {
    it('should NOT copy GROUP_ARRAY default to inner fields', () => {
      const schema: JsfSchema = {
        type: 'array',
        default: [
          { title: 'Book 1', pages: 100 },
          { title: 'Book 2', pages: 200 },
        ],
        items: {
          type: 'object',
          properties: {
            title: {
              type: 'string',
              title: 'Title',
            },
            pages: {
              type: 'number',
            },
          },
        },
      }

      const field = buildFieldSchema(schema, 'books', false)

      // Parent GROUP_ARRAY field should have the default array
      expect(field?.default).toEqual([
        { title: 'Book 1', pages: 100 },
        { title: 'Book 2', pages: 200 },
      ])

      // Inner fields should NOT have the parent's default array
      const titleField = field?.fields?.find(f => f.name === 'title')
      const pagesField = field?.fields?.find(f => f.name === 'pages')

      expect(titleField?.default).toBeUndefined()
      expect(pagesField?.default).toBeUndefined()
    })

    it('should preserve inner field defaults when specified', () => {
      const schema: JsfSchema = {
        type: 'array',
        default: [
          { title: 'Book 1', pages: 300 },
        ],
        items: {
          type: 'object',
          properties: {
            title: {
              type: 'string',
              default: 'Untitled',
            },
            pages: {
              type: 'number',
              default: 0,
            },
          },
        },
      }

      const field = buildFieldSchema(schema, 'books', false)

      // Parent GROUP_ARRAY field should have the default array
      expect(field?.default).toEqual([
        { title: 'Book 1', pages: 300 },
      ])

      // Inner fields should have their own defaults, not the parent's array
      const titleField = field?.fields?.find(f => f.name === 'title')
      const pagesField = field?.fields?.find(f => f.name === 'pages')

      expect(titleField?.default).toBe('Untitled')
      expect(pagesField?.default).toBe(0)
    })
  })
})

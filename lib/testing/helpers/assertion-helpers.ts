/**
 * Assertion Helpers
 * Custom assertion utilities for common test patterns
 */

/**
 * Assert that an object matches expected shape
 */
export function assertObjectShape<T>(
  actual: any,
  expectedKeys: (keyof T)[],
  message?: string
) {
  const actualKeys = Object.keys(actual)
  const missingKeys = expectedKeys.filter(key => !actualKeys.includes(key as string))
  const extraKeys = actualKeys.filter(key => !expectedKeys.includes(key as keyof T))

  if (missingKeys.length > 0 || extraKeys.length > 0) {
    throw new Error(
      message ||
        `Object shape mismatch.\nMissing keys: ${missingKeys.join(', ')}\nExtra keys: ${extraKeys.join(', ')}`
    )
  }
}

/**
 * Assert that a value is a valid date
 */
export function assertValidDate(value: any, message?: string) {
  const date = new Date(value)
  if (isNaN(date.getTime())) {
    throw new Error(message || `Expected valid date, got: ${value}`)
  }
}

/**
 * Assert that a value is within a range
 */
export function assertInRange(
  value: number,
  min: number,
  max: number,
  message?: string
) {
  if (value < min || value > max) {
    throw new Error(
      message || `Expected value to be between ${min} and ${max}, got: ${value}`
    )
  }
}

/**
 * Assert that an async function throws
 */
export async function assertAsyncThrows(
  fn: () => Promise<any>,
  expectedError?: string | RegExp
) {
  let didThrow = false
  let thrownError: any

  try {
    await fn()
  } catch (error) {
    didThrow = true
    thrownError = error
  }

  if (!didThrow) {
    throw new Error('Expected function to throw an error, but it did not')
  }

  if (expectedError) {
    const errorMessage =
      thrownError instanceof Error ? thrownError.message : String(thrownError)
    const matches =
      typeof expectedError === 'string'
        ? errorMessage.includes(expectedError)
        : expectedError.test(errorMessage)

    if (!matches) {
      throw new Error(
        `Expected error message to match "${expectedError}", got: "${errorMessage}"`
      )
    }
  }
}

/**
 * Assert that a value matches a type
 */
export function assertType(value: any, expectedType: string, message?: string) {
  const actualType = typeof value
  if (actualType !== expectedType) {
    throw new Error(
      message || `Expected type ${expectedType}, got: ${actualType}`
    )
  }
}

/**
 * Assert API response structure
 */
export function assertAPIResponse(
  response: any,
  options: {
    status?: number
    hasData?: boolean
    hasError?: boolean
    dataKeys?: string[]
  } = {}
) {
  if (options.status !== undefined && response.status !== options.status) {
    throw new Error(
      `Expected status ${options.status}, got: ${response.status}`
    )
  }

  if (options.hasData && !response.data) {
    throw new Error('Expected response to have data property')
  }

  if (options.hasError && !response.error) {
    throw new Error('Expected response to have error property')
  }

  if (options.dataKeys && response.data) {
    assertObjectShape(response.data, options.dataKeys as any)
  }
}

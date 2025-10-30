/**
 * Request Validation Middleware
 * Provides reusable middleware functions for validating requests with Zod schemas
 */

import { NextRequest, NextResponse } from 'next/server'
import { z, ZodError } from 'zod'

/**
 * Validation error response interface
 */
export interface ValidationErrorResponse {
  error: string
  details?: Array<{
    path: string[]
    message: string
  }>
}

/**
 * Format Zod validation errors for API response
 */
export function formatValidationErrors(error: ZodError): ValidationErrorResponse {
  return {
    error: 'Validation failed',
    details: error.errors.map(err => ({
      path: err.path.map(String),
      message: err.message
    }))
  }
}

/**
 * Validate request body against a Zod schema
 */
export async function validateRequestBody<T extends z.ZodTypeAny>(
  request: NextRequest,
  schema: T
): Promise<{ success: true; data: z.infer<T> } | { success: false; error: NextResponse }> {
  try {
    const body = await request.json()
    const validatedData = schema.parse(body)
    return { success: true, data: validatedData }
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false,
        error: NextResponse.json(formatValidationErrors(error), { status: 400 })
      }
    }

    if (error instanceof SyntaxError) {
      return {
        success: false,
        error: NextResponse.json(
          { error: 'Invalid JSON in request body' },
          { status: 400 }
        )
      }
    }

    return {
      success: false,
      error: NextResponse.json(
        { error: 'Failed to parse request body' },
        { status: 400 }
      )
    }
  }
}

/**
 * Validate query parameters against a Zod schema
 */
export function validateQueryParams<T extends z.ZodTypeAny>(
  request: NextRequest,
  schema: T
): { success: true; data: z.infer<T> } | { success: false; error: NextResponse } {
  try {
    const { searchParams } = new URL(request.url)
    const params: Record<string, any> = {}

    // Convert URLSearchParams to plain object
    searchParams.forEach((value, key) => {
      params[key] = value
    })

    const validatedData = schema.parse(params)
    return { success: true, data: validatedData }
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false,
        error: NextResponse.json(formatValidationErrors(error), { status: 400 })
      }
    }

    return {
      success: false,
      error: NextResponse.json(
        { error: 'Invalid query parameters' },
        { status: 400 }
      )
    }
  }
}

/**
 * Validate path parameters against a Zod schema
 */
export function validatePathParams<T extends z.ZodTypeAny>(
  params: Record<string, any>,
  schema: T
): { success: true; data: z.infer<T> } | { success: false; error: NextResponse } {
  try {
    const validatedData = schema.parse(params)
    return { success: true, data: validatedData }
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false,
        error: NextResponse.json(formatValidationErrors(error), { status: 400 })
      }
    }

    return {
      success: false,
      error: NextResponse.json(
        { error: 'Invalid path parameters' },
        { status: 400 }
      )
    }
  }
}

/**
 * Higher-order function to wrap API route handlers with validation
 *
 * @example
 * ```typescript
 * export const POST = withValidation({
 *   body: createUserSchema,
 *   handler: async (request, { body }) => {
 *     // body is typed and validated
 *     const user = await createUser(body)
 *     return NextResponse.json(user)
 *   }
 * })
 * ```
 */
export function withValidation<
  TBody extends z.ZodTypeAny | undefined = undefined,
  TQuery extends z.ZodTypeAny | undefined = undefined,
  TParams extends z.ZodTypeAny | undefined = undefined
>(config: {
  body?: TBody
  query?: TQuery
  params?: TParams
  handler: (
    request: NextRequest,
    validated: {
      body: TBody extends z.ZodTypeAny ? z.infer<TBody> : undefined
      query: TQuery extends z.ZodTypeAny ? z.infer<TQuery> : undefined
      params: TParams extends z.ZodTypeAny ? z.infer<TParams> : undefined
    },
    context?: any
  ) => Promise<NextResponse>
}) {
  return async (request: NextRequest, context?: any) => {
    const validated: any = {
      body: undefined,
      query: undefined,
      params: undefined
    }

    // Validate body if schema provided
    if (config.body) {
      const bodyResult = await validateRequestBody(request, config.body)
      if (!bodyResult.success) {
        return bodyResult.error
      }
      validated.body = bodyResult.data
    }

    // Validate query if schema provided
    if (config.query) {
      const queryResult = validateQueryParams(request, config.query)
      if (!queryResult.success) {
        return queryResult.error
      }
      validated.query = queryResult.data
    }

    // Validate params if schema provided
    if (config.params && context?.params) {
      const paramsResult = validatePathParams(context.params, config.params)
      if (!paramsResult.success) {
        return paramsResult.error
      }
      validated.params = paramsResult.data
    }

    // Call handler with validated data
    return config.handler(request, validated, context)
  }
}

/**
 * Middleware for validating common request patterns
 */
export const validationMiddleware = {
  /**
   * Validate pagination query parameters
   */
  pagination: (request: NextRequest) => {
    const paginationSchema = z.object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().min(1).max(100).default(20)
    })

    return validateQueryParams(request, paginationSchema)
  },

  /**
   * Validate UUID parameter
   */
  uuid: (id: string) => {
    const uuidSchema = z.string().uuid()

    try {
      return { success: true as const, data: uuidSchema.parse(id) }
    } catch (error) {
      return {
        success: false as const,
        error: NextResponse.json(
          { error: 'Invalid ID format. Must be a valid UUID.' },
          { status: 400 }
        )
      }
    }
  },

  /**
   * Validate date range query parameters
   */
  dateRange: (request: NextRequest) => {
    const dateRangeSchema = z.object({
      startDate: z.string().datetime().optional(),
      endDate: z.string().datetime().optional()
    }).refine(data => {
      if (data.startDate && data.endDate) {
        return new Date(data.startDate) < new Date(data.endDate)
      }
      return true
    }, {
      message: 'Start date must be before end date'
    })

    return validateQueryParams(request, dateRangeSchema)
  }
}

/**
 * Safe validation wrapper that catches all errors
 */
export async function safeValidate<T extends z.ZodTypeAny>(
  data: unknown,
  schema: T
): Promise<{ success: true; data: z.infer<T> } | { success: false; errors: ZodError['errors'] }> {
  try {
    const validatedData = schema.parse(data)
    return { success: true, data: validatedData }
  } catch (error) {
    if (error instanceof ZodError) {
      return { success: false, errors: error.errors }
    }
    throw error
  }
}

/**
 * Type-safe validation with custom error handler
 */
export async function validateWithHandler<T extends z.ZodTypeAny>(
  data: unknown,
  schema: T,
  errorHandler: (errors: ZodError['errors']) => NextResponse
): Promise<{ success: true; data: z.infer<T> } | { success: false; response: NextResponse }> {
  const result = await safeValidate(data, schema)

  if (!result.success) {
    return {
      success: false,
      response: errorHandler(result.errors)
    }
  }

  return { success: true, data: result.data }
}

/**
 * Test Helpers Verification
 * Tests for all testing helper utilities
 */

import {
  TestDataFactory,
  assertObjectShape,
  assertValidDate,
  assertInRange,
  assertAsyncThrows,
  waitForCondition,
  sleep,
  retryAsync,
  withTimeout
} from '../helpers'

describe('Test Helpers', () => {
  describe('TestDataFactory', () => {
    it('should generate Executive Order test data', () => {
      const eo = TestDataFactory.generateExecutiveOrder()

      expect(eo.id).toBeDefined()
      expect(eo.title).toBeDefined()
      expect(eo.federalRegisterNumber).toBeDefined()
      expect(eo.text).toBeDefined()
      expect(eo.publishedDate).toBeDefined()
      expect(eo.url).toBeDefined()
    })

    it('should generate Analysis test data', () => {
      const analysis = TestDataFactory.generateAnalysis()

      expect(analysis.id).toBeDefined()
      expect(analysis.type).toBeDefined()
      expect(analysis.content).toBeDefined()
      expect(analysis.keyPoints).toBeInstanceOf(Array)
      expect(analysis.confidenceScore).toBeGreaterThanOrEqual(0)
      expect(analysis.confidenceScore).toBeLessThanOrEqual(1)
    })

    it('should generate User test data', () => {
      const user = TestDataFactory.generateUser()

      expect(user.id).toBeDefined()
      expect(user.email).toBeDefined()
      expect(user.name).toBeDefined()
    })

    it('should generate multiple items', () => {
      const users = TestDataFactory.generateMultiple(
        TestDataFactory.generateUser,
        3
      )

      expect(users).toHaveLength(3)
      users.forEach(user => {
        expect(user.id).toBeDefined()
        expect(user.email).toBeDefined()
      })
    })
  })

  describe('Assertion Helpers', () => {
    it('should assert object shape correctly', () => {
      const obj = { id: '1', name: 'test' }

      expect(() => {
        assertObjectShape(obj, ['id', 'name'])
      }).not.toThrow()

      expect(() => {
        assertObjectShape(obj, ['id', 'name', 'email'] as any)
      }).toThrow()
    })

    it('should assert valid dates', () => {
      expect(() => {
        assertValidDate(new Date())
      }).not.toThrow()

      expect(() => {
        assertValidDate('2024-01-01')
      }).not.toThrow()

      expect(() => {
        assertValidDate('invalid-date')
      }).toThrow()
    })

    it('should assert value in range', () => {
      expect(() => {
        assertInRange(5, 0, 10)
      }).not.toThrow()

      expect(() => {
        assertInRange(15, 0, 10)
      }).toThrow()
    })

    it('should assert async throws', async () => {
      const throwingFn = async () => {
        throw new Error('Test error')
      }

      await expect(assertAsyncThrows(throwingFn)).resolves.not.toThrow()
      await expect(assertAsyncThrows(throwingFn, 'Test error')).resolves.not.toThrow()
    })
  })

  describe('Async Helpers', () => {
    it('should wait for condition', async () => {
      let counter = 0
      const condition = () => {
        counter++
        return counter >= 3
      }

      await waitForCondition(condition, { timeout: 1000, interval: 10 })
      expect(counter).toBeGreaterThanOrEqual(3)
    })

    it('should sleep for specified time', async () => {
      const start = Date.now()
      await sleep(100)
      const elapsed = Date.now() - start

      expect(elapsed).toBeGreaterThanOrEqual(90) // Allow some margin
    })

    it('should retry async operations', async () => {
      let attempts = 0
      const fn = async () => {
        attempts++
        if (attempts < 3) {
          throw new Error('Retry me')
        }
        return 'success'
      }

      const result = await retryAsync(fn, {
        maxAttempts: 3,
        initialDelay: 10
      })

      expect(result).toBe('success')
      expect(attempts).toBe(3)
    })

    it('should timeout async operations', async () => {
      const slowOperation = new Promise((resolve) => {
        const timer = setTimeout(resolve, 1000)
        // Clean up timer to avoid Jest warning
        return timer
      })

      await expect(
        withTimeout(slowOperation, 100, 'Too slow')
      ).rejects.toThrow('Too slow')
    }, 5000)
  })
})

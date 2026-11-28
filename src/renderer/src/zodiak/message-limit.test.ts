import { describe, expect, it } from 'vitest'
import { ApiError } from './api'
import { MESSAGE_INPUT_CAP, MESSAGE_MAX, messageLength, overLimitText, rateLimitText, rateLimitWait } from './message-limit'

describe('message limits', () => {
  it('counts characters like the server', () => {
    expect(messageLength('hi  \n ')).toBe(2)
    expect(messageLength('  hi')).toBe(4)
    expect(messageLength('😀😀')).toBe(2)
    expect(messageLength('é'.repeat(MESSAGE_MAX))).toBe(MESSAGE_MAX)
    // The input cap never blocks a valid message, even one made of emoji.
    expect('😀'.repeat(MESSAGE_MAX).length).toBeLessThanOrEqual(MESSAGE_INPUT_CAP)
    expect(overLimitText(MESSAGE_MAX + 3)).toBe('Messages can be at most 500 characters. Remove 3 to send.')
  })

  it('reads the wait from rate-limited sends', () => {
    expect(rateLimitWait(new ApiError('Too many requests.', 429, 'rate_limited', 4_200))).toBe(4_200)
    expect(rateLimitWait(new ApiError('Too many requests.', 429, 'rate_limited'))).toBe(1_000)
    expect(rateLimitWait(new ApiError('Not found.', 404))).toBeNull()
    expect(rateLimitWait(new Error('offline'))).toBeNull()
    expect(rateLimitText(4_200)).toBe("You're sending messages too fast. Try again in 5s.")
    expect(rateLimitText(10)).toBe("You're sending messages too fast. Try again in 1s.")
  })
})

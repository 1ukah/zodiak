import { describe, expect, it } from 'vitest'
import { slowDownBitrate } from './connection'

describe('slowDownBitrate', () => {
  it('lowers the highest preset under the server limit', () => {
    expect(slowDownBitrate(6_000_000, 4_500_000)).toBe(4_500_000)
  })

  it('lowers presets already under the server limit by a quarter', () => {
    expect(slowDownBitrate(4_000_000, 4_500_000)).toBe(3_000_000)
    expect(slowDownBitrate(1_000_000, 4_500_000)).toBe(750_000)
  })

  it('never returns zero, which would stop the video', () => {
    expect(slowDownBitrate(0, 0)).toBe(1)
  })
})

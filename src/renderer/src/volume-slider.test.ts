import { describe, expect, it } from 'vitest'
import { sliderPercent, sliderPosition, steppedPercent, VOLUME_SLIDER_MAX } from './volume-slider'

const percents = Array.from({ length: 201 }, (_, percent) => percent)

describe('volume slider', () => {
  it('maps the track ends to 0% and 200%, and 100% to position 707', () => {
    expect(sliderPercent(0)).toBe(0)
    expect(sliderPercent(VOLUME_SLIDER_MAX)).toBe(200)
    expect(sliderPosition(100)).toBe(707)
  })

  it('round-trips every percent', () => {
    for (const percent of percents) expect(sliderPercent(sliderPosition(percent))).toBe(percent)
  })

  it('steps one percent from every percent to its neighbor', () => {
    for (const percent of percents) {
      if (percent < 200) expect(sliderPercent(sliderPosition(steppedPercent(percent, 'ArrowUp')!))).toBe(percent + 1)
      if (percent > 0) expect(sliderPercent(sliderPosition(steppedPercent(percent, 'ArrowDown')!))).toBe(percent - 1)
    }
  })

  it('reaches 1% by dragging: the low end has several positions per percent', () => {
    expect(sliderPosition(1) - sliderPosition(0)).toBeGreaterThan(10)
    expect(sliderPosition(2) - sliderPosition(1)).toBeGreaterThan(10)
  })

  it('handles page and end keys, and ignores other keys', () => {
    expect(steppedPercent(95, 'PageUp')).toBe(105)
    expect(steppedPercent(5, 'PageDown')).toBe(0)
    expect(steppedPercent(50, 'Home')).toBe(0)
    expect(steppedPercent(50, 'End')).toBe(200)
    expect(steppedPercent(50, 'Enter')).toBeNull()
  })
})

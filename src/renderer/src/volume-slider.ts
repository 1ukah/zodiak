/**
 * Short volume sliders hold fewer pixels than the 201 values of 0–200%, so a
 * linear drag skips percents. These sliders run on a 0–1000 track mapped
 * quadratically to percent: the low end gets several positions per percent,
 * so dragging reaches 1%, and 100% sits at position 707. Only the slider
 * position changes; saved volumes and the applied gain stay in percent.
 */
export const VOLUME_SLIDER_MAX = 1000
const MAX_PERCENT = 200

/** Track position (0–1000) to the whole percent it shows. */
export function sliderPercent(position: number): number {
  const value = Number.isFinite(position) ? Math.max(0, Math.min(VOLUME_SLIDER_MAX, position)) : 0
  return Math.round(MAX_PERCENT * (value / VOLUME_SLIDER_MAX) ** 2)
}

/** Percent (0–200) to its track position. Every percent has its own position. */
export function sliderPosition(percent: number): number {
  const value = Number.isFinite(percent) ? Math.max(0, Math.min(MAX_PERCENT, Math.round(percent))) : 0
  return Math.round(VOLUME_SLIDER_MAX * Math.sqrt(value / MAX_PERCENT))
}

/** The percent a keyboard key moves to from `percent`, or null when the key is not a slider key. */
export function steppedPercent(percent: number, key: string): number | null {
  const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[key]
  if (step !== undefined) return Math.max(0, Math.min(MAX_PERCENT, percent + step))
  if (key === 'Home') return 0
  if (key === 'End') return MAX_PERCENT
  return null
}

export function volumeSliderPercent(input: HTMLInputElement): number {
  return sliderPercent(input.valueAsNumber)
}

export function setVolumeSlider(input: HTMLInputElement, percent: number): void {
  input.value = String(sliderPosition(percent))
  input.setAttribute('aria-valuetext', `${sliderPercent(input.valueAsNumber)}%`)
}

/** Makes `input` a 0–200% volume slider whose wheel and keys step one percent; changes fire `input`. */
export function volumeSlider(input: HTMLInputElement, percent = 100): HTMLInputElement {
  input.min = '0'
  input.max = String(VOLUME_SLIDER_MAX)
  input.step = '1'
  setVolumeSlider(input, percent)
  input.addEventListener('input', () => input.setAttribute('aria-valuetext', `${volumeSliderPercent(input)}%`))
  const moveTo = (next: number) => {
    if (next === volumeSliderPercent(input)) return
    setVolumeSlider(input, next)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  input.addEventListener('wheel', (event) => {
    if (input.disabled || event.deltaY === 0) return
    event.preventDefault()
    event.stopPropagation()
    moveTo(steppedPercent(volumeSliderPercent(input), event.deltaY < 0 ? 'ArrowUp' : 'ArrowDown')!)
  }, { passive: false })
  input.addEventListener('keydown', (event) => {
    // Alt+arrows belong to the grid tile (reordering).
    if (input.disabled || event.altKey || event.ctrlKey || event.metaKey) return
    const next = steppedPercent(volumeSliderPercent(input), event.key)
    if (next === null) return
    event.preventDefault()
    moveTo(next)
  })
  return input
}

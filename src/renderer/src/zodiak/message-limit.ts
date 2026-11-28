import { ApiError } from './api'

/** Mirrors `MESSAGE_MAX` in zodiak-api `crates/zodiak-core/src/validate.rs`. */
export const MESSAGE_MAX = 500
/** The counter appears when this many characters or fewer are left. */
const COUNTER_FROM = 50
/** `maxlength` counts UTF-16 units and a character takes at most two, so this never blocks a valid message. */
export const MESSAGE_INPUT_CAP = MESSAGE_MAX * 2

/** Characters as the server counts them: Unicode scalar values, without trailing whitespace. */
export function messageLength(text: string): number {
  return [...text.trimEnd()].length
}

export function overLimitText(length: number): string {
  return `Messages can be at most ${MESSAGE_MAX} characters. Remove ${length - MESSAGE_MAX} to send.`
}

export function rateLimitText(waitMs: number): string {
  return `You're sending messages too fast. Try again in ${Math.max(1, Math.ceil(waitMs / 1000))}s.`
}

/** The wait from a failed send, or `null` when the server did not rate-limit it. */
export function rateLimitWait(error: unknown): number | null {
  if (!(error instanceof ApiError) || error.status !== 429) return null
  return Math.max(1, error.retryAfterMs ?? 1000)
}

/** Character counter, length check and rate-limit cooldown for a message composer. */
export class ComposerLimit {
  private readonly counter = Object.assign(document.createElement('span'), { className: 'composer-counter', hidden: true })
  private until = 0
  private timer = 0

  constructor(
    private readonly input: HTMLTextAreaElement,
    /** Shows a message near the composer, or hides it with `null`. */
    private readonly show: (message: string | null) => void,
    /** Called when the cooldown starts or ends. */
    private readonly onChange: () => void,
    /** The text the composer sends for the input's value. */
    private readonly prepare: (value: string) => string = (value) => value,
  ) {
    input.maxLength = MESSAGE_INPUT_CAP
    input.after(this.counter)
    input.addEventListener('input', () => this.update())
  }

  get coolingDown(): boolean { return Date.now() < this.until }

  private length(): number { return messageLength(this.prepare(this.input.value)) }

  /** The draft cannot be sent now: it is too long or the user is sending too fast. */
  blocked(): boolean { return this.coolingDown || this.length() > MESSAGE_MAX }

  /** Refreshes the counter. Call after setting the input's value in code. */
  update(): void {
    const left = MESSAGE_MAX - this.length()
    this.counter.hidden = left > COUNTER_FROM
    this.counter.textContent = String(left)
    this.counter.classList.toggle('over', left < 0)
    this.counter.title = left < 0 ? `${-left} characters over the limit` : `${left} characters left`
  }

  /** Whether the draft can be sent now. If not, shows why. */
  check(): boolean {
    if (this.coolingDown) { this.show(rateLimitText(this.until - Date.now())); return false }
    const length = this.length()
    if (length > MESSAGE_MAX) { this.show(overLimitText(length)); return false }
    return true
  }

  /** Starts the cooldown if the send failed with 429. Returns whether it did. */
  handle(error: unknown): boolean {
    const wait = rateLimitWait(error)
    if (wait === null) return false
    this.until = Date.now() + wait
    window.clearInterval(this.timer)
    this.timer = window.setInterval(() => this.tick(), 250)
    this.show(rateLimitText(wait))
    this.onChange()
    return true
  }

  /** Ends the cooldown, for example after signing out. */
  reset(): void {
    window.clearInterval(this.timer)
    this.timer = 0
    this.until = 0
    this.update()
  }

  private tick(): void {
    if (this.coolingDown) { this.show(rateLimitText(this.until - Date.now())); return }
    window.clearInterval(this.timer)
    this.timer = 0
    this.show(null)
    this.onChange()
  }
}

// A small floating player for the watched screen while a text channel is open.
// It can be dragged anywhere and settles in the nearest corner of the window.
import { icon, labelButton } from './icons'
import { setBubbleVideo, type ScreenStream } from './session-loader'

export type BubbleCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
export interface Point { x: number; y: number }
export interface Size { width: number; height: number }
/** The area the bubble may cover, in viewport pixels. */
export interface Bounds { left: number; top: number; right: number; bottom: number }

export interface StreamBubbleState {
  /** A text channel or conversation fills the window instead of the call. */
  textView: boolean
  /** Not in a call, or the screen is already shown elsewhere (focus view, fullscreen, picture-in-picture). */
  blocked: boolean
  streams: readonly ScreenStream[]
  selectedId: string | null
}

const CORNERS: readonly BubbleCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const CORNER_KEY = 'zodiak.streamBubbleCorner'
/** Space between a resting bubble and the window edges. */
const MARGIN = 16
/** Pointer travel after which a press moves the bubble instead of opening the stream. */
const DRAG_THRESHOLD = 4

/** Keeps the bubble's top-left point inside the bounds, `margin` away from the edges where it fits. */
export function clampBubble(point: Point, size: Size, bounds: Bounds, margin = 0): Point {
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)))
  return {
    x: clamp(point.x, bounds.left + margin, bounds.right - size.width - margin),
    y: clamp(point.y, bounds.top + margin, bounds.bottom - size.height - margin),
  }
}

/** The corner nearest to the bubble's center. */
export function nearestCorner(point: Point, size: Size, bounds: Bounds): BubbleCorner {
  const top = point.y + size.height / 2 < (bounds.top + bounds.bottom) / 2
  const left = point.x + size.width / 2 < (bounds.left + bounds.right) / 2
  return `${top ? 'top' : 'bottom'}-${left ? 'left' : 'right'}`
}

/** The top-left point of a bubble resting in a corner. */
export function cornerPoint(corner: BubbleCorner, size: Size, bounds: Bounds, margin = MARGIN): Point {
  return clampBubble({
    x: corner.endsWith('left') ? -Infinity : Infinity,
    y: corner.startsWith('top') ? -Infinity : Infinity,
  }, size, bounds, margin)
}

/** The selected screen, else one being watched, else any shared screen. Your own screen is never shown. */
export function bubbleStream(streams: readonly ScreenStream[], selectedId: string | null): ScreenStream | undefined {
  const remote = streams.filter((stream) => !stream.local)
  return remote.find((stream) => stream.id === selectedId) ?? remote.find((stream) => stream.subscribed) ?? remote[0]
}

export class StreamBubble {
  private readonly element = Object.assign(document.createElement('div'), { id: 'stream-bubble', className: 'stream-bubble', hidden: true, tabIndex: 0 })
  private readonly video = Object.assign(document.createElement('video'), { autoplay: true, playsInline: true, muted: true })
  private readonly placeholder = Object.assign(document.createElement('div'), { className: 'stream-bubble-placeholder' })
  private readonly name = Object.assign(document.createElement('span'), { className: 'stream-bubble-name' })
  private readonly closeButton = Object.assign(document.createElement('button'), { type: 'button', className: 'stream-bubble-close' })
  private streamId: string | null = null
  /** The remote screens when the user closed the bubble; it stays closed until they change. */
  private dismissed: string | null = null
  private signature = ''
  private corner = loadCorner()
  private position: Point = { x: 0, y: 0 }
  private drag: { pointerId: number; startX: number; startY: number; offsetX: number; offsetY: number; moved: boolean } | null = null

  constructor(private readonly open: (streamId: string) => void) {
    this.element.setAttribute('role', 'button')
    this.placeholder.innerHTML = icon('monitor')
    this.placeholder.append(Object.assign(document.createElement('span'), { textContent: 'Click to watch' }))
    this.closeButton.innerHTML = icon('close')
    labelButton(this.closeButton, 'Close stream preview')
    this.element.append(this.video, this.placeholder, this.name, this.closeButton)
    document.body.append(this.element)
    this.closeButton.addEventListener('click', (event) => {
      event.stopPropagation()
      this.dismissed = this.signature
      this.hide()
    })
    this.element.addEventListener('keydown', (event) => {
      if (event.target !== this.element || (event.key !== 'Enter' && event.key !== ' ')) return
      event.preventDefault()
      if (this.streamId) this.open(this.streamId)
    })
    this.element.addEventListener('pointerdown', (event) => this.pointerDown(event))
    this.element.addEventListener('pointermove', (event) => this.pointerMove(event))
    this.element.addEventListener('pointerup', (event) => this.pointerUp(event, true))
    this.element.addEventListener('pointercancel', (event) => this.pointerUp(event, false))
    this.element.addEventListener('transitionend', () => this.element.classList.remove('is-snapping'))
    window.addEventListener('resize', () => { if (!this.element.hidden && !this.drag) this.place(false) })
  }

  update(state: StreamBubbleState): void {
    this.signature = state.streams.filter((stream) => !stream.local).map((stream) => stream.id).sort().join(' ')
    // Returning to the call, or a screen starting or ending, brings a closed bubble back.
    if (this.dismissed !== null && (!state.textView || this.dismissed !== this.signature)) this.dismissed = null
    const stream = state.textView && !state.blocked && this.dismissed === null ? bubbleStream(state.streams, state.selectedId) : undefined
    if (!stream) { this.hide(); return }
    this.streamId = stream.id
    this.video.hidden = !stream.subscribed
    this.placeholder.hidden = stream.subscribed
    this.name.textContent = stream.participantName
    const label = stream.subscribed ? `Return to ${stream.participantName}'s screen` : `Watch ${stream.participantName}'s screen`
    this.element.setAttribute('aria-label', label)
    this.element.title = `${label} · Drag to move`
    // Only this element draws the screen while the call is out of view.
    setBubbleVideo(stream.id, this.video)
    if (!this.element.hidden) return
    this.element.hidden = false
    this.place(false)
  }

  private hide(): void {
    this.streamId = null
    this.endDrag()
    if (this.element.hidden) return
    this.element.hidden = true
    setBubbleVideo(null, null)
  }

  private size(): Size {
    return { width: this.element.offsetWidth, height: this.element.offsetHeight }
  }

  private place(animate: boolean): void {
    this.moveTo(cornerPoint(this.corner, this.size(), windowBounds()), animate)
  }

  private moveTo(point: Point, animate: boolean): void {
    this.position = point
    this.element.classList.toggle('is-snapping', animate)
    this.element.style.transform = `translate(${point.x}px, ${point.y}px)`
  }

  private pointerDown(event: PointerEvent): void {
    if (event.button !== 0 || this.drag || this.closeButton.contains(event.target as Node)) return
    this.element.setPointerCapture(event.pointerId)
    this.drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: event.clientX - this.position.x, offsetY: event.clientY - this.position.y, moved: false }
  }

  private pointerMove(event: PointerEvent): void {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) return
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD) return
    drag.moved = true
    this.element.classList.add('is-dragging')
    this.moveTo(clampBubble({ x: event.clientX - drag.offsetX, y: event.clientY - drag.offsetY }, this.size(), windowBounds()), false)
  }

  private pointerUp(event: PointerEvent, completed: boolean): void {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) return
    this.endDrag()
    if (!drag.moved) {
      if (completed && this.streamId) this.open(this.streamId)
      return
    }
    this.corner = nearestCorner(this.position, this.size(), windowBounds())
    try { localStorage.setItem(CORNER_KEY, this.corner) } catch { /* Kept for this session. */ }
    this.place(true)
  }

  private endDrag(): void {
    if (this.drag && this.element.hasPointerCapture(this.drag.pointerId)) this.element.releasePointerCapture(this.drag.pointerId)
    this.drag = null
    this.element.classList.remove('is-dragging')
  }
}

/** The window below the app title bar. */
function windowBounds(): Bounds {
  const titlebar = document.querySelector('.app-titlebar')?.getBoundingClientRect().bottom ?? 0
  return { left: 0, top: Math.max(0, titlebar), right: document.documentElement.clientWidth, bottom: document.documentElement.clientHeight }
}

function loadCorner(): BubbleCorner {
  try {
    const saved = localStorage.getItem(CORNER_KEY)
    return CORNERS.find((corner) => corner === saved) ?? 'bottom-right'
  } catch { return 'bottom-right' }
}

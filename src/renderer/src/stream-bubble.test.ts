import { describe, expect, it } from 'vitest'
import { bubbleStream, clampBubble, cornerPoint, nearestCorner } from './stream-bubble'
import type { ScreenStream } from './session-loader'

const bounds = { left: 0, top: 32, right: 1000, bottom: 700 }
const size = { width: 320, height: 180 }

describe('stream bubble placement', () => {
  it('keeps the bubble inside the window while dragging', () => {
    expect(clampBubble({ x: -50, y: 0 }, size, bounds)).toEqual({ x: 0, y: 32 })
    expect(clampBubble({ x: 900, y: 900 }, size, bounds)).toEqual({ x: 680, y: 520 })
    expect(clampBubble({ x: 200, y: 300 }, size, bounds)).toEqual({ x: 200, y: 300 })
  })

  it('pins the bubble to the top-left edge when the window is smaller than it', () => {
    expect(clampBubble({ x: 50, y: 50 }, size, { left: 0, top: 0, right: 200, bottom: 100 }, 16)).toEqual({ x: 16, y: 16 })
  })

  it('rests each corner a margin away from the edges', () => {
    expect(cornerPoint('top-left', size, bounds, 16)).toEqual({ x: 16, y: 48 })
    expect(cornerPoint('top-right', size, bounds, 16)).toEqual({ x: 664, y: 48 })
    expect(cornerPoint('bottom-left', size, bounds, 16)).toEqual({ x: 16, y: 504 })
    expect(cornerPoint('bottom-right', size, bounds, 16)).toEqual({ x: 664, y: 504 })
  })

  it('snaps to the corner nearest the bubble center', () => {
    expect(nearestCorner({ x: 10, y: 40 }, size, bounds)).toBe('top-left')
    expect(nearestCorner({ x: 600, y: 60 }, size, bounds)).toBe('top-right')
    expect(nearestCorner({ x: 100, y: 400 }, size, bounds)).toBe('bottom-left')
    expect(nearestCorner({ x: 500, y: 300 }, size, bounds)).toBe('bottom-right')
  })

  it('snaps a dragged position back inside the window', () => {
    const dragged = clampBubble({ x: 2000, y: -400 }, size, bounds)
    expect(cornerPoint(nearestCorner(dragged, size, bounds), size, bounds, 16)).toEqual({ x: 664, y: 48 })
  })
})

describe('stream bubble stream', () => {
  const stream = (id: string, subscribed: boolean, local = false): ScreenStream =>
    ({ id, participantId: id, participantName: id, local, muted: false, subscribed }) as ScreenStream

  it('prefers the selected remote screen, then a watched one, then any shared one', () => {
    const streams = [stream('local:1', true, true), stream('remote:2', false), stream('remote:3', true)]
    expect(bubbleStream(streams, 'remote:2')?.id).toBe('remote:2')
    expect(bubbleStream(streams, null)?.id).toBe('remote:3')
    expect(bubbleStream(streams, 'local:1')?.id).toBe('remote:3')
    expect(bubbleStream([stream('remote:2', false)], null)?.id).toBe('remote:2')
  })

  it('never shows your own screen', () => {
    expect(bubbleStream([stream('local:1', true, true)], 'local:1')).toBeUndefined()
  })
})

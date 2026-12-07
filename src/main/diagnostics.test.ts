import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ append: vi.fn(), close: vi.fn(), open: vi.fn(() => 7), handlers: new Map<string, (...args: any[]) => any>() }))
vi.mock('electron', () => ({
  app: { getPath: () => '/data', getVersion: () => 'test', getGPUFeatureStatus: () => ({}), on: vi.fn() },
  ipcMain: { handle: (name: string, handler: (...args: any[]) => any) => mocks.handlers.set(name, handler), on: vi.fn() },
  powerMonitor: { on: vi.fn() }, shell: { showItemInFolder: vi.fn() },
}))
vi.mock('node:fs', () => ({ appendFileSync: mocks.append, closeSync: mocks.close, mkdirSync: vi.fn(), openSync: mocks.open }))
import { diagnostic, registerDiagnostics } from './diagnostics'
import { channels } from '../shared/types'

describe('diagnostic recording', () => {
  beforeEach(() => { mocks.append.mockReset(); mocks.close.mockClear() })
  it('records until stopped, redacts credentials, and retains valid JSON', () => {
    registerDiagnostics()
    const toggle = mocks.handlers.get(channels.diagnosticsToggle)!
    const status = mocks.handlers.get(channels.diagnosticsStatus)!
    expect(toggle().recording).toBe(true)
    diagnostic('test', { token: 'secret', nested: { ticket: 'secret' }, message: 'x'.repeat(10000) })
    const row = JSON.parse(mocks.append.mock.calls.at(-1)![1])
    expect(row.data.token).toBe('[redacted]')
    expect(row.data.nested.ticket).toBe('[redacted]')
    expect(row.data.message.length).toBe(8192)
    expect(status().recording).toBe(true)
    expect(toggle().recording).toBe(false)
    const count = mocks.append.mock.calls.length
    diagnostic('after.stop')
    expect(mocks.append).toHaveBeenCalledTimes(count)
    expect(status().path).toContain('.jsonl')
  })
  it('stops and reports a disk write failure', () => {
    const toggle = mocks.handlers.get(channels.diagnosticsToggle)!
    toggle()
    mocks.append.mockImplementationOnce(() => { throw new Error('disk full') })
    diagnostic('test')
    const state = mocks.handlers.get(channels.diagnosticsStatus)!()
    expect(state.recording).toBe(false)
    expect(state.error).toContain('disk full')
    expect(mocks.close).toHaveBeenCalled()
  })
})

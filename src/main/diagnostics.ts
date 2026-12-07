import { app, ipcMain, powerMonitor, shell } from 'electron'
import { appendFileSync, closeSync, mkdirSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { channels } from '../shared/types'

let fd: number | null = null
let path = ''
let error = ''
export function diagnostic(event: string, data?: unknown): void {
  if (fd === null) return
  try {
    const line = JSON.stringify({ time: new Date().toISOString(), event, data }, (key, value) => {
      if (/token|ticket|password|authorization|sdp|candidate|address/i.test(key)) return '[redacted]'
      if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack }
      return typeof value === 'string' ? value.slice(0, 8192) : value
    })
    appendFileSync(fd, line + '\n')
  } catch (cause) {
    error = String(cause)
    if (fd !== null) { try { closeSync(fd) } catch {} }
    fd = null
  }
}
function status() { return { recording: fd !== null, path, error } }
export function registerDiagnostics(): void {
  ipcMain.handle(channels.diagnosticsStatus, status)
  ipcMain.handle(channels.diagnosticsToggle, () => {
    if (fd !== null) {
      diagnostic('recording.stop')
      if (fd !== null) closeSync(fd)
      fd = null
    } else {
      error = ''
      try {
        const directory = join(app.getPath('userData'), 'diagnostics')
        mkdirSync(directory, { recursive: true })
        path = join(directory, `zodiak-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`)
        fd = openSync(path, 'ax')
        diagnostic('recording.start', { version: app.getVersion(), platform: process.platform, arch: process.arch, versions: process.versions, gpu: app.getGPUFeatureStatus() })
      } catch (cause) { error = String(cause) }
    }
    return status()
  })
  ipcMain.handle(channels.diagnosticsReveal, () => { if (path) shell.showItemInFolder(path) })
  ipcMain.on(channels.diagnosticsEvent, (_event, event: unknown, data: unknown) => {
    if (typeof event === 'string' && event.length < 200) diagnostic(`renderer.${event}`, data)
  })
  powerMonitor.on('suspend', () => diagnostic('power.suspend'))
  powerMonitor.on('resume', () => diagnostic('power.resume'))
  powerMonitor.on('lock-screen', () => diagnostic('power.lock-screen'))
  powerMonitor.on('unlock-screen', () => diagnostic('power.unlock-screen'))
  app.on('render-process-gone', (_event, _contents, details) => diagnostic('renderer.gone', details))
  app.on('child-process-gone', (_event, details) => diagnostic('process.gone', details))
  process.on('uncaughtExceptionMonitor', cause => diagnostic('process.uncaught', cause))
  app.on('will-quit', () => { diagnostic('app.quit'); if (fd !== null) closeSync(fd); fd = null })
  for (const level of ['warn', 'error'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => { diagnostic(`main.console.${level}`, args); original(...args) }
  }
}

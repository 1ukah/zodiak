export function diagnostic(event: string, data?: unknown): void {
  window.sharescreen.diagnostic(event, data)
}
export function initializeDiagnostics(): void {
  const toggle = document.getElementById('diagnostics-toggle') as HTMLButtonElement
  const reveal = document.getElementById('diagnostics-reveal') as HTMLButtonElement
  const note = document.getElementById('diagnostics-status')!
  const refresh = async () => {
    const state = await window.sharescreen.diagnosticsStatus()
    toggle.textContent = state.recording ? 'Stop recording logs' : 'Start recording logs'
    toggle.setAttribute('aria-pressed', String(state.recording))
    reveal.hidden = !state.path
    note.textContent = state.error || (state.path ? `${state.recording ? 'Recording' : 'Saved'}: ${state.path}` : '')
  }
  toggle.addEventListener('click', async () => {
    toggle.disabled = true
    try { await window.sharescreen.diagnosticsToggle(); await refresh(); diagnostic('environment', { online: navigator.onLine, userAgent: navigator.userAgent }) }
    catch (error) { note.textContent = String(error) }
    finally { toggle.disabled = false }
  })
  reveal.addEventListener('click', () => void window.sharescreen.diagnosticsReveal())
  void refresh()
  setInterval(() => { void refresh().catch(() => undefined) }, 2000)
  window.addEventListener('error', event => diagnostic('error', { message: event.message, stack: event.error?.stack }))
  window.addEventListener('unhandledrejection', event => diagnostic('unhandledrejection', String(event.reason)))
  for (const event of ['online', 'offline', 'beforeunload']) window.addEventListener(event, () => diagnostic(event))
  navigator.mediaDevices.addEventListener('devicechange', () => diagnostic('devices.changed'))
  for (const level of ['warn', 'error'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => { diagnostic(`console.${level}`, args.map(arg => arg instanceof Error ? { message: arg.message, stack: arg.stack } : String(arg))); original(...args) }
  }
}

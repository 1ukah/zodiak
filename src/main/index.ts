import { registerDiagnostics } from './diagnostics'
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, powerSaveBlocker, session, shell, Tray } from 'electron'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { channels, shareBitrateRangeFor, supportsShareQuality, type CaptureAccelerationStatus, type ShareBitrateMode, type ShareFrameRate, type SharePriority, type ShareResolution, type ShareStartRequest } from '../shared/types'
import { armCapture, cancelCapture, listSources, registerCaptureHandler, validateCaptureRequest } from './capture'
import { getPlatformCapabilities } from './platform'
import { startSystemAudio, stopSystemAudio, systemAudioAvailable } from './system-audio'
import { hardwareAccelerationEnabledSync, loadConfig, markVersionSeen, saveConfig } from './config'
import { removeLegacyData } from './legacy-data'
import { isRecord } from './parse'
import { settle } from './result'
import { registerZodiakIpc, stopZodiak } from './zodiak'
import { applyKeybinds, clearKeybinds, pauseKeybinds } from './keybinds'

// Electron enables Chromium's GPU pipeline by default. Users can turn it off in
// Settings > System (applied below, after userData is resolved); the renderer
// reports Chromium's video_encode feature state in the stream statistics.
app.setName('zodiak')
if (process.platform === 'win32') app.setAppUserModelId('app.zodiak')
// Playing <video> elements otherwise register a Windows media session, so
// media keys pressed in a game can pause streams instead of the user's player.
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling')
// A covered or minimized window stops painting (backgroundThrottling), but its
// process keeps normal priority and its timers keep running, so voice and the
// voice connection are not slowed down behind a game.
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
// The frameless window never shows a menu; skip building Electron's default
// one (and its reload/devtools accelerators) in installed builds.
if (app.isPackaged) Menu.setApplicationMenu(null)

// Installed Windows builds keep every app-managed file next to the executable,
// inside the directory the user selected in the installer. The Linux AppImage
// is a read-only image, so it keeps Electron's user folder (~/.config/zodiak).
// Development keeps its isolated profile so tests and local work never touch an
// installed profile.
if (app.isPackaged && process.platform === 'win32') {
  const dataDirectory = join(process.resourcesPath, '..', 'data')
  app.setPath('userData', dataDirectory)
  app.setPath('sessionData', join(dataDirectory, 'session'))
  app.setPath('logs', join(dataDirectory, 'logs'))
  app.setPath('crashDumps', join(dataDirectory, 'crash-dumps'))
}

// With hardware acceleration off, rendering and WebRTC video encode/decode all
// run on the CPU, so a saturated low-end GPU cannot stall the stream.
const hardwareAcceleration = hardwareAccelerationEnabledSync()
if (!hardwareAcceleration) {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-accelerated-video-encode')
  app.commandLine.appendSwitch('disable-accelerated-video-decode')
}

let sleepBlocker: number | null = null
let gpuInfoReady = false
let startupUpdateCheckScheduled = false
let updaterInitialized = false

async function loadUpdater() {
  const updater = await import('./updater')
  if (!updaterInitialized) {
    updaterInitialized = true
    updater.initializeUpdater(() => BrowserWindow.getAllWindows()[0] ?? null)
  }
  return updater
}

// Electron documents GPU feature status as valid only after this event.
app.on('gpu-info-update', () => { gpuInfoReady = true })

let cachedAppIcon: ReturnType<typeof nativeImage.createFromPath> | undefined
function appIcon() {
  // Windows can load ICO directly. Passing the 6032px source PNG here made
  // each window spend nearly two seconds synchronously preparing its icon.
  if (process.platform === 'win32') {
    return app.isPackaged
      ? join(process.resourcesPath, 'app-icon.ico')
      : join(__dirname, '../../build/icon.ico')
  }
  if (!cachedAppIcon) {
    cachedAppIcon = nativeImage.createFromPath(app.isPackaged
      ? join(process.resourcesPath, 'app-icon.png')
      : join(__dirname, '../../build/icon.png')).resize({ width: 256, height: 256 })
  }
  return cachedAppIcon
}

function splashLogo() {
  const svgPath = app.isPackaged
    ? join(process.resourcesPath, 'logo.svg')
    : join(__dirname, '../../build/logo.svg')
  return `data:image/svg+xml;base64,${readFileSync(svgPath).toString('base64')}`
}

function createSplash(): BrowserWindow {
  const splash = new BrowserWindow({
    width: 360,
    height: 220,
    show: false,
    frame: false,
    resizable: false,
    backgroundColor: '#14151a',
    title: 'zodiak',
    icon: appIcon(),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  splash.setMenuBarVisibility(false)
  void splash.loadURL(`data:text/html;charset=UTF-8,${encodeURIComponent(splashMarkup(splashLogo()))}`)
  return splash
}

function splashMarkup(brandIcon: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    :root { color-scheme: dark; } * { box-sizing: border-box; }
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:#14151a; color:#eeeef2; font:14px "Segoe UI",sans-serif; border:1px solid #34323f; -webkit-app-region:drag; }
    main { width:240px; } .brand { display:flex; align-items:center; flex-direction:column; margin-bottom:22px; }
    .mark { width:80px; height:100px; display:block; } .track { height:3px; overflow:hidden; border-radius:9px; background:#30303c; }
    .bar { width:42%; height:100%; border-radius:inherit; background:#a8a0ff; animation:loading 1.35s ease-in-out infinite; }
    #status { margin:9px 0 0; color:#898b9b; font-size:10px; text-align:center; }
    @keyframes loading { from { transform:translateX(-120%); } to { transform:translateX(340%); } }
    @media(prefers-reduced-motion:reduce) { .bar { animation:none; width:100%; opacity:.6; } }
  </style></head><body><main><div class="brand"><img class="mark" src="${brandIcon}" alt="" /></div><div class="track" role="progressbar" aria-label="Loading"><div class="bar"></div></div><p id="status" role="status">Starting…</p></main>
  <script>window.setSplashStatus = (message) => { document.getElementById('status').textContent = message }</script></body></html>`
}

function updateSplash(splash: BrowserWindow | null, message: string): void {
  if (!splash || splash.isDestroyed()) return
  void splash.webContents.executeJavaScript(`window.setSplashStatus?.(${JSON.stringify(message)})`, true).catch(() => undefined)
}

function createWindow(splash: BrowserWindow | null = null): void {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 920,
    minHeight: 640,
    show: false,
    backgroundColor: '#101114',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#9698a8', height: 32 },
    autoHideMenuBar: true,
    title: 'zodiak',
    icon: appIcon(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // There is no context menu to apply suggestions, so the spellchecker
      // would only cost memory and per-keystroke work in chat.
      spellcheck: false,
      // A window covered by a game stops painting, so it does not compete with
      // the game for the GPU. Voice keeps running: AudioWorklets and WebRTC use
      // their own threads, and the switches at the top keep the renderer's
      // priority and timers (see disable-renderer-backgrounding).
      backgroundThrottling: true,
    },
  })

  win.on('page-title-updated', (event) => {
    event.preventDefault()
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    // Chat links open in the user's browser; never navigate the app or launch
    // file/custom protocols from a message.
    try {
      const link = new URL(url)
      if (['https:', 'http:'].includes(link.protocol) && !link.username && !link.password) void shell.openExternal(link.href).catch(() => undefined)
    } catch { /* Ignore malformed links. */ }
    return { action: 'deny' }
  })
  const notifyFullscreen = (active: boolean): void => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(channels.windowFullscreenChanged, active)
  }
  win.on('enter-full-screen', () => notifyFullscreen(true))
  win.on('leave-full-screen', () => notifyFullscreen(false))
  const notifyVisibility = (visible: boolean): void => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(channels.windowVisibilityChanged, visible)
  }
  win.on('minimize', () => notifyVisibility(false))
  win.on('restore', () => notifyVisibility(true))
  win.on('hide', () => notifyVisibility(false))
  win.on('show', () => notifyVisibility(true))
  win.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.ELECTRON_RENDERER_URL
    if (devUrl && url.startsWith(devUrl)) return
    event.preventDefault()
  })

  win.webContents.on('preload-error', (_event, preloadPath, error) => {
    console.error(preloadPath, error)
  })

  win.webContents.on('did-start-loading', () => updateSplash(splash, 'Loading the interface…'))
  win.webContents.on('dom-ready', () => updateSplash(splash, 'Preparing screen sharing…'))

  let painted = false
  let rendererReady = false
  const showWindow = (): void => {
    if (win.isDestroyed() || !painted || !rendererReady) return
    clearTimeout(startupTimeout)
    ipcMain.removeListener(channels.rendererReady, onRendererReady)
    win.show()
    if (splash && !splash.isDestroyed()) splash.close()
    if (!startupUpdateCheckScheduled) {
      startupUpdateCheckScheduled = true
      void loadConfig().then(async config => {
        if (app.isPackaged && getPlatformCapabilities().automaticUpdates && config.checkForUpdatesOnStartup) await (await loadUpdater()).checkForUpdatesOnStartup()
      }).catch(error => console.warn('Could not check for updates:', error))
    }
  }
  const onRendererReady = (event: Electron.IpcMainEvent): void => {
    if (event.sender !== win.webContents) return
    rendererReady = true
    showWindow()
  }
  ipcMain.on(channels.rendererReady, onRendererReady)
  const startupTimeout = setTimeout(() => {
    // Keep a broken preload or renderer from leaving an endless splash.
    if (win.isDestroyed()) return
    rendererReady = true
    painted = true
    showWindow()
    void dialog.showMessageBox(win, { type: 'error', title: 'Startup is taking longer than expected', message: 'zodiak could not finish starting.', detail: 'Close the app and try opening it again.' })
  }, 20_000)
  win.once('ready-to-show', () => { painted = true; showWindow() })
  // Wayland can defer painting hidden surfaces. The readiness handshake still
  // prevents showing the interface before its settings and controls are ready.
  if (process.platform === 'linux') win.webContents.once('did-finish-load', () => { painted = true; showWindow() })

  win.on('closed', () => {
    cancelCapture()
    clearTimeout(startupTimeout)
    ipcMain.removeListener(channels.rendererReady, onRendererReady)
    if (splash && !splash.isDestroyed()) splash.close()
  })

  win.webContents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
    if (!isMainFrame || code === -3) return
    clearTimeout(startupTimeout)
    dialog.showErrorBox('Could not open zodiak', description)
    win.close()
  })

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function setSleepBlock(active: boolean): void {
  if (active) {
    if (sleepBlocker !== null && powerSaveBlocker.isStarted(sleepBlocker)) return
    sleepBlocker = powerSaveBlocker.start('prevent-display-sleep')
    return
  }
  if (sleepBlocker !== null && powerSaveBlocker.isStarted(sleepBlocker)) {
    powerSaveBlocker.stop(sleepBlocker)
  }
  sleepBlocker = null
}

function parseShareRequest(value: unknown): ShareStartRequest {
  if (!isRecord(value)) throw new Error('Choose a screen or window')
  if (typeof value.sourceId !== 'string' || value.sourceId.length === 0 || value.sourceId.length > 512) {
    throw new Error('Choose a screen or window')
  }
  if (typeof value.withAudio !== 'boolean') throw new Error('Invalid audio option')
  if (typeof value.blockDiscordAudio !== 'boolean') throw new Error('Invalid Discord audio option')
  if (!isRecord(value.quality)) throw new Error('Invalid share quality')
  const resolution = value.quality.resolution
  const frameRate = value.quality.frameRate
  const priority = value.quality.priority
  const bitrateMode = value.quality.bitrateMode
  const bitrate = value.quality.bitrate
  if (!isResolution(resolution) || !isFrameRate(frameRate) || !supportsShareQuality({ resolution, frameRate }) || !isPriority(priority) || !isBitrateMode(bitrateMode)) {
    throw new Error('This resolution and frame rate cannot be used together')
  }
  const bitrateRange = shareBitrateRangeFor({ resolution, frameRate })
  if (typeof bitrate !== 'number' || !Number.isInteger(bitrate) || bitrate < bitrateRange.min || bitrate > bitrateRange.max) {
    throw new Error('The fixed bitrate must be within the selected quality range')
  }
  if (value.blockDiscordAudio && !value.withAudio) throw new Error('Discord blocking requires system audio')
  validateCaptureRequest({ sourceId: value.sourceId, withAudio: value.withAudio, blockDiscordAudio: value.blockDiscordAudio })
  return {
    sourceId: value.sourceId,
    withAudio: value.withAudio,
    blockDiscordAudio: value.blockDiscordAudio,
    quality: { resolution, frameRate, priority, bitrateMode, bitrate },
  }
}

function isResolution(value: unknown): value is ShareResolution {
  return value === '480p' || value === '720p' || value === '1080p'
}

function isFrameRate(value: unknown): value is ShareFrameRate {
  return value === 30 || value === 60
}

function isBitrateMode(value: unknown): value is ShareBitrateMode {
  return value === 'dynamic' || value === 'fixed'
}

function isPriority(value: unknown): value is SharePriority {
  return value === 'quality' || value === 'framerate'
}

function captureAccelerationStatus(): CaptureAccelerationStatus {
  if (!gpuInfoReady) {
    return { ready: false, videoEncode: 'checking', videoDecode: 'checking', compositing: 'checking' }
  }
  const status = app.getGPUFeatureStatus()
  return {
    ready: true,
    videoEncode: status.video_encode,
    videoDecode: status.video_decode,
    compositing: status.gpu_compositing,
  }
}

function registerIpc(): void {
  ipcMain.handle(channels.getPlatformCapabilities, async () => {
    const capabilities = getPlatformCapabilities()
    const audio = capabilities.systemAudioCapture && await systemAudioAvailable()
    return { ...capabilities, systemAudioCapture: audio, discordAudioExclusion: audio }
  })
  ipcMain.handle(channels.getConfig, () => loadConfig())
  ipcMain.handle(channels.saveConfig, (event, payload: unknown) => settle(async () => {
    const previous = await loadConfig()
    const saved = await saveConfig(payload)
    if (app.isPackaged && getPlatformCapabilities().automaticUpdates && saved.updateChannel !== previous.updateChannel) {
      // Saving stays independent of network failures or a pending update prompt.
      void loadUpdater().then(updater => updater.requestUpdateCheck(true, saved.updateChannel))
        .catch(error => console.warn('Could not check the selected update channel:', error))
    }
    if (saved.hardwareAcceleration !== hardwareAcceleration && saved.hardwareAcceleration !== previous.hardwareAcceleration) {
      if (!event.sender.isDestroyed()) event.sender.send(channels.restartRequired, saved.hardwareAcceleration)
    }
    const failedKeybinds = applyKeybinds(saved.keybinds)
    if (failedKeybinds.length && !event.sender.isDestroyed()) event.sender.send(channels.keybindsFailed, failedKeybinds)
    return saved
  }))
  ipcMain.on(channels.pauseKeybinds, (_event, paused: unknown) => {
    if (typeof paused === 'boolean') pauseKeybinds(paused)
  })
  ipcMain.handle(channels.relaunchApp, () => { app.relaunch(); app.quit() })
  ipcMain.handle(channels.takeWhatsNew, async () => {
    const current = app.getVersion()
    const previous = await markVersionSeen(current)
    return previous === undefined || previous === current ? null : { current, previous }
  })
  ipcMain.handle(channels.checkForUpdates, (_event, channel: unknown) => settle(async () => {
    await (await loadUpdater()).requestUpdateCheck(true, channel)
    return true as const
  }))
  ipcMain.handle(channels.getUpdateState, async () => (await loadUpdater()).getUpdateState())
  ipcMain.handle(channels.updateAction, (_event, action: unknown) => settle(async () => {
    await (await loadUpdater()).performUpdateAction(action)
    return true as const
  }))
  ipcMain.handle(channels.listSources, () => settle(() => listSources()))
  ipcMain.handle(channels.prepareShare, (_event, payload: unknown) =>
    settle(async () => {
      const request = parseShareRequest(payload)
      // Audio is captured separately by the platform helper, which excludes
      // this app's process tree and prevents remote stream audio from looping.
      armCapture({ ...request, withAudio: false })
      return true as const
    }),
  )
  ipcMain.handle(channels.getCaptureAcceleration, () => captureAccelerationStatus())
  ipcMain.handle(channels.setSharing, (_event, payload: unknown) =>
    settle(async () => {
      if (typeof payload !== 'boolean') throw new Error('Invalid share state')
      setSleepBlock(payload)
      if (!payload) { cancelCapture(); stopSystemAudio() }
      return true as const
    }),
  )
  ipcMain.handle(channels.startSystemAudio, (event, excludeDiscord: unknown) =>
    settle(() => {
      if (typeof excludeDiscord !== 'boolean') throw new Error('Invalid Discord audio option')
      return startSystemAudio(event.sender, excludeDiscord)
    }),
  )
  ipcMain.handle(channels.stopSystemAudio, () =>
    settle(async () => {
      stopSystemAudio()
      return true as const
    }),
  )
  ipcMain.handle(channels.setWindowFullscreen, (event, payload: unknown) =>
    settle(async () => {
      if (typeof payload !== 'boolean') throw new Error('Invalid fullscreen state')
      const win = BrowserWindow.fromWebContents(event.sender)
      if (!win || win.isDestroyed()) throw new Error('Application window is unavailable')
      win.setFullScreen(payload)
      return payload
    }),
  )
}

function registerPermissions(): void {
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => {
    // clipboard-sanitized-write lets the renderer copy text (invite codes); reading the clipboard stays denied.
    // Notifications tell the user about mentions while zodiak is in the background.
    callback(permission === 'media' || permission === 'display-capture' || permission === 'speaker-selection' || permission === 'clipboard-sanitized-write' || permission === 'notifications')
  })
  registerCaptureHandler()
}

// Multiple launches must not create independent Chromium/GPU/audio process trees.
const primaryInstance = app.requestSingleInstanceLock()
if (!primaryInstance) app.quit()
function showMainWindow(): void {
  const win = BrowserWindow.getAllWindows().find(window => window.getBounds().width !== 360)
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
app.on('second-instance', showMainWindow)

let tray: Tray | null = null
function createTray(): void {
  tray = new Tray(appIcon())
  tray.setToolTip('zodiak')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open zodiak', click: showMainWindow },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]))
  tray.on('click', showMainWindow)
}
// Windows can leave a stale notification-area icon unless it is removed explicitly.
app.on('will-quit', () => { tray?.destroy(); tray = null; clearKeybinds() })

if (primaryInstance) app.whenReady().then(() => {
  void removeLegacyData()
  registerPermissions()
  registerDiagnostics()
  registerIpc()
  registerZodiakIpc()
  void loadConfig().then((config) => {
    const failed = applyKeybinds(config.keybinds)
    if (failed.length) console.warn('Could not register keybinds:', failed.join(', '))
  })
  createTray()
  const splash = createSplash()
  // Let the small splash paint before loading the main renderer and its modules.
  let splashStarted = false
  const showSplash = (): void => {
    if (splashStarted || splash.isDestroyed()) return
    splashStarted = true
    splash.show()
    createWindow(splash)
  }
  splash.once('ready-to-show', showSplash)
  // A hidden Wayland surface can wait for a compositor frame until it is mapped.
  if (process.platform === 'linux') splash.webContents.once('did-finish-load', showSplash)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  cancelCapture()
  setSleepBlock(false)
  stopSystemAudio()
  stopZodiak()
  app.quit()
})


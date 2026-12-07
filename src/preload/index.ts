import { contextBridge, ipcRenderer } from 'electron'
import type { GatewayEvent, MediaServerFrame } from '../shared/protocol'
import { channels, type SharescreenApi, type UpdateState } from '../shared/types'
import { zodiakChannels, type GatewayState, type ZodiakBridge } from '../shared/zodiak'

const api = {
  diagnosticsStatus: () => ipcRenderer.invoke(channels.diagnosticsStatus),
  diagnosticsToggle: () => ipcRenderer.invoke(channels.diagnosticsToggle),
  diagnosticsReveal: () => ipcRenderer.invoke(channels.diagnosticsReveal),
  diagnostic: (event, data) => ipcRenderer.send(channels.diagnosticsEvent, event, data),
  rendererReady: () => ipcRenderer.send(channels.rendererReady),
  getConfig: () => ipcRenderer.invoke(channels.getConfig),
  getPlatformCapabilities: () => ipcRenderer.invoke(channels.getPlatformCapabilities),
  saveConfig: (config) => ipcRenderer.invoke(channels.saveConfig, config),
  checkForUpdates: (channel) => ipcRenderer.invoke(channels.checkForUpdates, channel),
  getUpdateState: () => ipcRenderer.invoke(channels.getUpdateState),
  updateAction: (action) => ipcRenderer.invoke(channels.updateAction, action),
  onUpdateStateChanged: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, state: UpdateState): void => listener(state)
    ipcRenderer.on(channels.updateStateChanged, wrapped)
    return () => ipcRenderer.removeListener(channels.updateStateChanged, wrapped)
  },
  listSources: () => ipcRenderer.invoke(channels.listSources),
  prepareShare: (request) => ipcRenderer.invoke(channels.prepareShare, request),
  getCaptureAcceleration: () => ipcRenderer.invoke(channels.getCaptureAcceleration),
  setSharing: (active) => ipcRenderer.invoke(channels.setSharing, active),
  startSystemAudio: (excludeDiscord) => ipcRenderer.invoke(channels.startSystemAudio, excludeDiscord),
  stopSystemAudio: () => ipcRenderer.invoke(channels.stopSystemAudio),
  onSystemAudio: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: unknown): void => {
      if (payload instanceof Uint8Array) listener(payload)
    }
    ipcRenderer.on(channels.systemAudioData, wrapped)
    return () => ipcRenderer.removeListener(channels.systemAudioData, wrapped)
  },
  onSystemAudioError: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, message: unknown): void => {
      if (typeof message === 'string') listener(message)
    }
    ipcRenderer.on(channels.systemAudioError, wrapped)
    return () => ipcRenderer.removeListener(channels.systemAudioError, wrapped)
  },
  setWindowFullscreen: (active) => ipcRenderer.invoke(channels.setWindowFullscreen, active),
  onWindowFullscreenChanged: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, active: unknown): void => {
      if (typeof active === 'boolean') listener(active)
    }
    ipcRenderer.on(channels.windowFullscreenChanged, wrapped)
    return () => ipcRenderer.removeListener(channels.windowFullscreenChanged, wrapped)
  },
  onWindowVisibilityChanged: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, visible: unknown): void => {
      if (typeof visible === 'boolean') listener(visible)
    }
    ipcRenderer.on(channels.windowVisibilityChanged, wrapped)
    return () => ipcRenderer.removeListener(channels.windowVisibilityChanged, wrapped)
  },
  onRestartRequired: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, hardwareAcceleration: unknown): void => {
      if (typeof hardwareAcceleration === 'boolean') listener(hardwareAcceleration)
    }
    ipcRenderer.on(channels.restartRequired, wrapped)
    return () => ipcRenderer.removeListener(channels.restartRequired, wrapped)
  },
  relaunchApp: () => ipcRenderer.invoke(channels.relaunchApp),
  takeWhatsNew: () => ipcRenderer.invoke(channels.takeWhatsNew),
  onKeybind: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, action: unknown): void => {
      if (action === 'mute' || action === 'deafen') listener(action)
    }
    ipcRenderer.on(channels.keybindPressed, wrapped)
    return () => ipcRenderer.removeListener(channels.keybindPressed, wrapped)
  },
  onKeybindsFailed: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, actions: unknown): void => {
      if (Array.isArray(actions)) listener(actions.filter((action) => action === 'mute' || action === 'deafen'))
    }
    ipcRenderer.on(channels.keybindsFailed, wrapped)
    return () => ipcRenderer.removeListener(channels.keybindsFailed, wrapped)
  },
  pauseKeybinds: (paused) => ipcRenderer.send(channels.pauseKeybinds, paused),
} satisfies SharescreenApi

contextBridge.exposeInMainWorld('sharescreen', api)

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: Electron.IpcRendererEvent, payload: T): void => listener(payload)
  ipcRenderer.on(channel, wrapped)
  return () => ipcRenderer.removeListener(channel, wrapped)
}

const zodiak = {
  session: () => ipcRenderer.invoke(zodiakChannels.session),
  login: (request) => ipcRenderer.invoke(zodiakChannels.login, request),
  register: (request) => ipcRenderer.invoke(zodiakChannels.register, request),
  logout: (everywhere) => ipcRenderer.invoke(zodiakChannels.logout, everywhere),
  request: (request) => ipcRenderer.invoke(zodiakChannels.request, request),
  onEvent: (listener) => subscribe<GatewayEvent>(zodiakChannels.event, listener),
  onGatewayState: (listener) => subscribe<GatewayState>(zodiakChannels.gatewayState, listener),
  onSignedOut: (listener) => subscribe<void>(zodiakChannels.signedOut, () => listener()),
  media: {
    connect: (channelId) => ipcRenderer.invoke(zodiakChannels.mediaConnect, channelId),
    send: (frame) => ipcRenderer.send(zodiakChannels.mediaSend, frame),
    disconnect: () => ipcRenderer.invoke(zodiakChannels.mediaDisconnect),
    onFrame: (listener) => subscribe<MediaServerFrame>(zodiakChannels.mediaFrame, listener),
    onClosed: (listener) => subscribe<string>(zodiakChannels.mediaClosed, listener),
  },
} satisfies ZodiakBridge

contextBridge.exposeInMainWorld('zodiak', zodiak)

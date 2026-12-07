import { initializeDiagnostics, diagnostic } from './diagnostics'
import { KEYBIND_ACTIONS, PORTAL_SOURCE_ID, shareBitrateRangeFor, supportsShareQuality, type AppConfig, type CaptureAccelerationStatus, type DesktopSourceInfo, type KeybindAction, type Keybinds, type PlatformCapabilities, type ShareBitrateMode, type ShareFrameRate, type SharePriority, type ShareQuality, type ShareResolution } from '../../shared/types'
import type { DirectMessage, User } from '../../shared/protocol'
import { DirectMessages } from './direct-messages'
import { acceleratorFromKey, formatAccelerator } from './keybinds'
import { api } from './zodiak/api'
import { ZodiakUi } from './zodiak/ui'
import { linkProfile, ProfileCard } from './zodiak/profile'
import { hideStream, joinRoom, leaveRoom, publishScreen, resumeRemoteAudio, selectStream, setGridVideos, setRemoteAudioOutputDevice, setRemoteAudioVolume, setStageVideoVisible, setStreamMuted, setStreamVolume, setTelemetryEnabled, supportsRemoteAudioOutputSelection, unpublishScreen, updateDisplayName, watchStream, type Presence, type RoomParticipant, type ScreenStream, type SessionHooks, type StreamMetric, type StreamTelemetry } from './session-loader'
import { avatarHue, initials, makeAvatar } from './avatar'
import { hydrateIcons, icon, labelButton, setButtonIcon } from './icons'
import { configureVoice, setVoiceInputVolume, setVoiceMuted, setVoiceDeafened, setVoiceParticipantMuted, setVoiceParticipantVolume, setMicrophoneTestActive } from './session-loader'
import type { VoiceState } from './voice'
import type { LoopbackSettings, MicrophoneLoopback } from './microphone-loopback'
import { setViewerFocused, setViewerVisible, setVoiceInputLevelReporting } from './session-loader'
import { initializeUpdateUI } from './update-ui'
import { showWhatsNew } from './whats-new'
import { VoiceError } from './media/voice-error'
import { setVolumeSlider, volumeSlider, volumeSliderPercent } from './volume-slider'
import { createVoiceMemberColumn } from './voice-member-column'
import { StreamBubble } from './stream-bubble'

hydrateIcons()
const syncVoiceMemberColumn = createVoiceMemberColumn()
// Clicking the bubble returns from a text channel to the call, focused on its screen.
const streamBubble = new StreamBubble((id) => {
  gridView = false; selectedStreamId = id; watchStream(id); selectStream(id)
  zodiak.showVoice()
})

const listNote = byId('list-note', HTMLParagraphElement)
const roomList = elementById('room-list')
const workspaceRail = document.querySelector<HTMLElement>('.workspace-rail')!
const nameInput = byId('display-name', HTMLInputElement)
const roomTitle = byId('room-title', HTMLHeadingElement)
const hearButton = byId('hear-audio', HTMLButtonElement)
const fullscreenButton = byId('fullscreen', HTMLButtonElement)
const fullscreenFocusButton = byId('fullscreen-focus', HTMLButtonElement)
const popOutButton = byId('pop-out', HTMLButtonElement)
const theaterButton = byId('theater', HTMLButtonElement)
const shareButton = byId('share', HTMLButtonElement)
const hideMyScreenButton = byId('hide-my-screen', HTMLButtonElement)
const stopButton = byId('stop-live', HTMLButtonElement)
initializeDiagnostics()
const leaveButton = byId('leave', HTMLButtonElement)
const stage = elementById('stage')
const stageWrap = elementById('stage-wrap')
const video = byId('stage-video', HTMLVideoElement)
const streamGrid = elementById('stream-grid')
const focusedStreamViewers = Object.assign(document.createElement('div'), { className: 'stream-viewers', id: 'focused-stream-viewers', hidden: true })
stageWrap.append(focusedStreamViewers)
for (const event of ['pointerdown', 'click', 'keydown']) focusedStreamViewers.addEventListener(event, event => event.stopPropagation())
const focusedStreamVolume = byId('focused-stream-volume', HTMLDivElement)
const focusedStreamVolumeInput = byId('focused-stream-volume-input', HTMLInputElement)
const focusedStreamVolumeValue = byId('focused-stream-volume-value', HTMLOutputElement)
const focusedStreamMuteButton = byId('focused-stream-mute', HTMLButtonElement)
const focusedStreamHideButton = byId('focused-stream-hide', HTMLButtonElement)
const audioRack = elementById('remote-audio-rack')
const waiting = elementById('waiting')
const waitingMessage = byId('waiting-message', HTMLParagraphElement)
const stageNote = byId('stage-note', HTMLParagraphElement)
const streamMetrics = elementById('stream-metrics')
const hostMetrics = byId('host-metrics', HTMLElement)
const viewerMetrics = byId('viewer-metrics', HTMLElement)
const membersPanel = elementById('members-panel')
const membersCount = byId('members-count', HTMLSpanElement)
const membersList = elementById('members-list')
const participantAudio = Object.assign(document.createElement('div'), { id: 'participant-audio', className: 'participant-audio', popover: 'manual' })
const participantAudioMute = Object.assign(document.createElement('button'), { type: 'button', className: 'focused-stream-mute' })
const participantAudioSlider = volumeSlider(Object.assign(document.createElement('input'), { id: 'participant-audio-volume', type: 'range' }))
const participantAudioValue = Object.assign(document.createElement('output'), { value: '100%' })
participantAudioValue.htmlFor = participantAudioSlider.id
participantAudio.setAttribute('role', 'group')
participantAudio.append(participantAudioMute, participantAudioSlider, participantAudioValue)
let participantAudioId: string | null = null
const picker = byId('picker', HTMLDialogElement)
const pickerForm = byId('picker-form', HTMLFormElement)
const refreshButton = byId('refresh-sources', HTMLButtonElement)
const sourcesEl = elementById('sources')
const audioInput = byId('system-audio', HTMLInputElement)
const blockDiscordInput = byId('block-discord-audio', HTMLInputElement)
const resolutionInput = byId('share-resolution', HTMLSelectElement)
const frameRateInput = byId('share-framerate', HTMLSelectElement)
const priorityInput = byId('share-priority', HTMLSelectElement)
const bitrateModeInput = byId('share-bitrate-mode', HTMLSelectElement)
const fixedBitrateField = byId('fixed-bitrate-field', HTMLLabelElement)
const bitrateInput = byId('share-bitrate', HTMLInputElement)
const bitrateValue = byId('share-bitrate-value', HTMLOutputElement)
const pickerNote = byId('picker-note', HTMLParagraphElement)
const goLiveButton = byId('go-live', HTMLButtonElement)
const cancelShareButton = byId('cancel-share', HTMLButtonElement)
const audioOutputInput = byId('audio-output', HTMLSelectElement)
const refreshAudioOutputButton = byId('refresh-audio-output', HTMLButtonElement)
const audioVolumeInput = byId('audio-volume', HTMLInputElement)
const audioVolumeValue = byId('audio-volume-value', HTMLOutputElement)
const audioOutputNote = byId('audio-output-note', HTMLParagraphElement)
const showStreamStatisticsInput = byId('show-stream-statistics', HTMLInputElement)
const checkForUpdatesOnStartupInput = byId('check-for-updates-on-startup', HTMLInputElement)
// Beta is paused; every build follows Stable.
// const updateChannelInput = byId('update-channel', HTMLSelectElement)
const hardwareAccelerationInput = byId('hardware-acceleration', HTMLInputElement)
const voiceEnabledInput = byId('voice-enabled', HTMLInputElement)
const noiseSuppressionInput = byId('voice-noise-suppression', HTMLInputElement)
const suppressionStrengthInput = byId('voice-suppression-strength', HTMLInputElement)
const suppressionStrengthValue = byId('voice-suppression-strength-value', HTMLOutputElement)
const echoCancellationInput = byId('voice-echo-cancellation', HTMLInputElement)
const autoGainControlInput = byId('voice-auto-gain-control', HTMLInputElement)
const noiseGateInput = byId('voice-noise-gate', HTMLInputElement)
const autoSensitivityInput = byId('voice-auto-sensitivity', HTMLInputElement)
const sensitivityInput = byId('voice-input-sensitivity', HTMLInputElement)
const sensitivityValue = byId('voice-input-sensitivity-value', HTMLOutputElement)
const sensitivityMeter = byId('voice-input-level', HTMLElement)
const sensitivityStatus = byId('voice-gate-status', HTMLOutputElement)
const voiceInput = byId('voice-input', HTMLSelectElement)
const voiceInputNote = byId('voice-input-note', HTMLParagraphElement)
const refreshVoiceInputButton = byId('refresh-voice-input', HTMLButtonElement)
const voiceLoopbackButton = byId('voice-loopback', HTMLButtonElement)
let microphoneLoopback: MicrophoneLoopback | null = null
let loopbackRequested = false
let loopbackRequest = 0
let voiceState: VoiceState = { enabled: true, muted: true, deafened: false, busy: false, participants: [] }
const voiceInputVolume = byId('voice-input-volume', HTMLInputElement)
const voiceInputVolumeValue = byId('voice-input-volume-value', HTMLOutputElement)
const settingsDialog = byId('settings-dialog', HTMLDialogElement)
const restartDialog = byId('restart-dialog', HTMLDialogElement)
const settingsNote = byId('settings-note', HTMLParagraphElement)
const roomSidebar = byId('room-sidebar', HTMLElement)
const participantGrid = elementById('participant-grid')
let savedConfig: AppConfig | null = null
let capabilities: PlatformCapabilities = { capturePicker: 'application', systemAudioCapture: false, discordAudioExclusion: false, automaticUpdates: false }
let joining = false
// Session callbacks arrive before connect() resolves. Commit their state to
// the room UI together, instead of painting a partially joined lobby.
let joiningSession = false
let publishing = false
let sourcesRequest = 0
let showStatistics = false

// The voice channel ID while connected. Until zodiak-media exists, it is also the LiveKit room name.
let currentRoom: string | null = null
let selectedSourceId: string | null = null
let connection: Presence = 'offline'
/** Delays between attempts to rejoin a dropped call, about a minute in total. */
const REJOIN_DELAYS_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000]
/** Set while rejoining a dropped call. Joining, leaving, or signing out replaces or clears it. */
let rejoining: { channelId: string } | null = null
let streams: ScreenStream[] = []
let participants: RoomParticipant[] = []
let selectedStreamId: string | null = null
let hideLocalPreview = false
let gridView = false
let telemetry: StreamTelemetry = {}
let captureAccelerationStatus: CaptureAccelerationStatus | null = null
let lastGridSignature = ''
let gridVideos = new Map<string, HTMLVideoElement>()
let selectedAudioOutput = 'default'
let windowFullscreen = false
let screenControlsVisible = false
let screenControlsTimer: number | null = null
// Keyed by participant: a re-shared screen is a new stream but keeps the same
// audio level in the session, so the sliders must show that level too.
const streamVolumes = new Map<string, number>()
const STREAM_ORDER_KEY = 'zodiak.streamOrder'
/** Participant IDs in the order the user arranged the overview tiles. */
let streamOrder: string[] = loadStreamOrder()
let draggedTileId: string | null = null
/** People in voice whose saved "mute for you" was already applied in this call. */
const voiceMuteApplied = new Set<string>()
const VOICE_INPUT_KEY = 'zodiak.voiceInput'
/** The microphone and headphone state the user chose last. It is kept between calls and app starts. */
let voicePreference = loadVoicePreference()
const showChatBubblesInput = byId('show-chat-bubbles', HTMLInputElement)
const keybindNote = byId('keybind-note', HTMLParagraphElement)
/** Keybinds shown in settings; saved with the other settings. */
let keybindDraft: Keybinds = { mute: '', deafen: '' }
let recordingKeybind: KeybindAction | null = null
let keybindStopped: { action: KeybindAction; at: number } | null = null
let zodiak: ZodiakUi
const chat = new DirectMessages({
  send: (recipientId, text, nonce) => api<DirectMessage>('POST', `/v1/users/${recipientId}/messages`, { content: text, nonce }),
  avatar: (name) => makeAvatar(name),
  self: () => zodiak?.user()?.id ?? null,
  nameOf: (id) => zodiak?.displayName(id),
  onShow: (conversation) => zodiak.showConversation(conversation),
  onUnread: () => renderMembers(),
})

const hooks: SessionHooks = {
  onVoice: (state) => { voiceState = state; syncVoiceUI(); if (!loopbackRequested && settingsDialog.open) showInputLevel(state.inputLevel) },
  onRoomLost: (reason, retry) => {
    diagnostic('room.lost', { reason, retry })
    const channelId = currentRoom
    resetRoomState()
    if (retry && channelId) void rejoin(channelId, reason)
    else showNote(stageNote, reason, 'error')
    zodiak.voiceChanged(); renderChrome()
  },
  onConnection: (state) => {
    connection = state === 'connecting' && rejoining ? 'reconnecting' : state
    renderChrome()
  },
  onViewers: () => renderChrome(),
  onParticipants: (next) => {
    // SDK events and server roster polls can list the same people in different
    // orders. Normalize both before comparing so polls do not shuffle/rebuild UI.
    const ordered = [...next].sort(compareParticipants)
    if (ordered.length === participants.length && ordered.every((participant, index) => {
      const previous = participants[index]
      return participant.id === previous.id && participant.name === previous.name && participant.local === previous.local
    })) return
    participants = ordered
    applySavedVoiceMutes(ordered)
    renderMembers()
    renderChrome()
  },
  onStreams: (next) => {
    // Opening the overview is safe: unpublished/unselected cards do not have
    // a media track attached, so they consume neither video decode nor audio.
    const selected = selectedStreamId ? next.find((stream) => stream.id === selectedStreamId) : undefined
    const streamsChanged = next.length !== streams.length || next.some(stream => !streams.some(previous => previous.id === stream.id))
    if (streamsChanged && ((next.length > 1 && (!selected || selected.local)) || (next.some((stream) => !stream.local) && streams.length === 0))) gridView = true
    streams = next
    if (!next.some((stream) => stream.local)) hideLocalPreview = false
    // The watched screen ended or its owner left: return to the overview so
    // every remaining stream stays visible and clickable.
    if (selectedStreamId && !streams.some((stream) => stream.id === selectedStreamId)) { selectedStreamId = null; gridView = true }
    if (!selectedStreamId && next.some((stream) => stream.local)) selectBestStream()
    renderMembers()
    renderChrome()
  },
  onTelemetry: (next) => {
    telemetry = next
    renderTelemetry()
  },
  onAudioBlocked: (blocked) => {
    hearButton.hidden = !blocked
  },
  onError: (message) => showNote(stageNote, message, 'error'),
}

void boot().catch((error) => {
  showNote(listNote, `Could not start: ${messageOf(error)}`, 'error')
  window.sharescreen?.rendererReady()
})

async function boot(): Promise<void> {
  if (!window.sharescreen || !window.zodiak) throw new Error('The app bridge is missing')
  zodiak = new ZodiakUi({
    currentVoiceChannel: () => currentRoom,
    joinVoice: (channel) => onJoin(channel.id),
    leaveVoice: async (reason) => {
      if (!currentRoom) return
      await onLeave()
      if (reason) showNote(stageNote, reason, 'warn')
    },
    layoutChanged: () => renderChrome(),
    userChanged: (user) => syncAccount(user),
    settingsFailed: (message) => showNote(currentRoom ? stageNote : listNote, message, 'error'),
    textChannelSelected: () => chat.showChannel(),
    openConversation: (userId) => chat.open(userId),
  })
  new ProfileCard(zodiak.store, (userId) => chat.open(userId))
  window.zodiak.onEvent((event) => { if (event.t === 'DIRECT_MESSAGE_CREATE') chat.receive(event.d) })
  window.zodiak.onGatewayState((state) => chat.setConnection(state === 'ready'))
  const [config, platformCapabilities] = await Promise.all([window.sharescreen.getConfig(), window.sharescreen.getPlatformCapabilities()])
  capabilities = platformCapabilities
  fillForm(config)
  bind()
  initializeUpdateUI(window.sharescreen)
  syncSystemAudioControls()
  syncAudioControls()
  renderChrome()
  window.sharescreen.rendererReady()
  void showWhatsNew(window.sharescreen).catch((error: unknown) => console.error('What\'s new failed', error))
  await zodiak.start()
}

/** The account display name is also the voice name. */
function syncAccount(user: User | null): void {
  if (!user) chat.clear()
  if (!user || !savedConfig) return
  nameInput.value = user.display_name
  elementById('profile-name').textContent = user.display_name
  linkProfile(elementById('profile-avatar'), user.id)
  linkProfile(elementById('profile-name'), user.id)
  elementById('profile-avatar').textContent = initials(user.display_name)
  elementById('profile-avatar').style.setProperty('--avatar-hue', String(avatarHue(user.display_name)))
  if (savedConfig.displayName === user.display_name) return
  savedConfig = { ...savedConfig, displayName: user.display_name }
  void window.sharescreen.saveConfig(savedConfig).then((saved) => { if (saved.ok) savedConfig = saved.value })
  if (currentRoom) void updateDisplayName(user.display_name).catch(() => undefined)
}

function bind(): void {
  document.body.append(participantAudio)
  participantAudioMute.addEventListener('click', () => {
    if (!participantAudioId) return
    const state = voiceState.participants.find(person => person.id === participantAudioId)
    setVoiceParticipantMuted(participantAudioId, !state?.locallyMuted)
    zodiak.savePerson(participantAudioId, { voice_muted: !state?.locallyMuted })
  })
  participantAudioSlider.addEventListener('input', () => {
    if (!participantAudioId) return
    const id = participantAudioId
    const volume = volumeSliderPercent(participantAudioSlider) / 100
    setVoiceParticipantVolume(id, volume)
    const wasMuted = voiceState.participants.find(person => person.id === id)?.locallyMuted === true
    if (wasMuted) setVoiceParticipantMuted(id, false)
    zodiak.savePerson(id, wasMuted ? { voice_volume: volume, voice_muted: false } : { voice_volume: volume })
  })
  const dismissParticipantAudio = (event: Event) => {
    const target = event.target
    if (target instanceof Element && !participantAudio.contains(target) && !target.closest('.member-voice-mute, .voice-status-button')) closeParticipantAudio()
  }
  document.addEventListener('pointerdown', dismissParticipantAudio)
  document.addEventListener('click', dismissParticipantAudio)
  document.addEventListener('focusin', dismissParticipantAudio)
  window.addEventListener('resize', positionParticipantAudio)
  // The panel docks inside the scrolling channel list, so listen for any scroll.
  document.addEventListener('scroll', positionParticipantAudio, true)
  const settingsTabs = [...settingsDialog.querySelectorAll<HTMLButtonElement>('[data-settings-tab]')]
  settingsTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectSettingsTab(tab.dataset.settingsTab!))
    tab.addEventListener('keydown', (event) => {
      const next = event.key === 'ArrowDown' ? (index + 1) % settingsTabs.length :
        event.key === 'ArrowUp' ? (index + settingsTabs.length - 1) % settingsTabs.length :
        event.key === 'Home' ? 0 : event.key === 'End' ? settingsTabs.length - 1 : -1
      if (next < 0) return
      event.preventDefault()
      settingsTabs[next].click()
      settingsTabs[next].focus()
    })
  })
  document.querySelectorAll<HTMLButtonElement>('[data-settings]').forEach((button) => button.addEventListener('click', () => openSettings()))
  elementById('lobby-settings').addEventListener('click', openSettings)
  document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach((button) => button.addEventListener('click', () => byId(button.dataset.close!, HTMLDialogElement).close()))
  settingsDialog.addEventListener('close', () => { stopKeybindRecording(); setVoiceInputLevelReporting(false); stopMicrophoneTest(); if (savedConfig) { fillForm(savedConfig); void previewVoiceSettings() } })
  window.addEventListener('pagehide', stopMicrophoneTest)
  byId('save-settings', HTMLButtonElement).addEventListener('click', async () => {
    const button = byId('save-settings', HTMLButtonElement)
    button.disabled = true
    try {
      const name = nameInput.value.trim()
      const account = zodiak.user()
      if (account && name !== account.display_name) {
        try { await zodiak.updateDisplayName(name) }
        catch (error) { showNote(settingsNote, messageOf(error), 'error'); return }
      }
      const saved = await persistConfig()
      if (!saved) return
      if (currentRoom) {
        try { await configureVoice({ enabled: saved.voiceEnabled, inputDeviceId: saved.voiceInputDeviceId, inputVolume: saved.voiceInputVolume, noiseSuppression: saved.voiceNoiseSuppression, suppressionStrength: saved.voiceSuppressionStrength, echoCancellation: saved.voiceEchoCancellation, autoGainControl: saved.voiceAutoGainControl, noiseGate: saved.voiceNoiseGate, autoInputSensitivity: saved.voiceAutoInputSensitivity, inputSensitivity: saved.voiceInputSensitivity }) }
        catch (error) { showNote(settingsNote, `Settings saved. ${messageOf(error)}`, 'error'); return }
      }
      settingsDialog.close()
    }
    finally { button.disabled = false }
  })
  byId('check-for-updates', HTMLButtonElement).addEventListener('click', async () => {
    const button = byId('check-for-updates', HTMLButtonElement)
    button.disabled = true
    try {
      clearNote(settingsNote)
      const result = await window.sharescreen.checkForUpdates('stable') // updateChannelInput.value === 'beta' ? 'beta' : 'stable'
      if (!result.ok) showNote(settingsNote, result.error, 'error')
    } finally { button.disabled = false }
  })
  byId('confirm-restart', HTMLButtonElement).addEventListener('click', (event) => {
    (event.currentTarget as HTMLButtonElement).disabled = true
    void window.sharescreen.relaunchApp()
  })
  elementById('exit-focus').addEventListener('click', () => void exitFocusView())
  picker.addEventListener('cancel', (event) => { event.preventDefault(); if (!publishing) closePicker() })
  shareButton.addEventListener('click', () => void openPicker())
  fullscreenButton.addEventListener('click', () => void toggleFullscreen())
  fullscreenFocusButton.addEventListener('click', () => void toggleFullscreen())
  popOutButton.addEventListener('click', () => void popOutVideo())
  theaterButton.addEventListener('click', () => {
    setTheater(!document.body.classList.contains('theater'))
  })
  hideMyScreenButton.addEventListener('click', () => {
    hideLocalPreview = !hideLocalPreview
    if (hideLocalPreview) gridView = true
    selectBestStream()
    renderChrome()
  })
  stageWrap.addEventListener('pointermove', revealScreenControls)
  stageWrap.addEventListener('pointerdown', revealScreenControls)
  stageWrap.addEventListener('focusin', revealScreenControls)
  video.addEventListener('click', () => {
    if (streams.length && participants.length > 1) { gridView = true; renderChrome() }
  })
  for (const event of ['enterpictureinpicture', 'leavepictureinpicture']) video.addEventListener(event, () => renderChrome())
  volumeSlider(focusedStreamVolumeInput)
  focusedStreamVolumeInput.addEventListener('input', syncFocusedStreamVolume)
  for (const slider of [audioVolumeInput, voiceInputVolume]) fineTuneOnWheel(slider)
  // These overlays sit above a clickable video. Stop the whole pointer/click
  // sequence here so no control interaction can also switch to the grid.
  for (const eventName of ['pointerdown', 'click']) focusedStreamVolume.addEventListener(eventName, (event) => event.stopPropagation())
  focusedStreamMuteButton.addEventListener('click', (event) => {
    event.stopPropagation()
    const stream = streams.find((candidate) => candidate.id === selectedStreamId)
    if (!stream || stream.local) return
    muteStream(stream, !stream.muted)
    revealScreenControls()
  })
  focusedStreamHideButton.addEventListener('pointerdown', (event) => event.stopPropagation())
  focusedStreamHideButton.addEventListener('click', (event) => {
    event.stopPropagation()
    const stream = streams.find((candidate) => candidate.id === selectedStreamId)
    if (!stream || stream.local) return
    selectedStreamId = null
    gridView = true
    hideStream(stream.id)
    renderChrome()
  })
  stopButton.addEventListener('click', () => void onStop())
  leaveButton.addEventListener('click', () => void onLeave())
  hearButton.addEventListener('click', () => void resumeRemoteAudio())
  refreshButton.addEventListener('click', () => void loadSources())
  audioInput.addEventListener('change', syncSystemAudioControls)
  audioVolumeInput.addEventListener('input', syncAudioVolume)
  voiceInputVolume.addEventListener('input', syncVoiceInputVolume)
  showStreamStatisticsInput.addEventListener('change', () => {
    showStatistics = showStreamStatisticsInput.checked
    setTelemetryEnabled(showStatistics)
    renderTelemetry()
  })
  audioOutputInput.addEventListener('change', () => void onAudioOutputChanged())
  refreshAudioOutputButton.addEventListener('click', () => void loadAudioOutputs())
  refreshVoiceInputButton.addEventListener('click', () => void loadVoiceInputs())
  voiceLoopbackButton.addEventListener('click', () => void toggleMicrophoneTest())
  voiceInput.addEventListener('change', () => void updateMicrophoneTest())
  voiceEnabledInput.addEventListener('change', () => { syncVoiceSettings(); void previewVoiceSettings() })
  noiseSuppressionInput.addEventListener('change', () => { syncVoiceSettings(); void updateMicrophoneTest(); void previewVoiceSettings() })
  suppressionStrengthInput.addEventListener('input', () => { syncSuppressionStrength(); void updateMicrophoneTest(); void previewVoiceSettings() })
  for (const control of [echoCancellationInput, autoGainControlInput, noiseGateInput, autoSensitivityInput]) {
    control.addEventListener('change', () => { syncVoiceSettings(); void updateMicrophoneTest(); void previewVoiceSettings() })
  }
  sensitivityInput.addEventListener('input', () => { syncSensitivity(); void updateMicrophoneTest(); void previewVoiceSettings() })
  for (const id of ['voice-mute', 'voice-focus-mute']) elementById(id).addEventListener('click', toggleMute)
  for (const id of ['voice-deafen', 'voice-focus-deafen']) elementById(id).addEventListener('click', toggleDeafen)
  window.sharescreen.onKeybind((action) => {
    if (recordingKeybind) return
    if (action === 'mute') toggleMute()
    else toggleDeafen()
  })
  window.sharescreen.onKeybindsFailed((actions) => {
    const names = actions.map((action) => action === 'mute' ? 'mute' : 'deafen').join(' and ')
    const message = `The ${names} keybind is used by another app. Choose another one.`
    if (settingsDialog.open) { selectSettingsTab('keybinds'); showKeybindNote(message, 'error') }
    else showNote(currentRoom ? stageNote : listNote, message, 'warn')
  })
  for (const button of settingsDialog.querySelectorAll<HTMLButtonElement>('[data-keybind]')) {
    button.addEventListener('click', (event) => {
      // Space or Enter in a recorded keybind must not start a new recording on key up.
      const action = button.dataset.keybind as KeybindAction
      if (event.detail === 0 && keybindStopped?.action === action && performance.now() - keybindStopped.at < 500) return
      startKeybindRecording(action)
    })
    button.addEventListener('keydown', recordKeybind)
    button.addEventListener('blur', () => stopKeybindRecording())
  }
  for (const button of settingsDialog.querySelectorAll<HTMLButtonElement>('[data-keybind-clear]')) {
    button.addEventListener('click', () => {
      stopKeybindRecording()
      keybindDraft = { ...keybindDraft, [button.dataset.keybindClear as KeybindAction]: '' }
      renderKeybinds()
    })
  }
  showChatBubblesInput.addEventListener('change', () => chat.configure(showChatBubblesInput.checked))
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { void loadAudioOutputs(); void loadVoiceInputs() })
  pickerForm.addEventListener('submit', (event) => { event.preventDefault(); void onGoLive() })
  cancelShareButton.addEventListener('click', closePicker)
  resolutionInput.addEventListener('change', syncQualityControls)
  frameRateInput.addEventListener('change', syncQualityControls)
  priorityInput.addEventListener('change', syncQualityControls)
  bitrateModeInput.addEventListener('change', syncQualityControls)
  bitrateInput.addEventListener('input', syncQualityControls)
  window.sharescreen.onWindowFullscreenChanged((active) => {
    windowFullscreen = active
    if (!active) setTheater(false)
    syncFullscreenLabel()
  })
  window.sharescreen.onRestartRequired?.((hardwareAcceleration) => {
    byId('restart-message', HTMLParagraphElement).textContent = `Restart required to ${hardwareAcceleration ? 'enable' : 'disable'} hardware acceleration.`
    if (!restartDialog.open) restartDialog.showModal()
  })
  // A game in front gets the GPU and CPU: zodiak stops drawing what nobody is looking at.
  window.addEventListener('blur', () => setViewerFocused(false))
  window.addEventListener('focus', () => setViewerFocused(true))
  setViewerFocused(document.hasFocus())
  window.sharescreen.onWindowVisibilityChanged?.((visible) => {
    setViewerVisible(visible)
    document.body.classList.toggle('window-hidden', !visible)
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && participantAudioId) {
      event.preventDefault()
      const member = participantAudioMember()
      closeParticipantAudio()
      const trigger = member?.querySelector<HTMLButtonElement>('.voice-status-button') ?? member?.querySelector<HTMLButtonElement>('.member-voice-mute')
      trigger?.focus()
      return
    }
    if (stageWrap.contains(document.activeElement)) revealScreenControls()
    if (event.key === 'Escape' && windowFullscreen) {
      void toggleFullscreen()
    } else if (event.key === 'Escape' && document.body.classList.contains('theater')) {
      exitFocusView()
    }
  })
  window.addEventListener('beforeunload', () => { void zodiak.flushSettings(); void window.sharescreen.setSharing(false); void leaveRoom() })
  window.addEventListener('resize', syncRailOverflow)
}

function renderRooms(): void {
  zodiak?.render()
  requestAnimationFrame(syncRailOverflow)
}

function syncRailOverflow(): void {
  const buttonsHeight = [...workspaceRail.querySelectorAll<HTMLElement>(':scope > button')]
    .reduce((total, button) => total + button.offsetHeight, 0)
  const styles = getComputedStyle(workspaceRail)
  const gap = Number.parseFloat(styles.gap) || 0
  const available = workspaceRail.clientHeight - buttonsHeight - (gap * 2) - (Number.parseFloat(styles.paddingTop) || 0) - (Number.parseFloat(styles.paddingBottom) || 0)
  workspaceRail.classList.toggle('has-room-overflow', roomList.scrollHeight > available)
}

/** Joins a voice channel. Until zodiak-media exists, the channel ID is the LiveKit room name. */
async function onJoin(channelId: string): Promise<void> {
  if (joining) return
  if (currentRoom === channelId && connection === 'connected') return
  if (!requireName()) return
  rejoining = null
  joining = true; renderRooms()
  try { await connect(channelId) }
  catch (error) { showNote(picker.open ? pickerNote : stageNote, messageOf(error), 'error') }
  finally { joining = false; zodiak.voiceChanged(); renderChrome() }
}

/** Joins a dropped call again until it works, the failure is final, or the user joins or leaves. */
async function rejoin(channelId: string, reason: string): Promise<void> {
  diagnostic('room.rejoin', { channelId, reason })
  const run = { channelId }
  rejoining = run
  let failure = reason
  for (const delay of REJOIN_DELAYS_MS) {
    // Stay in the room, so the call view remains and Leave cancels the rejoin.
    currentRoom = channelId; connection = 'reconnecting'
    showNote(stageNote, `${failure} Reconnecting…`, 'warn'); renderChrome()
    await new Promise((resolve) => window.setTimeout(resolve, delay))
    if (rejoining !== run) return
    joining = true; renderRooms()
    try {
      if (await connect(channelId)) { rejoining = null; return }
      // The settings could not be saved, and connect() already said why.
      failure = ''
      break
    } catch (error) {
      if (rejoining !== run) return
      failure = messageOf(error)
      if (!(error instanceof VoiceError && error.retry)) break
      // connect() reset the room; keep the call view until the next attempt.
      currentRoom = channelId; connection = 'reconnecting'
    } finally { joining = false; zodiak.voiceChanged(); renderChrome() }
  }
  if (rejoining !== run) return
  rejoining = null
  resetRoomState(); zodiak.voiceChanged(); renderChrome()
  if (failure) showNote(stageNote, failure, 'error')
}

async function connect(channelId: string): Promise<boolean> {
  const saved = await persistConfig(); if (!saved) return false
  // Volumes per person are account settings from the server (READY), by account ID.
  const participantVolumes = Object.fromEntries(zodiak.savedPeople().map((person) => [person.user_id, person.voice_volume]))
  joiningSession = true
  const workspace = elementById('room-workspace')
  workspace.inert = true
  try {
    await joinRoom({
      channelId,
      name: saved.displayName,
      voice: { enabled: saved.voiceEnabled, inputDeviceId: saved.voiceInputDeviceId, inputVolume: saved.voiceInputVolume, noiseSuppression: saved.voiceNoiseSuppression, suppressionStrength: saved.voiceSuppressionStrength, echoCancellation: saved.voiceEchoCancellation, autoGainControl: saved.voiceAutoGainControl, noiseGate: saved.voiceNoiseGate, autoInputSensitivity: saved.voiceAutoInputSensitivity, inputSensitivity: saved.voiceInputSensitivity, participantVolumes, muted: voicePreference.muted, deafened: voicePreference.deafened },
      media: { video, audioRack },
      hooks,
    })
  } catch (error) {
    workspace.inert = false
    joiningSession = false
    resetRoomState(); renderChrome()
    throw error
  }
  workspace.inert = false
  joiningSession = false
  currentRoom = channelId
  hideLocalPreview = false
  applySavedStreamSettings()
  clearNote(stageNote); renderRooms(); renderMembers(); renderChrome()
  zodiak.voiceChanged()
  return true
}

async function toggleFullscreen(): Promise<void> {
  try {
    const next = !windowFullscreen
    const result = await window.sharescreen.setWindowFullscreen(next)
    if (!result.ok) throw new Error(result.error)
    windowFullscreen = result.value
    setTheater(windowFullscreen)
    syncFullscreenLabel()
  } catch (error) {
    showNote(stageNote, `Fullscreen is unavailable: ${messageOf(error)}`, 'warn')
  }
}

function syncFullscreenLabel(): void {
  // Fullscreen hides the app title bar too, leaving only the stream.
  document.body.classList.toggle('window-fullscreen', windowFullscreen)
  for (const button of [fullscreenButton, fullscreenFocusButton]) {
    labelButton(button, windowFullscreen ? 'Exit fullscreen' : 'Fullscreen')
    button.innerHTML = icon(windowFullscreen ? 'collapse' : 'expand')
    button.setAttribute('aria-pressed', String(windowFullscreen))
  }
}

function exitFocusView(): void { setTheater(false) }

async function popOutVideo(): Promise<void> {
  if (!streamGrid.hidden || !selectedStreamId) return showNote(stageNote, 'Choose a single stream before opening picture-in-picture.', 'warn')
  const pipVideo = video as HTMLVideoElement & { requestPictureInPicture?: () => Promise<unknown> }
  if (!pipVideo.requestPictureInPicture) return showNote(stageNote, 'Picture-in-picture is not available in this version.', 'warn')
  try {
    await pipVideo.requestPictureInPicture()
  } catch (error) {
    showNote(stageNote, `Could not open picture-in-picture: ${messageOf(error)}`, 'warn')
  }
}

async function openPicker(): Promise<void> {
  if (!currentRoom) return
  picker.showModal(); clearNote(pickerNote); syncSystemAudioControls(); syncQualityControls()
  void loadCaptureAcceleration()
  // Rechecked on each open: PipeWire can start or stop while zodiak runs.
  capabilities = await window.sharescreen.getPlatformCapabilities()
  if (!picker.open) return
  syncSystemAudioControls()
  const portal = capabilities.capturePicker === 'portal'
  sourcesEl.hidden = portal
  refreshButton.hidden = portal
  picker.classList.toggle('portal-picker', portal)
  goLiveButton.title = portal ? 'Choose screen or window' : 'Start sharing'
  goLiveButton.setAttribute('aria-label', goLiveButton.title)
  if (portal) {
    selectedSourceId = PORTAL_SOURCE_ID
    updatePickerControls()
  } else await loadSources()
}

function closePicker(): void { picker.close(); sourcesRequest++; selectedSourceId = null; clearNote(pickerNote); updatePickerControls() }

async function loadSources(): Promise<void> {
  const request = ++sourcesRequest
  refreshButton.disabled = true
  sourcesEl.setAttribute('aria-busy', 'true')
  sourcesEl.innerHTML = `<span class="source-loading" role="status" aria-label="Loading sources">${icon('loader')}</span>`
  try {
    const listed = await window.sharescreen.listSources()
    if (request !== sourcesRequest || !picker.open) return
    if (!listed.ok) { selectedSourceId = null; sourcesEl.replaceChildren(); showNote(pickerNote, listed.error, 'error'); return }
    if (selectedSourceId && !listed.value.some((source) => source.id === selectedSourceId)) selectedSourceId = null
    renderSources(listed.value)
  } catch (error) { selectedSourceId = null; showNote(pickerNote, messageOf(error), 'error') }
  finally { refreshButton.disabled = false; sourcesEl.setAttribute('aria-busy', 'false'); updatePickerControls() }
}

async function loadCaptureAcceleration(): Promise<void> {
  try {
    const status = await window.sharescreen.getCaptureAcceleration()
    captureAccelerationStatus = status
    renderTelemetry()
  } catch {
    captureAccelerationStatus = null
  }
}

function gpuFeatureLabel(status: CaptureAccelerationStatus | null): string {
  if (!status) return 'Unavailable'
  if (!status.ready) return 'Checking'
  return status.videoEncode === 'enabled' ? 'Enabled' : `${status.videoEncode} (CPU fallback possible)`
}

function renderSources(sources: DesktopSourceInfo[]): void {
  sourcesEl.replaceChildren()
  if (!sources.length) { sourcesEl.append(Object.assign(document.createElement('p'), { className: 'muted', textContent: 'No screens found.' })); return }
  for (const source of sources) {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'source' })
    button.title = source.name
    if (source.id === selectedSourceId) button.classList.add('is-selected')
    button.dataset.id = source.id; button.setAttribute('aria-pressed', String(source.id === selectedSourceId))
    const preview = Object.assign(document.createElement('div'), { className: 'source-preview' })
    if (source.thumbnail) preview.append(Object.assign(document.createElement('img'), { alt: '', src: source.thumbnail }))
    else preview.innerHTML = icon('monitor')
    button.append(preview, Object.assign(document.createElement('span'), { textContent: source.name }))
    button.addEventListener('click', () => {
      selectedSourceId = source.id
      for (const option of sourcesEl.querySelectorAll<HTMLButtonElement>('.source')) {
        const selected = option.dataset.id === source.id
        option.classList.toggle('is-selected', selected)
        option.setAttribute('aria-pressed', String(selected))
      }
      updatePickerControls()
    }); sourcesEl.append(button)
  }
}

async function onGoLive(): Promise<void> {
  if (!currentRoom || !selectedSourceId) return showNote(pickerNote, 'Choose a screen or window.', 'error')
  const quality = readQuality(); if (!quality) return
  publishing = true
  setPickerBusy(true)
  const withAudio = capabilities.systemAudioCapture && audioInput.checked
  const excludeDiscord = withAudio && capabilities.discordAudioExclusion && blockDiscordInput.checked
  try {
    if (streams.some((stream) => stream.local)) {
      await unpublishScreen()
      await window.sharescreen.setSharing(false)
    }
    const armed = await window.sharescreen.prepareShare({
      sourceId: selectedSourceId,
      withAudio,
      blockDiscordAudio: excludeDiscord,
      quality,
    })
    if (!armed.ok) return showNote(pickerNote, armed.error, 'error')
    await publishScreen(withAudio, excludeDiscord, quality)
    const active = await window.sharescreen.setSharing(true)
    if (!active.ok) showNote(stageNote, active.error, 'warn')
    closePicker(); renderChrome()
  } catch (error) { showNote(pickerNote, messageOf(error), 'error')
    // Also releases a capture request the portal never answered.
    await window.sharescreen.setSharing(false)
  } finally { publishing = false; setPickerBusy(false); updatePickerControls() }
}

async function onStop(): Promise<void> {
  stopButton.disabled = true
  try { await unpublishScreen(); await window.sharescreen.setSharing(false); hideLocalPreview = false
  } catch (error) { showNote(stageNote, messageOf(error), 'error')
  } finally { stopButton.disabled = false; renderChrome() }
}

async function onLeave(): Promise<void> {
  rejoining = null
  leaveButton.disabled = true
  await zodiak.flushSettings()
  try { await window.sharescreen.setSharing(false); await leaveRoom()
  } finally { resetRoomState(); closePicker(); clearNote(stageNote); leaveButton.disabled = false; zodiak.voiceChanged(); renderChrome() }
}

function resetRoomState(): void {
  voiceMuteApplied.clear()
  setTheater(false)
  currentRoom = null; connection = 'offline'; streams = []; participants = []; selectedStreamId = null; hideLocalPreview = false; gridView = false; telemetry = {}; lastGridSignature = ''; streamVolumes.clear(); hearButton.hidden = true
}

function selectBestStream(): void {
  const candidate = hideLocalPreview ? undefined : streams.find((stream) => stream.local)
  selectedStreamId = candidate?.id ?? null; selectStream(selectedStreamId)
}

function renderChrome(): void {
  syncVoiceUI()
  if (joiningSession) return
  const inRoom = currentRoom !== null
  chat.setChatVisible(zodiak?.isTextView() === true)
  syncVoiceMemberColumn(inRoom && zodiak?.isTextView() !== true)
  const localStream = streams.find((stream) => stream.local)
  const visibleStreams = streams.filter((stream) => !hideLocalPreview || !stream.local)
  document.body.classList.toggle('in-room', inRoom)
  roomSidebar.hidden = !inRoom && !zodiak?.hasGuild()
  elementById('stage-head').hidden = !inRoom
  roomTitle.textContent = inRoom ? (zodiak?.channelName(currentRoom) ?? 'Voice') : 'Voice'
  stage.classList.toggle('is-idle', !inRoom); shareButton.hidden = !inRoom; labelButton(shareButton, localStream ? 'Change screen' : 'Share screen'); hideMyScreenButton.hidden = !localStream
  shareButton.disabled = connection !== 'connected'
  shareButton.setAttribute('aria-pressed', String(Boolean(localStream)))
  labelButton(hideMyScreenButton, hideLocalPreview ? 'Show my screen' : 'Hide my screen')
  hideMyScreenButton.innerHTML = icon(hideLocalPreview ? 'eye-off' : 'eye')
  hideMyScreenButton.setAttribute('aria-pressed', String(hideLocalPreview))
  stopButton.hidden = !localStream; leaveButton.hidden = !inRoom
  const hasVideo = visibleStreams.some((stream) => stream.local || stream.subscribed)
  syncScreenControlsVisibility(hasVideo || visibleStreams.some(stream => stream.viewers?.length))
  fullscreenButton.hidden = !hasVideo
  fullscreenFocusButton.hidden = !hasVideo
  popOutButton.hidden = !hasVideo || gridView
  const canUseGrid = streams.length > 0 && (participants.length > 1 || (hideLocalPreview && Boolean(localStream)))
  theaterButton.hidden = !hasVideo
  // Without a focused stream there is nothing for the stage to show; never
  // fall through to bare participant tiles while screens are available.
  const useGrid = canUseGrid && (gridView || !hasVideo || !selectedStreamId)
  popOutButton.hidden = !hasVideo || useGrid
  video.hidden = useGrid || !selectedStreamId
  streamGrid.hidden = !useGrid
  // Over a text channel the stage is hidden: it draws nothing, and the stream bubble shows the screen instead.
  const textView = zodiak?.isTextView() === true
  const pictureInPicture = document.pictureInPictureElement === video
  const stageHidden = textView && !pictureInPicture
  setStageVideoVisible(!useGrid && Boolean(selectedStreamId) && !stageHidden)
  renderFocusedStreamVolume(useGrid)
  renderGrid(useGrid && !stageHidden)
  streamBubble.update({
    textView,
    blocked: !inRoom || pictureInPicture || windowFullscreen || document.body.classList.contains('theater'),
    streams, selectedId: selectedStreamId,
  })
  renderStreamViewers(useGrid)
  elementById('call-controls').hidden = !inRoom
  renderTelemetry()
  renderParticipantTiles(inRoom && !useGrid && !selectedStreamId && participants.length > 0)
  if (!inRoom) {
    const message = !zodiak?.user() ? '' : zodiak.hasGuild() ? 'Select a channel.' : 'Create a server or join one with an invite code.'
    waiting.hidden = false
    waiting.setAttribute('aria-label', message || 'Zodiak')
    waitingMessage.hidden = !message
    waitingMessage.textContent = message
    membersPanel.hidden = true
    renderRooms()
    return
  }
  renderRooms()
  waitingMessage.hidden = true
  waiting.hidden = selectedStreamId !== null || participants.length > 0
  if (selectedStreamId === null) waiting.setAttribute('aria-label', hideLocalPreview && localStream ? 'Local preview hidden' : 'No screens')
}

function updateStreamViewers(counter: HTMLElement, stream: ScreenStream | undefined): void {
  const viewers = stream?.viewers ?? []
  counter.hidden = viewers.length === 0
  const signature = JSON.stringify([stream?.id, stream?.participantName, viewers])
  if (counter.dataset.signature === signature) return
  counter.dataset.signature = signature
  counter.setAttribute('role', 'group')
  counter.setAttribute('aria-label', `${viewers.length} watching ${stream?.participantName ?? ''}'s screen`)
  const badge = Object.assign(document.createElement('span'), { className: 'stream-viewers-badge' })
  badge.innerHTML = icon('account')
  badge.append(Object.assign(document.createElement('span'), { className: 'stream-viewers-count', textContent: String(viewers.length) }))
  const dropdown = Object.assign(document.createElement('div'), { className: 'stream-viewers-dropdown' })
  const list = Object.assign(document.createElement('ul'), { className: 'stream-viewers-list' })
  list.setAttribute('aria-label', 'Watching this stream')
  for (const viewer of viewers) {
    list.append(Object.assign(document.createElement('li'), { textContent: viewer.name, title: viewer.name }))
  }
  dropdown.append(list)
  counter.replaceChildren(badge, dropdown)
}

function renderStreamViewers(useGrid: boolean): void {
  updateStreamViewers(focusedStreamViewers, !useGrid && currentRoom && !video.hidden ? streams.find(stream => stream.id === selectedStreamId) : undefined)
  for (const tile of streamGrid.querySelectorAll<HTMLElement>('[data-stream-id]')) {
    const stream = streams.find(stream => stream.id === tile.dataset.streamId)
    let counter = tile.querySelector<HTMLElement>('.stream-viewers')
    if (!stream?.viewers?.length) { counter?.remove(); continue }
    if (!counter) {
      counter = Object.assign(document.createElement('div'), { className: 'stream-viewers' })
      for (const event of ['pointerdown', 'click', 'keydown']) counter.addEventListener(event, event => event.stopPropagation())
      tile.append(counter)
    }
    updateStreamViewers(counter, stream)
  }
}

function renderFocusedStreamVolume(useGrid: boolean): void {
  const stream = streams.find((candidate) => candidate.id === selectedStreamId)
  const visible = !useGrid && stream !== undefined && !stream.local && stream.subscribed
  focusedStreamVolume.hidden = !visible
  focusedStreamHideButton.hidden = !visible
  if (!stream) return
  const value = Math.round((streamVolumes.get(stream.participantId) ?? 1) * 100)
  setVolumeSlider(focusedStreamVolumeInput, value)
  focusedStreamVolumeInput.setAttribute('aria-label', `Volume for ${stream.participantName}`)
  focusedStreamVolumeInput.title = `Volume for ${stream.participantName}: ${value}%`
  focusedStreamVolumeValue.value = `${value}%`
  focusedStreamVolumeValue.textContent = `${value}%`
  focusedStreamMuteButton.innerHTML = icon(stream.muted ? 'volume-off' : 'volume')
  labelButton(focusedStreamMuteButton, `${stream.muted ? 'Unmute' : 'Mute'} ${stream.participantName}`)
  focusedStreamMuteButton.setAttribute('aria-pressed', String(stream.muted))
  labelButton(focusedStreamHideButton, `Hide ${stream.participantName}'s screen`)
}

function syncFocusedStreamVolume(): void {
  const stream = streams.find((candidate) => candidate.id === selectedStreamId)
  if (!stream || stream.local) return
  const value = volumeSliderPercent(focusedStreamVolumeInput) / 100
  streamVolumes.set(stream.participantId, value)
  focusedStreamVolumeValue.value = `${Math.round(value * 100)}%`
  focusedStreamVolumeValue.textContent = focusedStreamVolumeValue.value
  focusedStreamVolumeInput.title = `Volume for ${stream.participantName}: ${focusedStreamVolumeValue.value}`
  changeStreamVolume(stream, value)
}

/** Sets and saves the screen-audio volume for the stream's owner. Moving the slider also unmutes. */
function changeStreamVolume(stream: ScreenStream, value: number): void {
  setStreamVolume(stream.id, value)
  if (stream.muted) setStreamMuted(stream.id, false)
  zodiak.savePerson(stream.participantId, stream.muted ? { stream_volume: value, stream_muted: false } : { stream_volume: value })
}

function muteStream(stream: ScreenStream, muted: boolean): void {
  setStreamMuted(stream.id, muted)
  zodiak.savePerson(stream.participantId, { stream_muted: muted })
}

function renderGrid(active: boolean): void {
  const visibleStreams = streams.filter((stream) => !hideLocalPreview || !stream.local)
  const visibleParticipants = participants.filter((participant) => !hideLocalPreview || !participant.local)
  const signature = active ? JSON.stringify({ order: streamOrder, participants: visibleParticipants, streams: visibleStreams.map((stream) => [stream.id, stream.subscribed, stream.muted, streamVolumes.get(stream.participantId) ?? 1]) }) : ''
  if (signature === lastGridSignature) return
  lastGridSignature = signature
  if (!active) {
    streamGrid.replaceChildren()
    gridVideos.clear()
    setGridVideos(new Map())
    return
  }
  const targets = new Map<string, HTMLVideoElement>()
  const tiles = document.createDocumentFragment()
  const orderedParticipants = [...visibleParticipants].sort((left, right) => {
    // A position the user chose wins; everyone else keeps the automatic order after them.
    const leftIndex = streamOrder.indexOf(left.id)
    const rightIndex = streamOrder.indexOf(right.id)
    if (leftIndex !== -1 || rightIndex !== -1) {
      if (leftIndex === -1) return 1
      if (rightIndex === -1) return -1
      return leftIndex - rightIndex
    }
    const rank = (participant: RoomParticipant): number => {
      const stream = visibleStreams.find((candidate) => candidate.participantId === participant.id)
      return stream?.subscribed ? 0 : stream ? 1 : 2
    }
    const group = rank(left) - rank(right)
    if (group !== 0) return group
    return compareParticipants(left, right)
  })
  const tileOrder = orderedParticipants.map((person) => person.id)
  const voiceGuildId = zodiak.store.channel(currentRoom)?.guild_id
  for (const participant of orderedParticipants) {
    const stream = visibleStreams.find((candidate) => candidate.participantId === participant.id)
    const tile = Object.assign(document.createElement('article'), { className: 'grid-tile' })
    if (stream) tile.dataset.streamId = stream.id
    bindTileReorder(tile, participant.id, tileOrder)
    if (stream && stream.subscribed) {
      tile.classList.add('is-stream')
      tile.tabIndex = 0
      tile.setAttribute('role', 'button')
      tile.setAttribute('aria-label', `Focus ${stream.participantName}'s screen`)
      tile.title = 'Drag or press Alt+Left/Right to reorder'
      const focus = () => { gridView = false; selectedStreamId = stream.id; watchStream(stream.id); selectStream(stream.id); renderChrome() }
      tile.addEventListener('click', focus)
      tile.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); focus() } })
      const tileVideo = gridVideos.get(stream.id) ?? document.createElement('video')
      tileVideo.autoplay = true
      tileVideo.playsInline = true
      tileVideo.muted = true
      tile.append(tileVideo)
      targets.set(stream.id, tileVideo)
      if (!stream.local) {
        const audioControls = Object.assign(document.createElement('div'), { className: 'grid-stream-audio-controls' })
        const mute = Object.assign(document.createElement('button'), { type: 'button', className: 'grid-tile-mute' })
        mute.innerHTML = icon(stream.muted ? 'volume-off' : 'volume')
        labelButton(mute, `${stream.muted ? 'Unmute' : 'Mute'} ${stream.participantName}`)
        mute.setAttribute('aria-pressed', String(stream.muted))
        mute.addEventListener('click', (event) => { event.stopPropagation(); muteStream(stream, !stream.muted) })
        audioControls.addEventListener('pointerdown', (event) => event.stopPropagation())
        audioControls.addEventListener('click', (event) => event.stopPropagation())
        const percent = Math.round((streamVolumes.get(stream.participantId) ?? 1) * 100)
        const volume = volumeSlider(Object.assign(document.createElement('input'), { type: 'range', className: 'grid-tile-volume' }), percent)
        volume.id = `stream-volume-${stream.id}`
        volume.setAttribute('aria-label', `Volume for ${stream.participantName}`)
        volume.title = `Volume for ${stream.participantName}: ${percent}%`
        const volumeValue = Object.assign(document.createElement('output'), { className: 'grid-tile-volume-value', value: `${percent}%` })
        volumeValue.setAttribute('for', volume.id)
        const updateVolume = (event: Event) => {
          event.stopPropagation()
          const value = volumeSliderPercent(event.currentTarget as HTMLInputElement) / 100
          streamVolumes.set(stream.participantId, value)
          const input = event.currentTarget as HTMLInputElement
          input.title = `Volume for ${stream.participantName}: ${Math.round(value * 100)}%`
          volumeValue.value = `${Math.round(value * 100)}%`
          changeStreamVolume(stream, value)
        }
        volume.addEventListener('input', updateVolume)
        volume.addEventListener('click', (event) => event.stopPropagation())
        audioControls.append(volume, volumeValue, mute)
        const hideControls = Object.assign(document.createElement('div'), { className: 'grid-stream-hide-control' })
        const hide = Object.assign(document.createElement('button'), { type: 'button', className: 'grid-tile-hide' })
        hide.innerHTML = icon('eye-off')
        labelButton(hide, `Hide ${stream.participantName}'s screen`)
        hide.addEventListener('pointerdown', (event) => event.stopPropagation())
        hide.addEventListener('click', (event) => { event.stopPropagation(); hideStream(stream.id); renderChrome() })
        hideControls.append(hide)
        tile.append(audioControls, hideControls)
      }
    } else if (stream) {
      tile.classList.add('is-stream', 'is-available')
      const watch = () => {
        selectedStreamId = stream.id; watchStream(stream.id); selectStream(stream.id); renderChrome()
      }
      tile.addEventListener('click', watch)
      const monitor = Object.assign(document.createElement('span'), { className: 'stream-available-monitor' })
      monitor.innerHTML = icon('monitor')
      const status = Object.assign(document.createElement('span'), { className: 'stream-available-status', textContent: 'Sharing screen' })
      // This button fills the card; the visible label is only its call to
      // action, while any click elsewhere on the card starts watching too.
      const startWatching = Object.assign(document.createElement('button'), { type: 'button', className: 'start-watching' })
      labelButton(startWatching, `Click to watch ${stream.participantName}'s screen`)
      startWatching.append(Object.assign(document.createElement('span'), { className: 'start-watching-label', textContent: 'Click to watch' }))
      tile.append(monitor, status, startWatching)
    } else {
      tile.classList.add('is-participant')
      tile.style.setProperty('--avatar-hue', String(avatarHue(participant.name)))
      const avatar = makeAvatar(participant.name)
      linkProfile(avatar, participant.id, voiceGuildId)
      tile.append(avatar)
    }
    const label = Object.assign(document.createElement('span'), { className: 'grid-tile-label', textContent: participant.name, title: participant.local ? 'You' : participant.name })
    linkProfile(label, participant.id, voiceGuildId)
    tile.append(label)
    tiles.append(tile)
  }
  streamGrid.replaceChildren(tiles)
  gridVideos = targets
  setGridVideos(targets)
}

/** Lets the overview tiles be rearranged by dragging, or with Alt+Arrow keys. */
function bindTileReorder(tile: HTMLElement, id: string, order: string[]): void {
  tile.dataset.participantId = id
  tile.draggable = true
  // Dragging a volume slider must move the slider, not the tile.
  tile.addEventListener('pointerdown', (event) => {
    tile.draggable = !(event.target instanceof Element && event.target.closest('.grid-stream-audio-controls, .grid-stream-hide-control, .stream-viewers'))
  }, true)
  tile.addEventListener('dragstart', (event) => {
    draggedTileId = id
    event.dataTransfer?.setData('text/plain', id)
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
    tile.classList.add('is-dragging')
  })
  tile.addEventListener('dragend', () => {
    draggedTileId = null
    tile.draggable = true
    for (const node of streamGrid.querySelectorAll('.is-dragging, .drop-before, .drop-after')) node.classList.remove('is-dragging', 'drop-before', 'drop-after')
  })
  const after = (event: DragEvent): boolean => {
    const bounds = tile.getBoundingClientRect()
    return event.clientX > bounds.left + bounds.width / 2
  }
  tile.addEventListener('dragover', (event) => {
    if (!draggedTileId || draggedTileId === id) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    const placeAfter = after(event)
    tile.classList.toggle('drop-after', placeAfter)
    tile.classList.toggle('drop-before', !placeAfter)
  })
  tile.addEventListener('dragleave', (event) => {
    if (event.relatedTarget instanceof Node && tile.contains(event.relatedTarget)) return
    tile.classList.remove('drop-before', 'drop-after')
  })
  tile.addEventListener('drop', (event) => {
    if (!draggedTileId || draggedTileId === id) return
    event.preventDefault()
    const moved = draggedTileId
    const next = order.filter((candidate) => candidate !== moved)
    next.splice(next.indexOf(id) + (after(event) ? 1 : 0), 0, moved)
    saveStreamOrder(next)
    renderChrome()
  })
  tile.addEventListener('keydown', (event) => {
    if (!event.altKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
    event.preventDefault()
    event.stopPropagation()
    const index = order.indexOf(id)
    const target = index + (event.key === 'ArrowLeft' ? -1 : 1)
    if (index === -1 || target < 0 || target >= order.length) return
    const next = [...order]
    next.splice(index, 1)
    next.splice(target, 0, id)
    saveStreamOrder(next)
    renderChrome()
    streamGrid.querySelector<HTMLElement>(`[data-participant-id="${CSS.escape(id)}"]`)?.focus()
  })
}

function loadStreamOrder(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STREAM_ORDER_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
  } catch { return [] }
}

/** Puts the arranged tiles first, keeping earlier positions of people not in this call. */
function saveStreamOrder(arranged: string[]): void {
  streamOrder = [...arranged, ...streamOrder.filter((id) => !arranged.includes(id))].slice(0, 200)
  try { localStorage.setItem(STREAM_ORDER_KEY, JSON.stringify(streamOrder)) } catch { /* Order stays for this session. */ }
}

function compareParticipants(left: RoomParticipant, right: RoomParticipant): number {
  const name = left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
  // A stable identity tie-breaker also keeps identical display names in place.
  return name || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0)
}

function renderMembers(): void {
  if (joiningSession) return
  membersList.replaceChildren()
  membersPanel.hidden = currentRoom === null
  membersCount.textContent = String(participants.length)
  const orderedParticipants = [...participants].sort((left, right) => {
    const leftStreaming = streams.some((stream) => stream.participantId === left.id)
    const rightStreaming = streams.some((stream) => stream.participantId === right.id)
    if (leftStreaming !== rightStreaming) return leftStreaming ? -1 : 1
    return compareParticipants(left, right)
  })
  const voiceGuildId = zodiak.store.channel(currentRoom)?.guild_id
  for (const participant of orderedParticipants) {
    const member = Object.assign(document.createElement('div'), { className: 'member' })
    member.dataset.participantId = participant.id
    const avatar = makeAvatar(participant.name)
    const name = Object.assign(document.createElement('span'), { className: 'member-name', textContent: participant.name })
    linkProfile(avatar, participant.id, voiceGuildId)
    linkProfile(name, participant.id, voiceGuildId)
    member.append(avatar, name)
    if (streams.some((stream) => stream.participantId === participant.id)) {
      const live = Object.assign(document.createElement('span'), { className: 'member-live', textContent: 'LIVE' })
      live.setAttribute('aria-label', `${participant.name} is sharing a screen`)
      member.append(live)
    }
    const actions = Object.assign(document.createElement('div'), { className: `member-actions${participant.local ? ' member-actions-local' : ''}` })
    actions.append(Object.assign(document.createElement('span'), { className: 'member-voice-status' }))
    if (participant.local) member.title = 'You'
    else {
      const mute = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-button member-voice-mute', innerHTML: icon('mic') })
      mute.addEventListener('click', (event) => {
        event.stopPropagation()
        toggleParticipantAudio(participant.id)
      })
      actions.append(mute)
      const whisper = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-button member-whisper', innerHTML: icon('chat') })
      whisper.dataset.whisper = participant.id
      labelButton(whisper, `Message ${participant.name}`)
      const unread = chat.unreadFor(participant.id)
      if (unread) whisper.append(Object.assign(document.createElement('span'), { className: 'chat-badge', textContent: unread > 99 ? '+99' : String(unread) }))
      whisper.addEventListener('click', (event) => { event.stopPropagation(); chat.open(participant.id) })
      actions.append(whisper)
    }
    member.append(actions)
    membersList.append(member)
  }
  syncVoiceUI()
}

/** Applies the account's saved "mute for you" when a person appears in the call. */
function applySavedVoiceMutes(people: RoomParticipant[]): void {
  const present = new Set(people.filter((person) => !person.local).map((person) => person.id))
  for (const id of [...voiceMuteApplied]) if (!present.has(id)) voiceMuteApplied.delete(id)
  for (const id of present) {
    if (voiceMuteApplied.has(id)) continue
    voiceMuteApplied.add(id)
    if (zodiak.person(id).voice_muted) setVoiceParticipantMuted(id, true)
  }
}

/** Screen audio is set per person, so the saved values apply before their stream starts. */
function applySavedStreamSettings(): void {
  for (const person of zodiak.savedPeople()) {
    if (person.stream_volume !== 1) {
      streamVolumes.set(person.user_id, person.stream_volume)
      setStreamVolume(`remote:${person.user_id}`, person.stream_volume)
    }
    if (person.stream_muted) setStreamMuted(`remote:${person.user_id}`, true)
  }
}

function participantAudioMember(): HTMLElement | undefined {
  return [...membersList.querySelectorAll<HTMLElement>('[data-participant-id]')].find(member => member.dataset.participantId === participantAudioId)
}

function closeParticipantAudio(): void {
  participantAudioId = null
  if (participantAudio.matches(':popover-open')) participantAudio.hidePopover()
  for (const trigger of membersList.querySelectorAll('[aria-controls="participant-audio"]')) trigger.setAttribute('aria-expanded', 'false')
}

function toggleParticipantAudio(id: string): void {
  if (participantAudioId === id) { closeParticipantAudio(); return }
  participantAudioId = id
  syncVoiceUI()
  if (!participantAudioId) return
  if (!participantAudio.matches(':popover-open')) participantAudio.showPopover()
  positionParticipantAudio()
  participantAudioSlider.focus()
}

function positionParticipantAudio(): void {
  if (!participantAudioId) return
  const member = participantAudioMember()
  if (!member || membersPanel.hidden || roomSidebar.hidden || document.body.classList.contains('theater')) { closeParticipantAudio(); return }
  const bounds = member.getBoundingClientRect()
  const clips = [membersPanel, membersList, membersPanel.closest('#channel-list')].filter((node): node is Element => node !== null).map(node => node.getBoundingClientRect())
  if (bounds.bottom <= Math.max(...clips.map(r => r.top)) || bounds.top >= Math.min(...clips.map(r => r.bottom))) { closeParticipantAudio(); return }
  participantAudio.style.width = `${Math.min(220, bounds.width)}px`
  participantAudio.style.left = `${Math.max(8, Math.min(bounds.right - participantAudio.offsetWidth, window.innerWidth - participantAudio.offsetWidth - 8))}px`
  participantAudio.style.top = `${bounds.bottom + 4}px`
}

function syncParticipantAudio(): void {
  if (!participantAudioId) return
  const participant = participants.find(person => person.id === participantAudioId && !person.local)
  if (!participant || !currentRoom || connection !== 'connected' || !voiceState.enabled) { closeParticipantAudio(); return }
  const state = voiceState.participants.find(person => person.id === participantAudioId)
  const value = Math.round((state?.volume ?? 1) * 100)
  participantAudio.setAttribute('aria-label', `Audio for ${participant.name}`)
  setVolumeSlider(participantAudioSlider, value)
  participantAudioSlider.setAttribute('aria-label', `Volume for ${participant.name}`)
  participantAudioSlider.title = `Volume for ${participant.name}: ${value}%`
  participantAudioValue.value = `${value}%`
  setButtonIcon(participantAudioMute, state?.locallyMuted ? 'volume-off' : 'volume')
  participantAudioMute.setAttribute('aria-pressed', String(state?.locallyMuted === true))
  labelButton(participantAudioMute, `${state?.locallyMuted ? 'Unmute' : 'Mute'} ${participant.name} for you`)
  positionParticipantAudio()
}

function syncVoiceUI(): void {
  const available = Boolean(currentRoom) && connection === 'connected' && voiceState.enabled
  // Outside a call the buttons change the saved choice that the next call starts with.
  const inCall = inVoiceCall()
  const enabled = inCall ? voiceState.enabled : savedConfig?.voiceEnabled !== false
  const muted = displayedMuted()
  const deafened = displayedDeafened()
  const disabled = inCall ? !available || voiceState.busy || loopbackRequested : !enabled || joining
  for (const id of ['voice-mute', 'voice-focus-mute']) {
    const button = byId(id, HTMLButtonElement)
    button.disabled = disabled
    button.classList.toggle('is-deafened', deafened)
    button.classList.toggle('is-muted', muted)
    setButtonIcon(button, muted ? 'mic-off' : 'mic')
    button.setAttribute('aria-pressed', String(muted))
    labelButton(button, !enabled ? 'Voice chat disabled in settings' : deafened ? 'Unmute microphone and undeafen' : muted ? 'Unmute microphone' : 'Mute microphone')
  }
  for (const id of ['voice-deafen', 'voice-focus-deafen']) {
    const button = byId(id, HTMLButtonElement)
    button.disabled = disabled
    button.classList.toggle('is-muted', deafened)
    setButtonIcon(button, deafened ? 'headphones-off' : 'headphones')
    button.setAttribute('aria-pressed', String(deafened))
    labelButton(button, !enabled ? 'Voice chat disabled in settings' : deafened ? 'Undeafen' : 'Deafen')
  }
  for (const member of membersList.querySelectorAll<HTMLElement>('[data-participant-id]')) {
    const state = voiceState.participants.find(person => person.id === member.dataset.participantId)
    const name = member.querySelector('.member-name')!.textContent
    member.classList.toggle('is-speaking', state?.speaking === true)
    const status = member.querySelector<HTMLElement>('.member-voice-status')!
    status.classList.toggle('voice-disabled', state?.enabled === false)
    const signature = JSON.stringify([state?.muted, state?.deafened, state?.locallyMuted, state?.enabled])
    if (status.dataset.signature !== signature) {
      status.dataset.signature = signature
      status.replaceChildren()
      if (state && (state.muted || state.locallyMuted || !state.enabled)) {
        const remote = !participants.find(person => person.id === member.dataset.participantId)?.local
        const mic = Object.assign(document.createElement(remote ? 'button' : 'span'), { className: remote ? `voice-status-button${state.locallyMuted ? ' voice-local-muted' : ''}` : '', innerHTML: icon('mic-off') })
        mic.title = remote ? `Audio for ${name}` : `${name}'s microphone is muted`
        mic.setAttribute('aria-label', mic.title)
        if (mic instanceof HTMLButtonElement) {
          mic.type = 'button'
          mic.addEventListener('click', (event) => {
            event.stopPropagation()
            toggleParticipantAudio(member.dataset.participantId!)
          })
        }
        status.append(mic)
      }
      if (state && (state.deafened || !state.enabled)) {
        const headphones = Object.assign(document.createElement('span'), { innerHTML: icon('headphones-off') })
        headphones.title = state.enabled ? `${name} is deafened` : `${name} has voice chat disabled`
        headphones.setAttribute('aria-label', headphones.title)
        status.append(headphones)
      }
    }
    const mute = member.querySelector<HTMLButtonElement>('.member-voice-mute')
    const statusButton = status.querySelector<HTMLButtonElement>('button')
    if (statusButton) {
      statusButton.disabled = !available
      statusButton.setAttribute('aria-controls', participantAudio.id)
      statusButton.setAttribute('aria-expanded', String(participantAudioId === member.dataset.participantId))
    }
    if (mute) {
      // The muted microphone status doubles as the local mute control. Avoid
      // reserving a second invisible microphone slot before the whisper button.
      mute.hidden = state?.muted === true || state?.locallyMuted === true || state?.enabled === false
      mute.disabled = !available
      mute.classList.toggle('voice-local-muted', state?.locallyMuted === true)
      setButtonIcon(mute, state?.locallyMuted ? 'mic-off' : 'mic')
      mute.setAttribute('aria-controls', participantAudio.id)
      mute.setAttribute('aria-expanded', String(participantAudioId === member.dataset.participantId))
      labelButton(mute, `Audio for ${name}`)
    }
  }
  const local = voiceState.participants.find(person => participants.some(participant => participant.local && participant.id === person.id))
  elementById('profile-avatar').classList.toggle('is-speaking', local?.speaking === true)
  elementById('profile-name').classList.toggle('is-speaking', local?.speaking === true)
  syncParticipantAudio()
}

function inVoiceCall(): boolean { return Boolean(currentRoom) && connection === 'connected' }
function displayedMuted(): boolean { return inVoiceCall() ? voiceState.muted : voicePreference.muted || voicePreference.deafened }
function displayedDeafened(): boolean { return inVoiceCall() ? voiceState.deafened : voicePreference.deafened }

function loadVoicePreference(): { muted: boolean; deafened: boolean } {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(VOICE_INPUT_KEY) ?? 'null')
    if (saved && typeof saved === 'object') {
      const { muted, deafened } = saved as Record<string, unknown>
      return { muted: muted !== false, deafened: deafened === true }
    }
  } catch { /* Fall back to joining muted. */ }
  return { muted: true, deafened: false }
}

function saveVoicePreference(next: { muted: boolean; deafened: boolean }): void {
  voicePreference = next
  try { localStorage.setItem(VOICE_INPUT_KEY, JSON.stringify(next)) } catch { /* Kept for this session. */ }
}

/** Unmuting also undeafens, like the buttons in a call. */
function toggleMute(): void {
  if (savedConfig?.voiceEnabled === false || loopbackRequested) return
  const muted = !displayedMuted()
  saveVoicePreference({ muted, deafened: muted ? voicePreference.deafened : false })
  if (inVoiceCall()) void changeVoice(() => setVoiceMuted(muted))
  else syncVoiceUI()
}

function toggleDeafen(): void {
  if (savedConfig?.voiceEnabled === false || loopbackRequested) return
  const deafened = !displayedDeafened()
  saveVoicePreference({ ...voicePreference, deafened })
  if (inVoiceCall()) void changeVoice(() => setVoiceDeafened(deafened))
  else syncVoiceUI()
}

function renderKeybinds(): void {
  for (const action of KEYBIND_ACTIONS) {
    const button = byId(`keybind-${action}`, HTMLButtonElement)
    const recording = recordingKeybind === action
    button.textContent = recording ? 'Press keys…' : formatAccelerator(keybindDraft[action])
    button.classList.toggle('is-recording', recording)
    button.classList.toggle('is-empty', !recording && !keybindDraft[action])
    button.setAttribute('aria-pressed', String(recording))
  }
}

function showKeybindNote(message: string, tone: 'error' | 'info'): void {
  keybindNote.hidden = false
  keybindNote.textContent = message
  keybindNote.dataset.tone = tone
}

function startKeybindRecording(action: KeybindAction): void {
  if (recordingKeybind === action) { stopKeybindRecording(); return }
  recordingKeybind = action
  keybindNote.hidden = true
  // The saved keybinds would take the keys before this window sees them.
  window.sharescreen.pauseKeybinds(true)
  renderKeybinds()
}

function stopKeybindRecording(): void {
  if (!recordingKeybind) return
  keybindStopped = { action: recordingKeybind, at: performance.now() }
  recordingKeybind = null
  window.sharescreen.pauseKeybinds(false)
  renderKeybinds()
}

function recordKeybind(event: KeyboardEvent): void {
  const action = recordingKeybind
  if (!action) return
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) { stopKeybindRecording(); return }
  const recorded = acceleratorFromKey(event)
  if (!recorded) return
  if ('error' in recorded) { showKeybindNote(recorded.error, 'error'); return }
  const other = KEYBIND_ACTIONS.find((candidate) => candidate !== action && keybindDraft[candidate] === recorded.accelerator)
  if (other) { showKeybindNote(`This keybind is already used to ${other}.`, 'error'); return }
  keybindDraft = { ...keybindDraft, [action]: recorded.accelerator }
  keybindNote.hidden = true
  stopKeybindRecording()
}

async function changeVoice(action: () => Promise<void>): Promise<void> {
  clearNote(stageNote)
  try { await action(); void loadVoiceInputs() }
  catch (error) { showNote(stageNote, messageOf(error), 'error') }
}

function voiceProcessingSettings() {
  return { echoCancellation: echoCancellationInput.checked, autoGainControl: autoGainControlInput.checked,
    noiseGate: noiseGateInput.checked, autoInputSensitivity: autoSensitivityInput.checked, inputSensitivity: Number(sensitivityInput.value) }
}

function syncSensitivity(): void {
  sensitivityValue.value = autoSensitivityInput.checked ? 'Automatic' : `${sensitivityInput.value} dB`
  sensitivityInput.parentElement!.style.setProperty('--threshold', String((100 + Number(sensitivityInput.value)) / 100))
  sensitivityInput.parentElement!.classList.toggle('automatic', autoSensitivityInput.checked)
}

function showInputLevel(level?: import('./noise-gate').InputLevel): void {
  sensitivityMeter.style.setProperty('--level', String(Math.max(0, Math.min(1, (100 + (level?.db ?? -100)) / 100))))
  if (level && autoSensitivityInput.checked) sensitivityInput.parentElement!.style.setProperty('--threshold', String((100 + level.threshold) / 100))
  sensitivityStatus.value = level ? `${level.db} dB · ${level.open ? 'Passing audio' : 'Gate closed'}` : 'Test your microphone to see the input level'
}

function syncVoiceSettings(): void {
  for (const control of [echoCancellationInput, autoGainControlInput, noiseGateInput]) control.disabled = !voiceEnabledInput.checked
  autoSensitivityInput.disabled = !voiceEnabledInput.checked || !noiseGateInput.checked
  sensitivityInput.disabled = !voiceEnabledInput.checked || !noiseGateInput.checked || autoSensitivityInput.checked
  syncSensitivity()
  suppressionStrengthInput.disabled = !voiceEnabledInput.checked || !noiseSuppressionInput.checked
  noiseSuppressionInput.disabled = !voiceEnabledInput.checked
  voiceInputVolume.disabled = !voiceEnabledInput.checked
  voiceInput.disabled = !voiceEnabledInput.checked
  refreshVoiceInputButton.disabled = !voiceEnabledInput.checked
  if (!voiceEnabledInput.checked) stopMicrophoneTest()
  voiceLoopbackButton.disabled = !voiceEnabledInput.checked
}

function syncSuppressionStrength(): void {
  suppressionStrengthValue.value = `${suppressionStrengthInput.value}%`
}

function loopbackSettings(): LoopbackSettings {
  return {
    inputDeviceId: voiceInput.value || 'default', inputVolume: Number(voiceInputVolume.value) / 100,
    noiseSuppression: noiseSuppressionInput.checked, outputDeviceId: selectedAudioOutput,
    suppressionStrength: Number(suppressionStrengthInput.value) / 100, ...voiceProcessingSettings(),
    outputVolume: Number(audioVolumeInput.value) / 100,
  }
}

function syncMicrophoneTestButton(): void {
  voiceLoopbackButton.setAttribute('aria-pressed', String(loopbackRequested))
  labelButton(voiceLoopbackButton, loopbackRequested ? 'Stop microphone test' : 'Start microphone test')
}

function stopMicrophoneTest(): void {
  const wasRequested = loopbackRequested
  loopbackRequested = false
  loopbackRequest++
  microphoneLoopback?.stop()
  syncMicrophoneTestButton()
  syncVoiceUI()
  showInputLevel()
  if (wasRequested) void setMicrophoneTestActive(false).catch(error => showNote(stageNote, `Could not restore room voice: ${messageOf(error)}`, 'error'))
}

async function toggleMicrophoneTest(): Promise<void> {
  if (loopbackRequested) { stopMicrophoneTest(); return }
  if (!settingsDialog.open || !voiceEnabledInput.checked) return
  loopbackRequested = true
  const request = ++loopbackRequest
  syncMicrophoneTestButton()
  syncVoiceUI()
  clearNote(voiceInputNote)
  try {
    await setMicrophoneTestActive(true)
    if (request !== loopbackRequest) return
    const { MicrophoneLoopback } = await import('./microphone-loopback')
    if (request !== loopbackRequest || !settingsDialog.open || !voiceEnabledInput.checked) return
    microphoneLoopback ??= new MicrophoneLoopback(showInputLevel)
    await microphoneLoopback.start(loopbackSettings())
  } catch (error) {
    if (request !== loopbackRequest) return
    stopMicrophoneTest()
    showNote(voiceInputNote, `Could not test microphone: ${messageOf(error)}`, 'error')
  }
}

async function updateMicrophoneTest(): Promise<void> {
  if (!loopbackRequested || !microphoneLoopback) return
  const request = loopbackRequest
  try { await microphoneLoopback.configure(loopbackSettings()) }
  catch (error) {
    if (request !== loopbackRequest) return
    stopMicrophoneTest()
    showNote(voiceInputNote, `Could not test microphone: ${messageOf(error)}`, 'error')
  }
}

async function previewVoiceSettings(): Promise<void> {
  if (!currentRoom) return
  try {
    await configureVoice({ enabled: voiceEnabledInput.checked, inputDeviceId: savedConfig?.voiceInputDeviceId || 'default', noiseSuppression: noiseSuppressionInput.checked, suppressionStrength: Number(suppressionStrengthInput.value) / 100, ...voiceProcessingSettings() })
  } catch (error) { showNote(settingsNote, messageOf(error), 'error') }
}

async function loadVoiceInputs(): Promise<void> {
  if (!navigator.mediaDevices?.enumerateDevices) return
  const selection = voiceInput.value || savedConfig?.voiceInputDeviceId || 'default'
  try {
    const devices = (await enumerateAudioDevices()).filter(device => device.kind === 'audioinput')
    voiceInput.replaceChildren(Object.assign(document.createElement('option'), { value: 'default', textContent: 'System default' }))
    devices.filter(device => device.deviceId && device.deviceId !== 'default').forEach((device, index) => {
      voiceInput.append(Object.assign(document.createElement('option'), { value: device.deviceId, textContent: device.label || `Microphone ${index + 1}` }))
    })
    if (![...voiceInput.options].some(option => option.value === selection)) voiceInput.append(Object.assign(document.createElement('option'), { value: selection, textContent: 'Unavailable microphone' }))
    voiceInput.value = selection
    voiceInputNote.hidden = true
  } catch (error) { voiceInputNote.hidden = false; voiceInputNote.textContent = `Could not list microphones: ${messageOf(error)}` }
}


function syncQualityControls(): void {
  const resolution = resolutionInput.value as ShareResolution
  for (const option of frameRateInput.options) {
    option.disabled = !supportsShareQuality({ resolution, frameRate: Number(option.value) as ShareFrameRate })
  }
  if (frameRateInput.selectedOptions[0]?.disabled) {
    frameRateInput.value = frameRateInput.querySelector<HTMLOptionElement>('option[value="60"]:not(:disabled)')?.value
      ?? frameRateInput.querySelector<HTMLOptionElement>('option:not(:disabled)')?.value
      ?? ''
  }
  const frameRate = Number(frameRateInput.value) as ShareFrameRate
  const bitrateMode = bitrateModeInput.value as ShareBitrateMode
  const priority = priorityInput.value as SharePriority
  const range = shareBitrateRangeFor({ resolution, frameRate })
  bitrateInput.min = String(range.min)
  bitrateInput.max = String(range.max)
  const selectedBitrate = Number(bitrateInput.value)
  if (!Number.isFinite(selectedBitrate) || selectedBitrate < range.min || selectedBitrate > range.max) bitrateInput.value = String(range.max)
  const bitrate = Number(bitrateInput.value)
  fixedBitrateField.hidden = bitrateMode !== 'fixed'
  bitrateValue.value = formatBitrate(bitrate)
  bitrateValue.textContent = bitrateValue.value
  resolutionInput.title = `${formatBitrate(range.min)}–${formatBitrate(range.max)}`
  frameRateInput.title = 'Frame rate'
  priorityInput.title = priority === 'framerate'
    ? 'Keeps the selected frame rate by reducing resolution when constrained'
    : 'Keeps image detail by allowing frames to be dropped when constrained'
  bitrateInput.title = `Fixed bitrate: ${formatBitrate(bitrate)}`
  bitrateModeInput.title = bitrateMode === 'fixed' ? `Fixed target: ${formatBitrate(bitrate)}` : `Adaptive range: ${formatBitrate(range.min)}–${formatBitrate(range.max)}`
}

function syncSystemAudioControls(): void {
  audioInput.disabled = !capabilities.systemAudioCapture
  if (audioInput.disabled) audioInput.checked = false
  audioInput.title = capabilities.systemAudioCapture ? 'Share system audio' : 'System audio sharing is not available. On Linux, start PipeWire.'
  blockDiscordInput.disabled = !capabilities.discordAudioExclusion || !audioInput.checked
  if (blockDiscordInput.disabled) blockDiscordInput.checked = false
  blockDiscordInput.title = !capabilities.discordAudioExclusion ? 'Discord audio exclusion is not available' : audioInput.checked ? 'Exclude Discord audio' : 'Enable system audio first'
}

function syncAudioControls(): void {
  syncAudioVolume()
  const supported = supportsRemoteAudioOutputSelection()
  audioOutputInput.disabled = !supported
  refreshAudioOutputButton.disabled = !supported
  audioOutputNote.hidden = supported
  audioOutputNote.textContent = supported ? '' : 'This version cannot select a stream-audio output device.'
}

function syncAudioVolume(): void {
  const value = Math.max(0, Math.min(200, Number(audioVolumeInput.value) || 0))
  audioVolumeInput.value = String(value)
  audioVolumeValue.value = `${value}%`
  audioVolumeValue.textContent = `${value}%`
  audioVolumeInput.title = `Global incoming audio volume: ${value}%`
  setRemoteAudioVolume(value / 100)
  void updateMicrophoneTest()
}

let audioDevicesRequest: Promise<MediaDeviceInfo[]> | null = null
function enumerateAudioDevices(): Promise<MediaDeviceInfo[]> {
  audioDevicesRequest ??= navigator.mediaDevices.enumerateDevices().finally(() => { audioDevicesRequest = null })
  return audioDevicesRequest
}

async function loadAudioOutputs(): Promise<void> {
  if (!supportsRemoteAudioOutputSelection() || !navigator.mediaDevices?.enumerateDevices) return
  try {
    const devices = (await enumerateAudioDevices()).filter((device) => device.kind === 'audiooutput')
    const selectionExists = selectedAudioOutput === 'default' || devices.some((device) => device.deviceId === selectedAudioOutput)
    if (!selectionExists) selectedAudioOutput = 'default'
    audioOutputInput.replaceChildren(Object.assign(document.createElement('option'), { value: 'default', textContent: 'System default' }))
    devices.forEach((device, index) => {
      if (device.deviceId === 'default') return
      audioOutputInput.append(Object.assign(document.createElement('option'), {
        value: device.deviceId,
        textContent: device.label || `Audio output ${index + 1}`,
      }))
    })
    audioOutputInput.value = selectedAudioOutput
    if (!selectionExists) void updateMicrophoneTest()
    audioOutputNote.hidden = true
  } catch (error) {
    audioOutputNote.hidden = false
    audioOutputNote.textContent = `Could not list audio outputs: ${messageOf(error)}`
  }
}

async function onAudioOutputChanged(): Promise<void> {
  const previous = selectedAudioOutput
  const next = audioOutputInput.value
  try {
    await setRemoteAudioOutputDevice(next)
    selectedAudioOutput = next
    void updateMicrophoneTest()
    audioOutputNote.hidden = true
  } catch (error) {
    audioOutputInput.value = previous
    audioOutputNote.hidden = false
    audioOutputNote.textContent = `Could not use that audio output: ${messageOf(error)}`
  }
}

function readQuality(): ShareQuality | null {
  const resolution = resolutionInput.value as ShareResolution; const frameRate = Number(frameRateInput.value) as ShareFrameRate; const priority = priorityInput.value as SharePriority; const bitrateMode = bitrateModeInput.value as ShareBitrateMode; const bitrate = Number(bitrateInput.value)
  return { resolution, frameRate, priority, bitrateMode, bitrate }
}

function renderTelemetry(): void {
  if (joiningSession) return
  const hasMetrics = Boolean(telemetry.sent || telemetry.received)
  const focusView = currentRoom !== null && !gridView && selectedStreamId !== null
  streamMetrics.hidden = !hasMetrics || !showStatistics || !focusView
  if (streamMetrics.hidden) return
  renderMetricCard(hostMetrics, telemetry.sent, 'host')
  renderMetricCard(viewerMetrics, telemetry.received, 'viewer')
}

function renderMetricCard(card: HTMLElement, metric: StreamMetric | undefined, side: 'host' | 'viewer'): void {
  card.hidden = !metric
  if (!metric) return
  const quality = metric.width && metric.height ? `${metric.width} × ${metric.height}` : '—'
  const capture = metric.captureWidth && metric.captureHeight ? `${metric.captureWidth} × ${metric.captureHeight}${metric.captureFrameRate ? ` @ ${Math.round(metric.captureFrameRate)} fps` : ''}` : undefined
  const baseRows: Array<[string, string]> = [
    ['Encoded', quality],
    ...(capture ? [['Capture', capture] as [string, string]] : []),
    ['Bitrate', formatBitrate(metric.bitrate)],
    ['Frame rate', metric.frameRate ? `${Math.round(metric.frameRate)} fps` : '—'],
    ['Packet rate', metric.packetRate ? `${Math.round(metric.packetRate)} /s` : '—'],
    ['Jitter', formatMilliseconds(metric.jitterMs)],
    ['Packet loss', formatPacketLoss(metric)],
    ['Packets', formatCount(metric.packets)],
    ['Frames', formatCount(metric.frames)],
    ['Data', formatBytes(metric.bytes)],
  ]
  const networkRows: Array<[string, string]> = side === 'host'
    ? [
      ['Budget', formatBitrate(metric.maxBitrate)],
      ['Encoder target', formatBitrate(metric.targetBitrate)],
      ['GPU encode', gpuFeatureLabel(captureAccelerationStatus)],
      ['Encoder', metric.encoder ?? '—'],
      ['Efficient encode', metric.powerEfficientEncoder === undefined ? '—' : metric.powerEfficientEncoder ? 'Yes' : 'No'],
      ['Encode', formatMilliseconds(metric.encodeTimeMs)],
      ['Limit', formatLimitation(metric)],
      ['RTT', formatMilliseconds(metric.roundTripTimeMs)],
    ]
    : [
      ['Codec', metric.codec ?? '—'],
      ['Decoder', metric.decoder ?? '—'],
      ['Dropped', metric.framesDropped === undefined ? '—' : formatCount(metric.framesDropped)],
      ['Buffer', formatMilliseconds(metric.jitterBufferDelayMs)],
      ['Decode', formatMilliseconds(metric.decodeTimeMs)],
    ]
  const rows = [...baseRows.slice(0, 3), ...networkRows, ...baseRows.slice(3)]
  const list = card.querySelector('dl')!
  list.replaceChildren(...rows.map(([label, value]) => {
    const row = document.createElement('div')
    const term = Object.assign(document.createElement('dt'), { textContent: label })
    const detail = Object.assign(document.createElement('dd'), { textContent: value })
    row.append(term, detail)
    return row
  }))
}

function formatMilliseconds(value: number | undefined): string { return value === undefined ? '—' : `${Math.round(value)} ms` }
function formatPacketLoss(metric: StreamMetric): string {
  if (metric.packetLossPercent === undefined) return metric.packetsLost === undefined ? '—' : `${formatCount(metric.packetsLost)} lost`
  return `${metric.packetLossPercent.toFixed(metric.packetLossPercent < 1 ? 2 : 1)}% · ${formatCount(metric.packetsLost ?? 0)} lost`
}
function formatLimitation(metric: StreamMetric): string {
  if (!metric.qualityLimitationReason || metric.qualityLimitationReason === 'none') return 'None'
  const reason = metric.qualityLimitationReason === 'cpu' ? 'CPU / encoder' : metric.qualityLimitationReason
  return metric.qualityLimitationDurationMs === undefined ? reason : `${reason} · ${formatMilliseconds(metric.qualityLimitationDurationMs)}`
}
function formatCount(value: number): string { return new Intl.NumberFormat().format(Math.round(value)) }
function formatBytes(value: number): string {
  if (value < 1_000) return `${Math.round(value)} B`
  if (value < 1_000_000) return `${(value / 1_000).toFixed(1)} KB`
  return `${(value / 1_000_000).toFixed(2)} MB`
}


function formatBitrate(bits: number | undefined): string {
  if (!bits) return '—'
  if (bits >= 1_000_000) return `${(bits / 1_000_000).toFixed(1)} Mb/s`
  return `${Math.round(bits / 1_000)} Kb/s`
}

function updatePickerControls(): void { goLiveButton.disabled = publishing || selectedSourceId === null || sourcesEl.getAttribute('aria-busy') === 'true' }
function requireName(): boolean { if (nameInput.value.trim()) return true; openSettings(); showNote(settingsNote, 'Add a display name before joining a room.', 'warn'); nameInput.focus(); return false }
async function persistConfig(): Promise<AppConfig | null> {
  try {
    const saved = await window.sharescreen.saveConfig(readForm())
    if (!saved.ok) { showNote(settingsNote, saved.error, 'error'); return null }
    fillForm(saved.value); return saved.value
  } catch (error) { showNote(settingsNote, messageOf(error), 'error'); return null }
}
function readForm(): AppConfig { return { displayName: nameInput.value, showStreamStatistics: showStreamStatisticsInput.checked, checkForUpdatesOnStartup: checkForUpdatesOnStartupInput.checked, updateChannel: 'stable', hardwareAcceleration: hardwareAccelerationInput.checked, showChatBubbles: showChatBubblesInput.checked, keybinds: { ...keybindDraft }, voiceEnabled: voiceEnabledInput.checked, voiceInputDeviceId: voiceInput.value || 'default', voiceInputVolume: Number(voiceInputVolume.value) / 100, voiceNoiseSuppression: noiseSuppressionInput.checked, voiceSuppressionStrength: Number(suppressionStrengthInput.value) / 100, voiceEchoCancellation: echoCancellationInput.checked, voiceAutoGainControl: autoGainControlInput.checked, voiceNoiseGate: noiseGateInput.checked, voiceAutoInputSensitivity: autoSensitivityInput.checked, voiceInputSensitivity: Number(sensitivityInput.value) } }
function fillForm(config: AppConfig): void {
  savedConfig = config
  nameInput.value = config.displayName
  showStatistics = config.showStreamStatistics
  setTelemetryEnabled(showStatistics)
  checkForUpdatesOnStartupInput.checked = config.checkForUpdatesOnStartup
  const updateButton = byId('check-for-updates', HTMLButtonElement)
  checkForUpdatesOnStartupInput.disabled = !capabilities.automaticUpdates
  updateButton.disabled = !capabilities.automaticUpdates
  if (!capabilities.automaticUpdates) {
    const reason = 'This build cannot update itself. Use the AppImage from GitHub Releases.'
    checkForUpdatesOnStartupInput.title = reason
    updateButton.title = reason
  }
  // updateChannelInput.value = config.updateChannel === 'beta' ? 'beta' : 'stable'
  hardwareAccelerationInput.checked = config.hardwareAcceleration !== false
  showStreamStatisticsInput.checked = showStatistics
  showChatBubblesInput.checked = config.showChatBubbles === true
  chat.configure(showChatBubblesInput.checked)
  keybindDraft = { ...config.keybinds }
  renderKeybinds()
  voiceEnabledInput.checked = config.voiceEnabled !== false
  echoCancellationInput.checked = config.voiceEchoCancellation !== false
  autoGainControlInput.checked = config.voiceAutoGainControl === true
  noiseGateInput.checked = config.voiceNoiseGate !== false
  autoSensitivityInput.checked = config.voiceAutoInputSensitivity !== false
  sensitivityInput.value = String(config.voiceInputSensitivity ?? -50)
  showInputLevel()
  noiseSuppressionInput.checked = config.voiceNoiseSuppression !== false
  suppressionStrengthInput.value = String(Math.round((config.voiceSuppressionStrength ?? .8) * 100))
  syncSuppressionStrength()
  const inputDeviceId = config.voiceInputDeviceId || 'default'
  if (![...voiceInput.options].some(option => option.value === inputDeviceId)) voiceInput.append(Object.assign(document.createElement('option'), { value: inputDeviceId, textContent: 'Saved microphone' }))
  voiceInput.value = inputDeviceId
  voiceInputVolume.value = String(Math.round((config.voiceInputVolume ?? 1) * 100))
  syncVoiceInputVolume()
  syncVoiceSettings()
  elementById('profile-name').textContent = config.displayName || 'Name'
  elementById('profile-avatar').textContent = initials(config.displayName)
  elementById('profile-avatar').style.setProperty('--avatar-hue', String(avatarHue(config.displayName)))
}
function openSettings(): void {
  clearNote(settingsNote)
  keybindNote.hidden = true
  selectSettingsTab('account')
  if (!settingsDialog.open) settingsDialog.showModal()
  setVoiceInputLevelReporting(true)
  void loadAudioOutputs()
  void loadVoiceInputs()
}
function selectSettingsTab(name: string): void {
  if (name !== 'audio') stopMicrophoneTest()
  if (name !== 'keybinds') stopKeybindRecording()
  settingsDialog.querySelectorAll<HTMLButtonElement>('[data-settings-tab]').forEach(tab => {
    const selected = tab.dataset.settingsTab === name
    tab.setAttribute('aria-selected', String(selected))
    tab.tabIndex = selected ? 0 : -1
    elementById(tab.getAttribute('aria-controls')!).hidden = !selected
    if (selected) elementById('settings-section-title').textContent = tab.textContent!.trim()
  })
}
function syncVoiceInputVolume(): void {
  const value = Math.max(0, Math.min(100, Number(voiceInputVolume.value)))
  voiceInputVolumeValue.value = `${value}%`
  setVoiceInputVolume(value / 100)
  void updateMicrophoneTest()
}
function syncScreenControlsVisibility(hasVideo: boolean): void {
  if (!hasVideo) {
    screenControlsVisible = false
    if (screenControlsTimer !== null) window.clearTimeout(screenControlsTimer)
    screenControlsTimer = null
    stageWrap.classList.remove('screen-controls-idle')
    return
  }
  if (!screenControlsVisible) {
    screenControlsVisible = true
    revealScreenControls()
  }
}

function revealScreenControls(): void {
  stageWrap.classList.remove('screen-controls-idle')
  if (screenControlsTimer !== null) window.clearTimeout(screenControlsTimer)
  if (!screenControlsVisible) return
  screenControlsTimer = window.setTimeout(hideScreenControls, 1_500)
}

function hideScreenControls(): void {
  screenControlsTimer = null
  stageWrap.classList.add('screen-controls-idle')
}

function setTheater(active: boolean): void {
  if (active) closeParticipantAudio()
  document.body.classList.toggle('theater', active)
  labelButton(theaterButton, active ? 'Exit focus' : 'Focus view')
  elementById('exit-focus').hidden = !active
  if (active) revealScreenControls()
}
function renderParticipantTiles(active: boolean): void {
  participantGrid.hidden = !active
  if (!active) return
  const signature = JSON.stringify(participants)
  if (participantGrid.dataset.signature === signature) return
  participantGrid.dataset.signature = signature
  participantGrid.style.setProperty('--participant-rows', String(Math.ceil(participants.length / 2)))
  const voiceGuildId = zodiak.store.channel(currentRoom)?.guild_id
  participantGrid.replaceChildren(...participants.map((participant) => {
    const tile = Object.assign(document.createElement('article'), { className: 'participant-tile' })
    tile.style.setProperty('--avatar-hue', String(avatarHue(participant.name)))
    const avatar = makeAvatar(participant.name)
    const name = Object.assign(document.createElement('span'), { className: 'participant-name', textContent: participant.name, title: participant.local ? 'You' : participant.name })
    linkProfile(avatar, participant.id, voiceGuildId)
    linkProfile(name, participant.id, voiceGuildId)
    tile.append(avatar, name)
    return tile
  }))
}
function setPickerBusy(busy: boolean): void {
  for (const control of picker.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button, input, select')) control.disabled = busy
  sourcesEl.classList.toggle('is-locked', busy)
  if (!busy) { syncSystemAudioControls(); syncQualityControls() }
}
function showNote(note: HTMLParagraphElement, message: string, tone: 'error' | 'warn'): void {
  note.hidden = false; note.dataset.tone = tone; note.textContent = message
  // Persistent overlays such as connection loss must be closable by the user.
  if ('dismissible' in note.dataset) {
    const close = Object.assign(document.createElement('button'), { type: 'button', className: 'note-close' })
    setButtonIcon(close, 'close')
    labelButton(close, 'Dismiss')
    close.addEventListener('click', () => clearNote(note))
    note.append(close)
  }
}
function clearNote(note: HTMLParagraphElement): void { note.hidden = true; note.textContent = ''; delete note.dataset.tone }
/**
 * Short sliders cover 0–200% in fewer pixels than steps, so dragging skips
 * values. The wheel moves one step per notch to reach any exact percentage.
 */
function fineTuneOnWheel(input: HTMLInputElement): void {
  input.addEventListener('wheel', (event) => {
    if (input.disabled || event.deltaY === 0) return
    event.preventDefault()
    event.stopPropagation()
    const step = Number(input.step) || 1
    const next = Math.max(Number(input.min) || 0, Math.min(Number(input.max) || 100, input.valueAsNumber + (event.deltaY < 0 ? step : -step)))
    if (next === input.valueAsNumber) return
    input.value = String(next)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, { passive: false })
}
function messageOf(error: unknown): string { return error instanceof Error && error.message ? error.message : 'Something went wrong' }
function byId<T extends HTMLElement>(id: string, ctor: new () => T): T { const found = document.getElementById(id); if (!(found instanceof ctor)) throw new Error(`Missing #${id}`); return found }
function elementById(id: string): HTMLElement { const found = document.getElementById(id); if (!(found instanceof HTMLElement)) throw new Error(`Missing #${id}`); return found }

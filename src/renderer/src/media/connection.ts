import { diagnostic } from '../diagnostics'
import type { MediaParticipant, MediaServerFrame, PublishedTrack, SubscribedTrack, TrackSource } from '../../../shared/protocol'
import { VoiceError } from './voice-error'

export interface RemoteTrack {
  userId: string
  source: TrackSource
  track: MediaStreamTrack
  receiver: RTCRtpReceiver
}

export interface ConnectionEvents {
  onParticipants: (participants: MediaParticipant[]) => void
  onTracks: (tracks: RemoteTrack[]) => void
  /** `retry`: the network failed, so joining again may work. */
  onClosed: (reason: string, retry: boolean) => void
}

export interface ScreenSettings {
  maxBitrate: number
  maxFramerate: number
  degradationPreference: RTCDegradationPreference
}

const MIC_BITRATE = 64_000
const SCREEN_AUDIO_BITRATE = 128_000
const CONNECT_TIMEOUT_MS = 20_000
/** On `slow_down`, the screen goes to at most this share of its preset, or the server's limit if lower. */
const SLOW_DOWN_SHARE = 0.75

/** The screen bitrate to use after the server asked to slow down. */
export function slowDownBitrate(target: number, serverLimit: number): number {
  return Math.max(1, Math.min(serverLimit, Math.round(target * SLOW_DOWN_SHARE)))
}

function isStopped(transceiver: RTCRtpTransceiver): boolean {
  return transceiver.direction === 'stopped' || transceiver.currentDirection === 'stopped'
}

/** Opus in stereo, so screen audio keeps both channels. */
export function stereoOpus(sdp: string): string {
  const opus = new Set([...sdp.matchAll(/^a=rtpmap:(\d+) opus\/48000\/2/gim)].map((m) => m[1]))
  return sdp.replace(/^a=fmtp:(\d+) (.*)$/gm, (line, pt: string, params: string) => {
    if (!opus.has(pt)) return line
    const extra = ['stereo=1', 'sprop-stereo=1'].filter((p) => !params.includes(p.split('=')[0] + '='))
    return extra.length ? `a=fmtp:${pt} ${params};${extra.join(';')}` : line
  })
}

/** H.264 only. Baseline profile with packetization mode 1 first: every decoder supports it. */
export function h264Codecs(codecs: RTCRtpCodec[]): RTCRtpCodec[] {
  const h264 = codecs.filter((c) => c.mimeType.toLowerCase() === 'video/h264')
  const rank = (c: RTCRtpCodec) => (c.sdpFmtpLine?.includes('packetization-mode=1') ? 0 : 2) + (c.sdpFmtpLine?.includes('profile-level-id=42e0') ? 0 : 1)
  return [...h264].sort((a, b) => rank(a) - rank(b))
}

/**
 * Two WebRTC connections to zodiak-media: the publisher sends (this client offers) and
 * the subscriber receives (the server offers). Signaling goes through the main process.
 */
export class MediaConnection {
  readonly publisher = new RTCPeerConnection({ bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' })
  readonly subscriber = new RTCPeerConnection({ bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' })
  private readonly microphone: RTCRtpTransceiver
  private screenVideo: RTCRtpTransceiver | null = null
  private screenAudio: RTCRtpTransceiver | null = null
  /** The preset bitrate of the screen share. */
  private screenTarget = 0
  /** While set, the screen is held at a lower bitrate because the server asked to slow down. */
  private slowDownTimer: ReturnType<typeof setTimeout> | null = null
  private trackMap = new Map<string, SubscribedTrack>()
  private publishQueue: Promise<void> = Promise.resolve()
  private subscribeQueue: Promise<void> = Promise.resolve()
  private publishAnswer: ((sdp: string) => void) | null = null
  private unsubscribe: Array<() => void> = []
  private statsTimer: ReturnType<typeof setInterval> | null = null
  private statsPending = false
  private closed = false
  private failure: VoiceError | null = null
  userId = ''

  constructor(private readonly events: ConnectionEvents) {
    this.microphone = this.publisher.addTransceiver('audio', { direction: 'sendonly', sendEncodings: [{ maxBitrate: MIC_BITRATE }] })
    this.subscriber.addEventListener('track', () => this.emitTracks())
    this.statsTimer = setInterval(() => { void this.recordStats().catch(error => diagnostic('rtc.stats.error', String(error))) }, 5000)
    for (const pc of [this.publisher, this.subscriber]) {
      const role = pc === this.publisher ? 'publisher' : 'subscriber'
      for (const event of ['connectionstatechange', 'iceconnectionstatechange', 'icegatheringstatechange', 'signalingstatechange']) {
        pc.addEventListener(event, () => diagnostic('rtc.state', { role, event, connection: pc.connectionState, ice: pc.iceConnectionState, gathering: pc.iceGatheringState, signaling: pc.signalingState }))
      }
      pc.addEventListener('icecandidateerror', event => diagnostic('rtc.ice.error', { role, code: event.errorCode, text: event.errorText }))
      pc.addEventListener('track', event => {
        diagnostic('rtc.track', { role, kind: event.track.kind })
        for (const name of ['ended', 'mute', 'unmute']) event.track.addEventListener(name, () => diagnostic('rtc.track.' + name, { role, kind: event.track.kind }))
      })
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'failed') this.fail('The voice connection was lost.', true)
      })
    }
  }

  async open(channelId: string): Promise<void> {
    diagnostic('rtc.open', { channelId })
    const media = window.zodiak.media
    let joined: (participants: MediaParticipant[]) => void = () => undefined
    const joinedPromise = new Promise<MediaParticipant[]>((resolve, reject) => {
      joined = resolve
      this.abortOpen = reject
    })
    this.unsubscribe.push(
      media.onFrame((frame) => this.handle(frame, joined)),
      media.onClosed((reason) => this.fail(reason, true)),
    )
    const result = await media.connect(channelId)
    if (!result.ok) {
      // An `error` frame arrives before the failed result and names the real reason.
      // Otherwise the API failed: unreachable, rate limited, or a server error may pass.
      const status = result.status
      const failure = this.failure ?? new VoiceError(result.error, status === 0 || status === 429 || status >= 500)
      this.close()
      throw failure
    }
    this.events.onParticipants(await joinedPromise)
    this.abortOpen = null
    await this.renegotiate()
    await this.waitConnected()
  }

  private abortOpen: ((error: VoiceError) => void) | null = null

  private handle(frame: MediaServerFrame, joined: (participants: MediaParticipant[]) => void): void {
    if (this.closed) return
    switch (frame.op) {
      case 'joined':
        this.userId = frame.user_id
        joined(frame.participants)
        return
      case 'participants':
        this.events.onParticipants(frame.participants)
        return
      case 'publish_answer':
        this.publishAnswer?.(frame.sdp)
        this.publishAnswer = null
        return
      case 'subscribe_offer':
        this.subscribeQueue = this.subscribeQueue.then(() => this.acceptOffer(frame.sdp, frame.tracks)).catch((error: unknown) => {
          this.fail(`Could not receive media: ${error instanceof Error ? error.message : String(error)}`, false)
        })
        return
      case 'slow_down':
        void this.slowDown(frame.max_bitrate, frame.seconds).catch(error => diagnostic('screen.slow_down.error', String(error)))
        return
      case 'error':
        this.fail(frame.message, frame.retry)
    }
  }

  private async acceptOffer(sdp: string, tracks: SubscribedTrack[]): Promise<void> {
    if (this.closed) return
    await this.subscriber.setRemoteDescription({ type: 'offer', sdp })
    const answer = await this.subscriber.createAnswer()
    const munged = { type: answer.type, sdp: stereoOpus(answer.sdp ?? '') }
    await this.subscriber.setLocalDescription(munged)
    window.zodiak.media.send({ op: 'subscribe_answer', sdp: munged.sdp })
    this.trackMap = new Map(tracks.map((t) => [t.mid, t]))
    this.emitTracks()
  }

  private emitTracks(): void {
    const tracks: RemoteTrack[] = []
    for (const transceiver of this.subscriber.getTransceivers()) {
      const mapped = transceiver.mid ? this.trackMap.get(transceiver.mid) : undefined
      if (!mapped || isStopped(transceiver) || transceiver.currentDirection === 'inactive') continue
      tracks.push({ userId: mapped.user_id, source: mapped.source, track: transceiver.receiver.track, receiver: transceiver.receiver })
    }
    this.events.onTracks(tracks)
  }

  /** Publisher negotiation. Calls are queued, so only one offer is open at a time. */
  renegotiate(): Promise<void> {
    const run = async () => {
      if (this.closed) return
      const offer = await this.publisher.createOffer()
      await this.publisher.setLocalDescription(offer)
      const tracks: PublishedTrack[] = []
      const add = (transceiver: RTCRtpTransceiver | null, source: TrackSource) => {
        if (transceiver?.mid && !isStopped(transceiver)) tracks.push({ mid: transceiver.mid, source })
      }
      add(this.microphone, 'microphone')
      add(this.screenVideo, 'screen')
      add(this.screenAudio, 'screen_audio')
      const answered = new Promise<string>((resolve, reject) => {
        this.publishAnswer = resolve
        setTimeout(() => reject(new VoiceError('The voice server did not answer.', true)), CONNECT_TIMEOUT_MS)
      })
      window.zodiak.media.send({ op: 'publish', sdp: this.publisher.localDescription?.sdp ?? '', tracks })
      const sdp = await answered
      await this.publisher.setRemoteDescription({ type: 'answer', sdp: stereoOpus(sdp) })
    }
    const result = this.publishQueue.then(run)
    this.publishQueue = result.catch(() => undefined)
    return result
  }

  private waitConnected(): Promise<void> {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (this.closed) { reject(this.failure ?? new VoiceError('The voice connection closed.', true)); return true }
        if (this.publisher.connectionState === 'connected' && this.subscriber.connectionState === 'connected') { resolve(); return true }
        return false
      }
      if (check()) return
      const timer = setInterval(() => { if (check()) clearInterval(timer) }, 50)
      setTimeout(() => { clearInterval(timer); if (!check()) reject(new VoiceError('Could not connect to the voice server.', true)) }, CONNECT_TIMEOUT_MS)
    })
  }

  async setMicrophone(track: MediaStreamTrack | null): Promise<void> {
    diagnostic('microphone.replace', { kind: track?.kind, state: track?.readyState })
    track?.addEventListener('ended', () => diagnostic('microphone.ended'))
    await this.microphone.sender.replaceTrack(track)
  }

  sendState(muted: boolean, deafened: boolean, voiceEnabled: boolean): void {
    window.zodiak.media.send({ op: 'state', muted, deafened, voice_enabled: voiceEnabled })
  }

  watch(userId: string, watching: boolean): void {
    window.zodiak.media.send({ op: 'watch', user_id: userId, watching })
  }

  /** The bitrate cap the screen share uses now: the preset, or lower after `slow_down`. */
  get screenBitrate(): number | undefined {
    return this.screenSender?.getParameters().encodings[0]?.maxBitrate
  }

  private async setScreenBitrate(bitrate: number): Promise<void> {
    const sender = this.screenSender
    if (!sender) return
    const parameters = sender.getParameters()
    const encoding = parameters.encodings[0]
    if (!encoding || encoding.maxBitrate === bitrate) return
    encoding.maxBitrate = bitrate
    await sender.setParameters(parameters)
  }

  /**
   * The server asked to send less. The share keeps going at a lower bitrate, and goes back to
   * the preset when no new request arrives for `seconds`.
   */
  private async slowDown(serverLimit: number, seconds: number): Promise<void> {
    if (!this.screenSender || !this.screenTarget) return
    const bitrate = slowDownBitrate(this.screenTarget, serverLimit)
    diagnostic('screen.slow_down', { target: this.screenTarget, bitrate, seconds })
    if (this.slowDownTimer) clearTimeout(this.slowDownTimer)
    this.slowDownTimer = setTimeout(() => {
      this.slowDownTimer = null
      if (this.closed || !this.screenTarget) return
      diagnostic('screen.slow_down.end', { bitrate: this.screenTarget })
      void this.setScreenBitrate(this.screenTarget).catch(error => diagnostic('screen.slow_down.error', String(error)))
    }, Math.max(1, seconds) * 1000)
    await this.setScreenBitrate(bitrate)
  }

  private clearSlowDown(): void {
    if (this.slowDownTimer) clearTimeout(this.slowDownTimer)
    this.slowDownTimer = null
  }

  get screenSender(): RTCRtpSender | null {
    return this.screenVideo && !isStopped(this.screenVideo) ? this.screenVideo.sender : null
  }

  async startScreen(video: MediaStreamTrack, audio: MediaStreamTrack | null, settings: ScreenSettings): Promise<void> {
    diagnostic('screen.start', { settings, videoState: video.readyState, audio: Boolean(audio) })
    video.addEventListener('ended', () => diagnostic('screen.track.ended'))
    await this.stopScreen(false)
    const transceiver = this.publisher.addTransceiver(video, {
      direction: 'sendonly',
      sendEncodings: [{ maxBitrate: settings.maxBitrate, maxFramerate: settings.maxFramerate, priority: 'high', networkPriority: 'high' }],
    })
    const capabilities = RTCRtpSender.getCapabilities('video')
    const codecs = capabilities ? h264Codecs(capabilities.codecs) : []
    if (!codecs.length) throw new Error('This computer cannot send H.264 video.')
    transceiver.setCodecPreferences(codecs)
    this.screenVideo = transceiver
    this.screenTarget = settings.maxBitrate
    if (audio) {
      this.screenAudio = this.publisher.addTransceiver(audio, { direction: 'sendonly', sendEncodings: [{ maxBitrate: SCREEN_AUDIO_BITRATE }] })
    }
    await this.renegotiate()
    const parameters = transceiver.sender.getParameters()
    parameters.degradationPreference = settings.degradationPreference
    await transceiver.sender.setParameters(parameters).catch(() => undefined)
  }

  /** Removes only the screen audio, keeping the screen video live. */
  async stopScreenAudio(): Promise<void> {
    const transceiver = this.screenAudio
    this.screenAudio = null
    if (!transceiver || isStopped(transceiver)) return
    transceiver.sender.track?.stop()
    transceiver.stop()
    if (!this.closed) await this.renegotiate()
  }

  async stopScreen(renegotiate = true): Promise<void> {
    diagnostic('screen.stop', { renegotiate })
    const had = Boolean(this.screenVideo || this.screenAudio)
    for (const transceiver of [this.screenVideo, this.screenAudio]) {
      if (!transceiver || isStopped(transceiver)) continue
      transceiver.sender.track?.stop()
      transceiver.stop()
    }
    this.screenVideo = null
    this.screenAudio = null
    this.screenTarget = 0
    this.clearSlowDown()
    if (had && renegotiate && !this.closed) await this.renegotiate()
  }

  private fail(reason: string, retry: boolean): void {
    diagnostic('rtc.fail', { reason, retry })
    if (this.closed) return
    this.failure = new VoiceError(reason, retry)
    this.abortOpen?.(this.failure)
    this.abortOpen = null
    this.close()
    this.events.onClosed(reason, retry)
  }

  private async recordStats(): Promise<void> {
    if (this.closed || this.statsPending) return
    // Avoid collecting stats when the user is not recording.
    if (!(await window.sharescreen.diagnosticsStatus()).recording) return
    this.statsPending = true
    try {
      for (const [role, pc] of [['publisher', this.publisher], ['subscriber', this.subscriber]] as const) {
        const report = await pc.getStats()
        const samples: Record<string, unknown>[] = []
        report.forEach(stat => {
          if (!['inbound-rtp', 'outbound-rtp', 'remote-inbound-rtp', 'candidate-pair', 'transport'].includes(stat.type)) return
          const sample: Record<string, unknown> = {}
          for (const key of ['id', 'type', 'timestamp', 'kind', 'state', 'nominated', 'bytesSent', 'bytesReceived', 'packetsSent', 'packetsReceived', 'packetsLost', 'jitter', 'roundTripTime', 'currentRoundTripTime', 'availableOutgoingBitrate', 'framesEncoded', 'framesDecoded', 'framesDropped', 'framesPerSecond', 'qualityLimitationReason', 'dtlsState', 'iceState']) {
            if (stat[key] !== undefined) sample[key] = stat[key]
          }
          samples.push(sample)
        })
        diagnostic('rtc.stats', { role, samples })
      }
    } catch (error) { diagnostic('rtc.stats.error', String(error)) }
    finally { this.statsPending = false }
  }

  close(): void {
    if (this.closed) return
    diagnostic('rtc.close')
    if (this.statsTimer) clearInterval(this.statsTimer)
    this.statsTimer = null
    this.clearSlowDown()
    this.closed = true
    this.publishAnswer = null
    for (const stop of this.unsubscribe) stop()
    this.unsubscribe = []
    void window.zodiak.media.disconnect()
    this.publisher.close()
    this.subscriber.close()
  }
}

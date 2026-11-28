import type { Channel, ChannelKind, CreateInviteRequest, GuildSnapshot, Invite, Id, Message, PersonSettings, UpdatePersonSettingsRequest, User, UserSettings } from '../../../shared/protocol'
import type { GatewayState } from '../../../shared/zodiak'
import { makeAvatar } from '../avatar'
import { icon, labelButton } from '../icons'
import { api, errorText } from './api'
import { mentionsUser } from './mentions'
import { linkProfile } from './profile'
import { ZodiakStore } from './store'
import { TextChannelView } from './text-view'

export interface VoiceBridge {
  /** The voice channel the user is connected to, if any. */
  currentVoiceChannel: () => Id | null
  joinVoice: (channel: Channel) => Promise<void>
  /** Leaves voice. The reason, when given, is shown to the user. */
  leaveVoice: (reason?: string) => Promise<void>
  /** The layout changed (server, channel or view). Re-render the rest of the app. */
  layoutChanged: () => void
  /** The account (or its display name) changed. */
  userChanged: (user: User | null) => void
  /** Saving an account setting failed. */
  settingsFailed: (message: string) => void
  /** The user opened a text channel, so a private conversation that was open closes. */
  textChannelSelected: () => void
  /** Opens the private conversation with this person. */
  openConversation: (userId: Id) => void
}

/** Slider moves are saved once the user stops moving it for this long. */
const SETTINGS_SAVE_DELAY_MS = 400

type View = 'text' | 'voice'
const SELECTION_KEY = 'zodiak.selection'

function el<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id)
  if (!(element instanceof type)) throw new Error(`Missing #${id}`)
  return element
}

function showNote(note: HTMLElement, message: string, tone: 'error' | 'info' = 'error'): void {
  note.textContent = message
  note.dataset.tone = tone
  note.hidden = false
}

function clearNote(note: HTMLElement): void {
  note.hidden = true
  note.textContent = ''
}

/** Initials for a server button: up to two characters. */
export function guildInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const initials = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)
  return [...initials].slice(0, 2).join('').toUpperCase()
}

/** Accepts a bare invite code or a pasted text that contains one. */
export function parseInviteCode(value: string): string | null {
  const match = value.trim().match(/([A-Za-z0-9]{10})\s*$/)
  return match ? match[1] : null
}

function remaining(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000))
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`
  const days = Math.round(hours / 24)
  return `${days} days`
}

/** One line about how long and how often an invite still works. */
export function inviteDetails(invite: Invite, now = Date.now()): string {
  const expires = invite.expires_at ? `Expires in ${remaining(Date.parse(invite.expires_at) - now)}` : 'Never expires'
  const uses = invite.max_uses === null ? 'no use limit' : `${invite.uses} of ${invite.max_uses} use${invite.max_uses === 1 ? '' : 's'}`
  return `${expires}, ${uses}.`
}

export class ZodiakUi {
  readonly store = new ZodiakStore()
  private guildId: Id | null = null
  private textChannelId: Id | null = null
  private view: View = 'text'
  private joiningVoice: Id | null = null
  private lostChannelTimer: number | null = null
  private gatewayState: GatewayState = 'offline'
  private signedIn = false
  private authMode: 'login' | 'register' = 'login'
  private readonly text: TextChannelView
  private channelDialogTarget: { guildId: Id; kind: ChannelKind; channel?: Channel } | null = null
  private confirmAction: (() => Promise<void>) | null = null
  /** The invite the invite dialog shows; `null` while it offers the create form. */
  private shownInvite: Invite | null = null
  private inviteTimer: number | null = null
  /** A private conversation is open in the chat area instead of the text channel. */
  private conversationOpen = false

  private readonly rail = el('room-list', HTMLDivElement)
  private readonly channelList = el('channel-list', HTMLElement)
  private readonly guildName = el('guild-name', HTMLHeadingElement)
  private readonly banner = el('connection-banner', HTMLParagraphElement)
  private readonly pendingPeople = new Map<Id, UpdatePersonSettingsRequest>()
  private settingsTimer: number | null = null

  constructor(private readonly bridge: VoiceBridge) {
    this.text = new TextChannelView(this.store, (title, message, action, run) => this.confirm(title, message, action, run))
    this.restoreSelection()
    this.store.subscribe((change) => {
      if (change.kind === 'messages') return
      this.reconcileSelection()
      this.render()
      if (change.kind === 'all' || this.store.user) bridge.userChanged(this.store.user)
      bridge.layoutChanged()
    })
    window.zodiak.onEvent((event) => {
      this.store.apply(event)
      if (event.t === 'MESSAGE_CREATE') this.checkMention(event.d)
    })
    window.zodiak.onGatewayState((state) => {
      this.gatewayState = state
      this.banner.hidden = !this.signedIn || state === 'ready'
      this.banner.textContent = state === 'connecting' ? 'Connecting…' : 'Offline'
    })
    window.zodiak.onSignedOut(() => void this.signedOut('You were logged out.'))
    this.bind()
  }

  // ---- Public state for main.ts ----

  hasGuild(): boolean {
    return this.signedIn && this.store.guild(this.guildId) !== undefined
  }

  isTextView(): boolean {
    return this.hasGuild() && this.view === 'text' && (this.textChannelId !== null || this.conversationOpen)
  }

  /** Shows the chat area, for a private conversation (`true`) or the text channel (`false`). */
  showConversation(open: boolean): void {
    this.conversationOpen = open
    if (open) this.view = 'text'
    this.text.open(this.isTextView() ? this.textChannelId : null)
    this.clearSeenMentions()
    this.render()
    this.bridge.layoutChanged()
  }

  private closeConversation(): void {
    if (!this.conversationOpen) return
    this.conversationOpen = false
    this.bridge.textChannelSelected()
  }

  /** The channel the user is reading now, if any. */
  private readingChannel(): Id | null {
    return this.isTextView() && !this.conversationOpen ? this.textChannelId : null
  }

  private clearSeenMentions(): void {
    const channel = this.readingChannel()
    if (channel) this.store.clearMentions(channel)
  }

  /** A message that mentions this user counts as unseen until the channel is open, and notifies while zodiak is in the background. */
  private checkMention(message: Message): void {
    const self = this.store.user
    const members = this.store.guild(message.guild_id)?.members ?? []
    if (!self || message.author.id === self.id || !mentionsUser(message.content, members, self.id)) return
    const reading = this.readingChannel() === message.channel_id
    if (!reading) this.store.addMention(message.channel_id)
    if (reading && document.hasFocus()) return
    try {
      const channel = this.store.channel(message.channel_id)
      const notification = new Notification(`${message.author.display_name} in #${channel?.name ?? ''}`, { body: message.content.slice(0, 200), silent: false })
      notification.addEventListener('click', () => {
        window.focus()
        const target = this.store.channel(message.channel_id)
        if (!target) return
        this.selectGuild(target.guild_id)
        void this.selectChannel(target)
      })
    } catch { /* Notifications are not available. */ }
  }

  channelName(id: Id | null): string | undefined {
    return this.store.channel(id)?.name
  }

  user(): User | null {
    return this.store.user
  }

  /** How this user hears another person (saved on the server). */
  person(userId: Id): PersonSettings {
    return this.store.person(userId)
  }

  savedPeople(): PersonSettings[] {
    return this.store.savedPeople()
  }

  /** The display name of someone who shares a server with the user, so they can get private messages. */
  displayName(userId: Id): string | undefined {
    for (const g of this.store.guilds) {
      const member = g.members.find((m) => m.user.id === userId)
      if (member) return member.user.display_name
    }
    return undefined
  }

  /** Shows the change at once and saves it shortly after the last change. */
  savePerson(userId: Id, patch: UpdatePersonSettingsRequest): void {
    this.store.updatePerson(userId, patch)
    this.pendingPeople.set(userId, { ...this.pendingPeople.get(userId), ...patch })
    if (this.settingsTimer === null) this.settingsTimer = window.setTimeout(() => void this.flushSettings(), SETTINGS_SAVE_DELAY_MS)
  }

  /** Sends every pending setting now. */
  async flushSettings(): Promise<void> {
    if (this.settingsTimer !== null) window.clearTimeout(this.settingsTimer)
    this.settingsTimer = null
    const pending = [...this.pendingPeople]
    this.pendingPeople.clear()
    const results = await Promise.allSettled(pending.map(([userId, patch]) => api<PersonSettings>('PUT', `/v1/users/@me/settings/people/${userId}`, patch)))
    const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
    if (failed) this.bridge.settingsFailed(`Could not save your volume settings: ${errorText(failed.reason)}`)
  }

  async start(): Promise<void> {
    const session = await window.zodiak.session()
    if (session.state === 'signed-in') this.signIn(session.user)
    else if (session.state === 'offline') this.showOffline(session.error)
    else this.showAuth()
  }

  async updateDisplayName(name: string): Promise<User> {
    const user = await api<User>('PATCH', '/v1/users/@me', { display_name: name })
    this.store.apply({ t: 'USER_UPDATE', d: user })
    return user
  }

  async logout(everywhere: boolean): Promise<void> {
    await this.flushSettings()
    await window.zodiak.logout(everywhere)
    await this.signedOut(null)
  }

  /** Called when a voice connection starts or ends. */
  voiceChanged(): void {
    if (!this.bridge.currentVoiceChannel() && !this.joiningVoice && this.view === 'voice') this.view = 'text'
    this.render()
  }

  /** Returns to the current call's stage, switching servers if needed. */
  showVoice(): void {
    const voice = this.store.channel(this.bridge.currentVoiceChannel())
    if (!voice) return
    this.selectGuild(voice.guild_id)
    void this.selectChannel(voice)
  }

  // ---- Session ----

  private signIn(user: User): void {
    this.signedIn = true
    this.store.user = user
    document.body.classList.remove('signed-out')
    el('auth-screen', HTMLElement).hidden = true
    el('account-username', HTMLParagraphElement).textContent = `Username: ${user.username}`
    this.bridge.userChanged(user)
    this.render()
    this.bridge.layoutChanged()
  }

  private async signedOut(message: string | null): Promise<void> {
    if (!this.signedIn) return
    this.signedIn = false
    // The session is gone, so changes that were not sent yet cannot be saved.
    if (this.settingsTimer !== null) window.clearTimeout(this.settingsTimer)
    this.settingsTimer = null
    this.pendingPeople.clear()
    await this.bridge.leaveVoice().catch(() => undefined)
    for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) dialog.close()
    this.store.reset()
    this.text.close()
    this.bridge.userChanged(null)
    this.showAuth()
    if (message) showNote(el('auth-note', HTMLParagraphElement), message, 'info')
    this.bridge.layoutChanged()
  }

  private showAuth(): void {
    document.body.classList.add('signed-out')
    el('auth-screen', HTMLElement).hidden = false
    el('auth-form', HTMLFormElement).hidden = false
    el('auth-offline', HTMLDivElement).hidden = true
    this.setAuthMode(this.authMode)
    el('auth-username', HTMLInputElement).focus()
  }

  private showOffline(message: string): void {
    document.body.classList.add('signed-out')
    el('auth-screen', HTMLElement).hidden = false
    el('auth-form', HTMLFormElement).hidden = true
    el('auth-offline', HTMLDivElement).hidden = false
    el('auth-offline-message', HTMLParagraphElement).textContent = message
  }

  private setAuthMode(mode: 'login' | 'register'): void {
    this.authMode = mode
    const register = mode === 'register'
    el('auth-tab-login', HTMLButtonElement).setAttribute('aria-selected', String(!register))
    el('auth-tab-register', HTMLButtonElement).setAttribute('aria-selected', String(register))
    el('auth-display-name-field', HTMLLabelElement).hidden = !register
    el('auth-hint', HTMLParagraphElement).hidden = !register
    el('auth-password', HTMLInputElement).autocomplete = register ? 'new-password' : 'current-password'
    el('auth-submit', HTMLButtonElement).textContent = register ? 'Create account' : 'Log in'
    clearNote(el('auth-note', HTMLParagraphElement))
  }

  private async submitAuth(): Promise<void> {
    const note = el('auth-note', HTMLParagraphElement)
    const submit = el('auth-submit', HTMLButtonElement)
    const username = el('auth-username', HTMLInputElement).value.trim()
    const password = el('auth-password', HTMLInputElement)
    const displayName = el('auth-display-name', HTMLInputElement).value.trim()
    if (!username || !password.value) return showNote(note, 'Enter your username and password.')
    clearNote(note)
    submit.disabled = true
    try {
      const result = this.authMode === 'register'
        ? await window.zodiak.register({ username, password: password.value, ...(displayName ? { display_name: displayName } : {}) })
        : await window.zodiak.login({ username, password: password.value })
      if (!result.ok) {
        const wait = result.retryAfterMs ? ` Try again in ${Math.ceil(result.retryAfterMs / 1000)} s.` : ''
        showNote(note, `${result.error}${wait}`)
        return
      }
      password.value = ''
      this.signIn(result.value)
    } finally {
      submit.disabled = false
    }
  }

  // ---- Selection ----

  private restoreSelection(): void {
    try {
      const saved = JSON.parse(localStorage.getItem(SELECTION_KEY) ?? '{}') as { guildId?: string; channels?: Record<string, string> }
      this.guildId = typeof saved.guildId === 'string' ? saved.guildId : null
    } catch { this.guildId = null }
  }

  private lastChannels(): Record<string, string> {
    try {
      const saved = JSON.parse(localStorage.getItem(SELECTION_KEY) ?? '{}') as { channels?: Record<string, string> }
      return saved.channels && typeof saved.channels === 'object' ? saved.channels : {}
    } catch { return {} }
  }

  private saveSelection(): void {
    const channels = this.lastChannels()
    if (this.guildId && this.textChannelId) channels[this.guildId] = this.textChannelId
    localStorage.setItem(SELECTION_KEY, JSON.stringify({ guildId: this.guildId, channels }))
  }

  /** Keeps the selection valid after servers or channels change. */
  private reconcileSelection(): void {
    const guilds = this.store.guilds
    if (!this.store.guild(this.guildId)) this.guildId = guilds[0]?.guild.id ?? null
    const snapshot = this.store.guild(this.guildId)
    const textChannels = snapshot?.channels.filter((c) => c.kind === 'text') ?? []
    if (!textChannels.some((c) => c.id === this.textChannelId)) {
      const remembered = this.guildId ? this.lastChannels()[this.guildId] : undefined
      this.textChannelId = textChannels.find((c) => c.id === remembered)?.id ?? textChannels[0]?.id ?? null
    }
    const voice = this.bridge.currentVoiceChannel()
    if (voice && !this.store.channel(voice) && this.lostChannelTimer === null) {
      // The media server disconnects removed members itself, with the reason. This is
      // the fallback if its message does not arrive.
      this.lostChannelTimer = window.setTimeout(() => {
        this.lostChannelTimer = null
        const current = this.bridge.currentVoiceChannel()
        if (current && !this.store.channel(current)) void this.bridge.leaveVoice('You no longer have access to this voice channel.')
      }, 2_000)
    }
    if (this.view === 'voice' && !voice && !this.joiningVoice) this.view = 'text'
    this.text.open(this.isTextView() ? this.textChannelId : null)
    this.clearSeenMentions()
  }

  private selectGuild(guildId: Id): void {
    if (this.guildId === guildId) return
    this.guildId = guildId
    this.textChannelId = null
    this.closeConversation()
    const voice = this.store.channel(this.bridge.currentVoiceChannel())
    this.view = voice?.guild_id === guildId ? 'voice' : 'text'
    this.reconcileSelection()
    this.saveSelection()
    this.render()
    this.bridge.layoutChanged()
  }

  private async selectChannel(channel: Channel): Promise<void> {
    if (channel.kind === 'text') {
      this.textChannelId = channel.id
      this.view = 'text'
      this.closeConversation()
      this.saveSelection()
      this.clearSeenMentions()
    } else if (this.bridge.currentVoiceChannel() === channel.id) {
      this.view = 'voice'
    } else {
      this.view = 'voice'
      this.joiningVoice = channel.id
      this.render()
      this.bridge.layoutChanged()
      try { await this.bridge.joinVoice(channel) } finally { this.joiningVoice = null }
      if (this.bridge.currentVoiceChannel() !== channel.id) this.view = 'text'
    }
    this.text.open(this.isTextView() ? this.textChannelId : null)
    this.render()
    this.bridge.layoutChanged()
  }

  // ---- Rendering ----

  render(): void {
    document.body.classList.toggle('has-guild', this.hasGuild())
    document.body.classList.toggle('view-text', this.isTextView())
    const membersVisible = !this.store.membersHidden
    document.body.classList.toggle('members-hidden', !membersVisible)
    const toggle = el('member-list-toggle', HTMLButtonElement)
    toggle.setAttribute('aria-pressed', String(membersVisible))
    labelButton(toggle, membersVisible ? 'Hide members' : 'Show members')
    this.banner.hidden = !this.signedIn || this.gatewayState === 'ready'
    this.renderRail()
    this.renderSidebar()
    this.renderMemberList()
  }

  /** The server's members, online first. Shown on the right of text channels. */
  private renderMemberList(): void {
    const list = el('member-list', HTMLElement)
    const snapshot = this.store.guild(this.guildId)
    list.replaceChildren()
    if (!snapshot) return
    const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })
    const members = [...snapshot.members].sort((a, b) => collator.compare(a.user.display_name, b.user.display_name))
    const groups: Array<[string, typeof members]> = [
      ['Online', members.filter((m) => this.store.isOnline(m.user.id))],
      ['Offline', members.filter((m) => !this.store.isOnline(m.user.id))],
    ]
    for (const [label, people] of groups) {
      if (!people.length) continue
      list.append(Object.assign(document.createElement('h3'), { className: 'member-group', textContent: `${label} — ${people.length}` }))
      for (const member of people) {
        const online = label === 'Online'
        const row = Object.assign(document.createElement('div'), { className: `member-row${online ? '' : ' is-offline'}` })
        row.title = `@${member.user.username}`
        const name = member.user.display_name
        const avatar = makeAvatar(name, 'member-row-avatar')
        avatar.append(Object.assign(document.createElement('i'), { className: `presence-dot${online ? ' is-online' : ''}` }))
        avatar.removeAttribute('aria-hidden')
        avatar.setAttribute('role', 'img')
        avatar.setAttribute('aria-label', online ? 'Online' : 'Offline')
        const rowName = Object.assign(document.createElement('span'), { className: 'member-row-name', textContent: name })
        linkProfile(avatar, member.user.id, snapshot.guild.id)
        linkProfile(rowName, member.user.id, snapshot.guild.id)
        row.append(avatar, rowName)
        if (member.user.id === snapshot.guild.owner_id) {
          const crown = Object.assign(document.createElement('span'), { className: 'member-owner', title: 'Owner', innerHTML: icon('crown') })
          crown.setAttribute('role', 'img')
          crown.setAttribute('aria-label', 'Owner')
          row.append(crown)
        }
        if (member.user.id !== this.store.user?.id) {
          const message = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-button member-row-message', innerHTML: icon('chat') })
          labelButton(message, `Message ${name}`)
          message.addEventListener('click', () => this.bridge.openConversation(member.user.id))
          row.append(message)
        }
        list.append(row)
      }
    }
  }

  private renderRail(): void {
    this.rail.replaceChildren()
    if (!this.signedIn) return
    const voiceGuild = this.store.channel(this.bridge.currentVoiceChannel())?.guild_id
    for (const { guild } of this.store.guilds) {
      const row = Object.assign(document.createElement('div'), { className: 'room-row' })
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'room', textContent: guildInitials(guild.name) })
      const active = guild.id === this.guildId
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', String(active))
      labelButton(button, guild.name)
      if (guild.id === voiceGuild) button.append(Object.assign(document.createElement('i'), { className: 'live-dot', ariaLabel: 'Connected to voice' }))
      const mentions = this.store.guildMentionCount(guild.id)
      if (mentions) {
        button.append(Object.assign(document.createElement('span'), { className: 'chat-badge mention-badge', textContent: mentions > 99 ? '+99' : String(mentions) }))
        labelButton(button, `${guild.name}, ${mentions} mention${mentions === 1 ? '' : 's'}`)
      }
      button.addEventListener('click', () => this.selectGuild(guild.id))
      row.append(button)
      this.rail.append(row)
    }
  }

  private renderSidebar(): void {
    const snapshot = this.store.guild(this.guildId)
    // The voice panel (with volumes and speaking indicators) docks under the connected
    // voice channel. Park it while the sidebar is rebuilt.
    const panel = el('members-panel', HTMLElement)
    panel.classList.add('is-parked')
    this.channelList.after(panel)
    this.channelList.replaceChildren()
    el('guild-header', HTMLElement).hidden = !snapshot
    if (!snapshot) return
    this.guildName.textContent = snapshot.guild.name
    this.guildName.title = snapshot.guild.name
    const owner = this.store.isOwner(snapshot.guild.id)
    for (const kind of ['text', 'voice'] as ChannelKind[]) {
      const channels = snapshot.channels.filter((c) => c.kind === kind)
      const heading = Object.assign(document.createElement('div'), { className: 'section-heading channel-heading' })
      heading.append(Object.assign(document.createElement('span'), { textContent: kind === 'text' ? 'Text channels' : 'Voice channels' }))
      if (owner) {
        const add = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-button', innerHTML: icon('plus') })
        labelButton(add, kind === 'text' ? 'Create text channel' : 'Create voice channel')
        add.addEventListener('click', () => this.openChannelDialog(snapshot, undefined, kind))
        heading.append(add)
      }
      this.channelList.append(heading)
      for (const channel of channels) {
        this.channelList.append(this.channelRow(snapshot, channel, owner))
        if (channel.kind !== 'voice') continue
        if (channel.id === this.bridge.currentVoiceChannel()) {
          panel.classList.remove('is-parked')
          this.channelList.append(panel)
        } else {
          this.voiceMembers(snapshot, channel)
        }
      }
    }
  }

  /** The people connected to a voice channel, under its row. */
  private voiceMembers(snapshot: GuildSnapshot, channel: Channel): void {
    const state = this.store.voice.get(channel.id)
    if (!state?.participants.length) return
    // Same markup and classes as the voice panel (main.ts renderMembers), so people look the
    // same before and after you join.
    const list = Object.assign(document.createElement('div'), { className: 'voice-members' })
    list.setAttribute('role', 'list')
    list.setAttribute('aria-label', `In ${channel.name}`)
    for (const participant of state.participants) {
      const member = Object.assign(document.createElement('div'), { className: 'member' })
      member.setAttribute('role', 'listitem')
      const name = this.store.memberName(snapshot.guild.id, participant.user_id) ?? 'Unknown'
      const avatar = makeAvatar(name)
      const memberName = Object.assign(document.createElement('span'), { className: 'member-name', textContent: name })
      linkProfile(avatar, participant.user_id, snapshot.guild.id)
      linkProfile(memberName, participant.user_id, snapshot.guild.id)
      member.append(avatar, memberName)
      if (participant.streaming) member.append(Object.assign(document.createElement('span'), { className: 'member-live', textContent: 'LIVE' }))
      const local = participant.user_id === this.store.user?.id
      const actions = Object.assign(document.createElement('div'), { className: `member-actions${local ? ' member-actions-local' : ''}` })
      const status = Object.assign(document.createElement('span'), { className: 'member-voice-status' })
      for (const [show, glyph, label] of [[participant.muted, 'mic-off', 'microphone is muted'], [participant.deafened, 'headphones-off', 'is deafened']] as const) {
        if (!show) continue
        const part = Object.assign(document.createElement('span'), { innerHTML: icon(glyph), title: `${name} ${label}` })
        part.setAttribute('aria-label', part.title)
        status.append(part)
      }
      actions.append(status)
      // Keeps the icons where the per-person volume button sits once you join.
      if (!local) actions.append(Object.assign(document.createElement('span'), { className: 'member-voice-mute-space' }), Object.assign(document.createElement('span'), { className: 'member-whisper-space' }))
      member.append(actions)
      list.append(member)
    }
    this.channelList.append(list)
  }

  private channelRow(snapshot: GuildSnapshot, channel: Channel, owner: boolean): HTMLElement {
    const row = Object.assign(document.createElement('div'), { className: 'channel-row' })
    const connected = this.bridge.currentVoiceChannel() === channel.id
    const selected = channel.kind === 'text' ? this.isTextView() && channel.id === this.textChannelId : connected && this.view === 'voice'
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'channel' })
    button.classList.toggle('is-active', selected)
    button.classList.toggle('is-connected', connected)
    button.setAttribute('aria-current', String(selected))
    button.innerHTML = icon(channel.kind === 'text' ? 'hash' : 'volume')
    button.append(Object.assign(document.createElement('span'), { className: 'channel-name', textContent: channel.name }))
    const mentions = this.store.mentionCount(channel.id)
    if (mentions) button.append(Object.assign(document.createElement('span'), { className: 'chat-badge mention-badge', textContent: mentions > 99 ? '+99' : String(mentions) }))
    button.title = channel.kind === 'voice' && !connected ? `Join ${channel.name}` : mentions ? `${channel.name}, ${mentions} mention${mentions === 1 ? '' : 's'}` : channel.name
    button.addEventListener('click', () => void this.selectChannel(channel))
    row.append(button)
    if (owner) {
      const edit = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-button channel-edit', innerHTML: icon('edit') })
      labelButton(edit, `Edit ${channel.name}`)
      edit.addEventListener('click', () => this.openChannelDialog(snapshot, channel))
      row.append(edit)
    }
    return row
  }

  // ---- Dialogs ----

  private bind(): void {
    el('auth-form', HTMLFormElement).addEventListener('submit', (event) => { event.preventDefault(); void this.submitAuth() })
    for (const tab of document.querySelectorAll<HTMLButtonElement>('[data-auth-mode]')) {
      tab.addEventListener('click', () => this.setAuthMode(tab.dataset.authMode === 'register' ? 'register' : 'login'))
    }
    el('auth-retry', HTMLButtonElement).addEventListener('click', () => void this.start())

    // Versions before the account settings kept this choice in local storage.
    localStorage.removeItem('zodiak.membersHidden')
    el('member-list-toggle', HTMLButtonElement).addEventListener('click', () => {
      const hidden = !this.store.membersHidden
      this.store.setMembersHidden(hidden)
      api<UserSettings>('PATCH', '/v1/users/@me/settings', { members_hidden: hidden })
        .catch((error) => this.bridge.settingsFailed(`Could not save your settings: ${errorText(error)}`))
    })

    el('create-room-action', HTMLButtonElement).addEventListener('click', () => {
      clearNote(el('guild-dialog-note', HTMLParagraphElement))
      el('guild-dialog', HTMLDialogElement).showModal()
      el('guild-create-name', HTMLInputElement).focus()
    })
    el('guild-create-form', HTMLFormElement).addEventListener('submit', (event) => { event.preventDefault(); void this.createGuild() })
    el('guild-join-form', HTMLFormElement).addEventListener('submit', (event) => { event.preventDefault(); void this.joinGuild() })

    el('guild-invite', HTMLButtonElement).addEventListener('click', () => void this.openInvite())
    el('invite-copy', HTMLButtonElement).addEventListener('click', () => void this.copyInvite())
    el('invite-form', HTMLFormElement).addEventListener('submit', (event) => { event.preventDefault(); void this.createInvite() })
    el('invite-delete', HTMLButtonElement).addEventListener('click', () => {
      const invite = this.shownInvite
      if (!invite) return
      this.confirm('Delete invite', 'Are you sure you want to delete this invite?', 'Yes', async () => {
        await api('DELETE', `/v1/invites/${invite.code}`).catch((error) => {
          // Already expired or deleted elsewhere: it is gone either way.
          if ((error as { status?: number }).status !== 404) throw error
        })
        if (this.shownInvite?.code === invite.code) this.showInvite(null)
      }, 'No')
    })
    el('invite-dialog', HTMLDialogElement).addEventListener('close', () => this.clearInviteTimer())

    el('guild-settings', HTMLButtonElement).addEventListener('click', () => this.openGuildSettings())
    el('guild-settings-form', HTMLFormElement).addEventListener('submit', (event) => { event.preventDefault(); void this.renameGuild() })
    el('guild-delete', HTMLButtonElement).addEventListener('click', () => {
      const snapshot = this.store.guild(this.guildId)
      if (!snapshot) return
      el('guild-settings-dialog', HTMLDialogElement).close()
      this.confirm('Delete server', `Are you sure you want to delete “${snapshot.guild.name}”?`, 'Yes', async () => {
        await api('DELETE', `/v1/guilds/${snapshot.guild.id}`)
      }, 'No')
    })
    el('guild-leave', HTMLButtonElement).addEventListener('click', () => {
      const snapshot = this.store.guild(this.guildId)
      if (!snapshot) return
      el('guild-settings-dialog', HTMLDialogElement).close()
      this.confirm('Leave server', `Leave “${snapshot.guild.name}”? You need a new invite to join again.`, 'Leave', async () => {
        await api('DELETE', `/v1/guilds/${snapshot.guild.id}/members/@me`)
      })
    })

    el('channel-form', HTMLFormElement).addEventListener('submit', (event) => { event.preventDefault(); void this.saveChannel() })
    el('channel-delete', HTMLButtonElement).addEventListener('click', () => {
      const channel = this.channelDialogTarget?.channel
      if (!channel) return
      el('channel-dialog', HTMLDialogElement).close()
      this.confirm('Delete channel', `Are you sure you want to delete “${channel.name}”?`, 'Yes', async () => {
        await api('DELETE', `/v1/channels/${channel.id}`)
      }, 'No')
    })

    el('confirm-action', HTMLButtonElement).addEventListener('click', () => void this.runConfirm())
    el('confirm-dialog', HTMLDialogElement).addEventListener('close', () => { this.confirmAction = null })

    el('logout', HTMLButtonElement).addEventListener('click', () => void this.logout(false))
    el('logout-all', HTMLButtonElement).addEventListener('click', () => {
      el('settings-dialog', HTMLDialogElement).close()
      this.confirm('Log out on all devices', 'End every session of your account, on every computer?', 'Log out', () => this.logout(true))
    })
  }

  private async createGuild(): Promise<void> {
    const input = el('guild-create-name', HTMLInputElement)
    const note = el('guild-dialog-note', HTMLParagraphElement)
    const name = input.value.trim()
    if (!name) return showNote(note, 'Enter a server name.')
    try {
      const snapshot = await api<GuildSnapshot>('POST', '/v1/guilds', { name })
      this.store.apply({ t: 'GUILD_CREATE', d: snapshot })
      input.value = ''
      el('guild-dialog', HTMLDialogElement).close()
      this.selectGuild(snapshot.guild.id)
    } catch (error) { showNote(note, errorText(error)) }
  }

  private async joinGuild(): Promise<void> {
    const input = el('guild-join-code', HTMLInputElement)
    const note = el('guild-dialog-note', HTMLParagraphElement)
    const code = parseInviteCode(input.value)
    if (!code) return showNote(note, 'An invite code has 10 letters and numbers.')
    try {
      const snapshot = await api<GuildSnapshot>('POST', `/v1/invites/${code}`)
      this.store.apply({ t: 'GUILD_CREATE', d: snapshot })
      input.value = ''
      el('guild-dialog', HTMLDialogElement).close()
      this.selectGuild(snapshot.guild.id)
    } catch (error) {
      showNote(note, (error as { status?: number }).status === 404 ? 'This invite is not valid or has expired.' : errorText(error))
    }
  }

  /** Shows the server's newest working invite, or the form to create one when there is none. */
  private async openInvite(): Promise<void> {
    const guildId = this.guildId
    if (!guildId) return
    const note = el('invite-note', HTMLParagraphElement)
    this.clearInviteTimer()
    this.shownInvite = null
    el('invite-code-row', HTMLDivElement).hidden = true
    el('invite-form', HTMLFormElement).hidden = true
    el('invite-details', HTMLParagraphElement).textContent = 'Loading invite…'
    clearNote(note)
    el('invite-dialog', HTMLDialogElement).showModal()
    try {
      const current = await api<Invite | null>('GET', `/v1/guilds/${guildId}/invites/current`).catch((error) => {
        // Servers before the current-invite route answer 404; they get the create form.
        if ((error as { status?: number }).status === 404) return null
        throw error
      })
      if (this.guildId === guildId) this.showInvite(current)
    } catch (error) {
      if (this.guildId === guildId) this.showInvite(null)
      showNote(note, errorText(error))
    }
  }

  private async createInvite(): Promise<void> {
    const guildId = this.guildId
    if (!guildId) return
    const note = el('invite-note', HTMLParagraphElement)
    const button = el('invite-create', HTMLButtonElement)
    const expires = el('invite-expires', HTMLSelectElement).value
    const uses = el('invite-max-uses', HTMLSelectElement).value
    const request: CreateInviteRequest = {}
    if (expires !== 'never') request.expires_in_seconds = Number(expires)
    if (uses !== 'none') request.max_uses = Number(uses)
    clearNote(note)
    button.disabled = true
    try {
      const invite = await api<Invite>('POST', `/v1/guilds/${guildId}/invites`, request)
      if (this.guildId === guildId) this.showInvite(invite)
    } catch (error) {
      showNote(note, errorText(error))
    } finally {
      button.disabled = false
    }
  }

  /** Shows the invite until it expires, or the create form when `invite` is null. */
  private showInvite(invite: Invite | null): void {
    this.clearInviteTimer()
    this.shownInvite = invite
    const code = el('invite-code', HTMLInputElement)
    code.value = invite?.code ?? ''
    el('invite-code-row', HTMLDivElement).hidden = !invite
    el('invite-form', HTMLFormElement).hidden = !!invite
    // The API lets the owner and the invite's creator delete it.
    el('invite-delete', HTMLButtonElement).hidden = !invite || !(this.store.isOwner(invite.guild_id) || invite.creator_id === this.store.user?.id)
    el('invite-details', HTMLParagraphElement).textContent = invite ? inviteDetails(invite) : 'There is no working invite. Create one to share this server.'
    if (!invite) return
    code.select()
    const left = invite.expires_at ? Date.parse(invite.expires_at) - Date.now() : Infinity
    // setTimeout cannot wait longer than 2^31 - 1 ms (about 24 days).
    if (left < 2 ** 31 - 1) this.inviteTimer = window.setTimeout(() => this.showInvite(null), Math.max(0, left))
  }

  private clearInviteTimer(): void {
    if (this.inviteTimer !== null) window.clearTimeout(this.inviteTimer)
    this.inviteTimer = null
  }

  private async copyInvite(): Promise<void> {
    const code = el('invite-code', HTMLInputElement)
    const note = el('invite-note', HTMLParagraphElement)
    if (!code.value) return
    try {
      await navigator.clipboard.writeText(code.value)
    } catch {
      code.select()
      if (!document.execCommand('copy')) return showNote(note, 'Could not copy. Select the code and copy it.')
    }
    showNote(note, 'Copied.', 'info')
  }

  private openGuildSettings(): void {
    const snapshot = this.store.guild(this.guildId)
    if (!snapshot) return
    const owner = this.store.isOwner(snapshot.guild.id)
    el('guild-owner-settings', HTMLLabelElement).hidden = !owner
    el('guild-save', HTMLButtonElement).hidden = !owner
    el('guild-delete', HTMLButtonElement).hidden = !owner
    el('guild-leave', HTMLButtonElement).hidden = owner
    el('guild-rename', HTMLInputElement).value = snapshot.guild.name
    clearNote(el('guild-settings-note', HTMLParagraphElement))
    el('guild-settings-dialog', HTMLDialogElement).showModal()
  }

  private async renameGuild(): Promise<void> {
    if (!this.guildId) return
    const name = el('guild-rename', HTMLInputElement).value.trim()
    const note = el('guild-settings-note', HTMLParagraphElement)
    if (!name) return showNote(note, 'Enter a server name.')
    try {
      await api('PATCH', `/v1/guilds/${this.guildId}`, { name })
      el('guild-settings-dialog', HTMLDialogElement).close()
    } catch (error) { showNote(note, errorText(error)) }
  }

  private openChannelDialog(snapshot: GuildSnapshot, channel?: Channel, kind: ChannelKind = 'text'): void {
    // The kind comes from the + button that was clicked; it cannot be changed here.
    this.channelDialogTarget = { guildId: snapshot.guild.id, kind: channel?.kind ?? kind, channel }
    el('channel-dialog-title', HTMLHeadingElement).textContent = channel ? 'Edit channel' : kind === 'voice' ? 'Create voice channel' : 'Create text channel'
    el('channel-name', HTMLInputElement).value = channel?.name ?? ''
    el('channel-delete', HTMLButtonElement).hidden = !channel
    el('channel-save', HTMLButtonElement).textContent = channel ? 'Save' : 'Create'
    clearNote(el('channel-note', HTMLParagraphElement))
    el('channel-dialog', HTMLDialogElement).showModal()
    el('channel-name', HTMLInputElement).focus()
  }

  private async saveChannel(): Promise<void> {
    const target = this.channelDialogTarget
    if (!target) return
    const note = el('channel-note', HTMLParagraphElement)
    const name = el('channel-name', HTMLInputElement).value.trim()
    if (!name) return showNote(note, 'Enter a channel name.')
    try {
      if (target.channel) {
        await api('PATCH', `/v1/channels/${target.channel.id}`, { name })
      } else {
        const channel = await api<Channel>('POST', `/v1/guilds/${target.guildId}/channels`, { name, kind: target.kind })
        this.store.apply({ t: 'CHANNEL_CREATE', d: channel })
        if (channel.kind === 'text') await this.selectChannel(channel)
      }
      el('channel-dialog', HTMLDialogElement).close()
    } catch (error) { showNote(note, errorText(error)) }
  }

  private confirm(title: string, message: string, action: string, run: () => Promise<void>, cancel = 'Cancel'): void {
    el('confirm-title', HTMLHeadingElement).textContent = title
    el('confirm-message', HTMLParagraphElement).textContent = message
    el('confirm-action', HTMLButtonElement).textContent = action
    el('confirm-cancel', HTMLButtonElement).textContent = cancel
    clearNote(el('confirm-note', HTMLParagraphElement))
    this.confirmAction = run
    el('confirm-dialog', HTMLDialogElement).showModal()
  }

  private async runConfirm(): Promise<void> {
    const run = this.confirmAction
    if (!run) return
    const button = el('confirm-action', HTMLButtonElement)
    button.disabled = true
    try {
      await run()
      el('confirm-dialog', HTMLDialogElement).close()
    } catch (error) {
      showNote(el('confirm-note', HTMLParagraphElement), errorText(error))
    } finally { button.disabled = false }
  }
}

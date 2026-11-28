import type { Id, User, UserProfile } from '../../../shared/protocol'
import { avatarHue, makeAvatar } from '../avatar'
import { icon, labelButton } from '../icons'
import { api, ApiError, errorText } from './api'
import type { ZodiakStore } from './store'

const since = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

/**
 * Makes a name or avatar open the profile card of `userId` when clicked.
 * With `guildId`, the card also says since when the person is a member of that server.
 */
export function linkProfile(element: HTMLElement, userId: Id, guildId?: Id | null): void {
  element.dataset.profileUser = userId
  if (guildId) element.dataset.profileGuild = guildId
  else delete element.dataset.profileGuild
  element.classList.add('profile-link')
  // Avatars sit next to a linked name, so only the name is a keyboard stop.
  if (!element.classList.contains('avatar') && !(element instanceof HTMLButtonElement)) {
    element.tabIndex = 0
    element.setAttribute('role', 'button')
  }
}

function text(tag: string, className: string, content = ''): HTMLElement {
  return Object.assign(document.createElement(tag), { className, textContent: content })
}

/** The profile card: one dialog for the whole app, opened by clicks on elements from `linkProfile`. */
export class ProfileCard {
  private readonly dialog = Object.assign(document.createElement('dialog'), { className: 'dialog profile-dialog' })
  private request = 0
  private pressedBackdrop = false

  constructor(private readonly store: ZodiakStore, private readonly openConversation: (userId: Id) => void) {
    this.dialog.setAttribute('aria-label', 'Profile')
    document.body.append(this.dialog)
    // A click on the backdrop targets the dialog itself; its content fills the box.
    this.dialog.addEventListener('pointerdown', (event) => { this.pressedBackdrop = event.target === this.dialog })
    this.dialog.addEventListener('click', (event) => { if (event.target === this.dialog && this.pressedBackdrop) this.dialog.close() })
    this.dialog.addEventListener('close', () => { this.request++ })
    // Capture, so a linked name inside a clickable row or tile opens the card instead.
    document.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-profile-user]') : null
      if (!target || event.button !== 0) return
      event.preventDefault()
      event.stopPropagation()
      this.open(target.dataset.profileUser!, target.dataset.profileGuild)
    }, true)
    document.addEventListener('keydown', (event) => {
      const target = event.target
      if ((event.key !== 'Enter' && event.key !== ' ') || !(target instanceof HTMLElement) || !target.dataset.profileUser) return
      event.preventDefault()
      event.stopPropagation()
      this.open(target.dataset.profileUser, target.dataset.profileGuild)
    }, true)
  }

  /** A user this app already knows: the account itself or someone in one of its servers. */
  private knownUser(userId: Id): User | undefined {
    if (this.store.user?.id === userId) return this.store.user
    for (const snapshot of this.store.guilds) {
      const member = snapshot.members.find((m) => m.user.id === userId)
      if (member) return member.user
    }
    return undefined
  }

  open(userId: Id, guildId?: Id): void {
    const request = ++this.request
    this.render(userId, guildId, this.knownUser(userId), null, null)
    if (!this.dialog.open) this.dialog.showModal()
    api<UserProfile>('GET', `/v1/users/${userId}/profile`).then(
      (profile) => { if (request === this.request) this.render(userId, guildId, profile.user, profile, null) },
      (error: unknown) => {
        if (request !== this.request) return
        const message = error instanceof ApiError && error.status === 404 ? 'This profile is not available.' : errorText(error)
        this.render(userId, guildId, this.knownUser(userId), null, message)
      },
    )
  }

  private render(userId: Id, guildId: Id | undefined, user: User | undefined, profile: UserProfile | null, error: string | null): void {
    const name = user?.display_name ?? ''
    const card = text('div', 'profile-card')
    card.style.setProperty('--avatar-hue', String(avatarHue(name)))
    const close = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-button profile-card-close', innerHTML: icon('close') })
    labelButton(close, 'Close')
    close.addEventListener('click', () => this.dialog.close())
    const body = text('div', 'profile-card-body')
    body.append(text('h2', 'profile-card-name', name || 'Loading…'))
    if (user) body.append(text('p', 'profile-card-username', user.username))

    const facts = text('div', 'profile-card-facts')
    facts.append(text('p', '', `Member of zodiak since ${profile ? since.format(new Date(profile.created_at)) : '…'}`))
    const snapshot = this.store.guild(guildId ?? null)
    const member = snapshot?.members.find((m) => m.user.id === userId)
    if (snapshot && member) facts.append(text('p', '', `Member of ${snapshot.guild.name} since ${since.format(new Date(member.joined_at))}`))
    facts.append(text('p', 'profile-card-uid', `UID: ${profile ? profile.uid : '…'}`))
    body.append(facts)

    if (error) {
      const note = text('p', 'note', error)
      note.dataset.tone = 'error'
      note.setAttribute('role', 'alert')
      body.append(note)
    }
    if (userId !== this.store.user?.id) {
      const message = Object.assign(document.createElement('button'), { type: 'button', className: 'primary profile-card-message', innerHTML: icon('chat') })
      message.append(document.createTextNode('Send message'))
      message.addEventListener('click', () => { this.dialog.close(); this.openConversation(userId) })
      body.append(message)
    }
    card.append(text('div', 'profile-card-banner'), close, makeAvatar(name || '?', 'profile-card-avatar'), body)
    this.dialog.setAttribute('aria-label', name ? `Profile of ${name}` : 'Profile')
    this.dialog.replaceChildren(card)
  }
}

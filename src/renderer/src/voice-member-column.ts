import { labelButton } from './icons'

const HIDDEN_KEY = 'zodiak.voiceMembersHidden'

/**
 * The server members column lives in the text view; in voice it moves next to the
 * stage. Voice keeps its own show/hide choice, saved on this device.
 * Returns a sync function to call whenever the view changes.
 */
export function createVoiceMemberColumn(): (inVoice: boolean) => void {
  const list = document.getElementById('member-list')!
  const textBody = list.parentElement!
  const workspace = document.getElementById('room-workspace')!
  const toggle = document.getElementById('voice-member-list-toggle') as HTMLButtonElement
  let hidden = localStorage.getItem(HIDDEN_KEY) === 'true'
  const renderToggle = (): void => {
    document.body.classList.toggle('voice-members-hidden', hidden)
    toggle.setAttribute('aria-pressed', String(!hidden))
    labelButton(toggle, hidden ? 'Show members' : 'Hide members')
  }
  toggle.addEventListener('click', () => {
    hidden = !hidden
    try { localStorage.setItem(HIDDEN_KEY, String(hidden)) } catch { /* Kept for this session. */ }
    renderToggle()
  })
  renderToggle()
  return (inVoice) => {
    const parent = inVoice ? workspace : textBody
    if (list.parentElement !== parent) parent.append(list)
    document.body.classList.toggle('voice-members', inVoice)
  }
}

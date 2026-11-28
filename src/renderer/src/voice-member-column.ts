import { labelButton } from './icons'

const HIDDEN_KEY = 'zodiak.voiceMembersHidden'

/**
 * The server members column sits right of the text channel and of the voice stage alike.
 * Voice keeps its own show/hide choice, saved on this device.
 * Returns a sync function to call whenever the view changes.
 */
export function createVoiceMemberColumn(): (inVoice: boolean) => void {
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
  // Not `voice-members`: that class styles the people listed under a voice channel.
  return (inVoice) => document.body.classList.toggle('voice-member-column', inVoice)
}

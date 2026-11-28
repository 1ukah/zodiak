import changelogSource from '../../../CHANGELOG.md?raw'
import type { SharescreenApi } from '../../shared/types'
import { parseChangelog, releasesSince, type ChangelogRelease, type InlineSpan } from './changelog'

function inline(parent: HTMLElement, spans: InlineSpan[]): void {
  for (const span of spans) {
    if (span.kind === 'text') { parent.append(span.text); continue }
    const element = document.createElement(span.kind === 'bold' ? 'strong' : 'code')
    element.textContent = span.text
    parent.append(element)
  }
}

function renderRelease(release: ChangelogRelease): HTMLElement {
  const section = document.createElement('section')
  section.className = 'whats-new-release'
  const title = document.createElement('h3')
  title.textContent = `v${release.version}`
  if (release.date) {
    const date = document.createElement('time')
    date.dateTime = release.date
    date.textContent = release.date
    title.append(date)
  }
  section.append(title)
  let list: HTMLUListElement | undefined
  for (const block of release.blocks) {
    if (block.kind === 'item') {
      if (!list) { list = document.createElement('ul'); section.append(list) }
      const item = document.createElement('li')
      inline(item, block.spans)
      list.append(item)
      continue
    }
    list = undefined
    const element = document.createElement(block.kind === 'heading' ? 'h4' : 'p')
    inline(element, block.spans)
    section.append(element)
  }
  return section
}

/** Shows the changelog for versions released since the one the user last started. */
export async function showWhatsNew(api: SharescreenApi): Promise<void> {
  const versions = await api.takeWhatsNew()
  if (!versions) return
  const releases = releasesSince(parseChangelog(changelogSource), versions.previous, versions.current)
  if (!releases.length) return
  const dialog = document.querySelector<HTMLDialogElement>('#whats-new-dialog')!
  document.querySelector<HTMLElement>('#whats-new-version')!.textContent = `zodiak v${versions.current}`
  document.querySelector<HTMLElement>('#whats-new-body')!.replaceChildren(...releases.map(renderRelease))
  if (!dialog.open) dialog.showModal()
}

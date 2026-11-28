/** Parses the subset of CHANGELOG.md that zodiak writes: `## [version] - date`, `### group`, `- item` and paragraphs. */

export type InlineSpan = { kind: 'text' | 'bold' | 'code'; text: string }
export type ChangelogBlock = { kind: 'heading' | 'item' | 'paragraph'; spans: InlineSpan[] }
export interface ChangelogRelease { version: string; date: string; blocks: ChangelogBlock[] }

const RELEASE_HEADING = /^##\s+\[([^\]]+)\](?:\s+-\s+(\S+))?\s*$/

export function parseInline(text: string): InlineSpan[] {
  const spans: InlineSpan[] = []
  let last = 0
  for (const match of text.matchAll(/\*\*([^*]+)\*\*|`([^`]+)`/g)) {
    if (match.index > last) spans.push({ kind: 'text', text: text.slice(last, match.index) })
    spans.push(match[1] !== undefined ? { kind: 'bold', text: match[1] } : { kind: 'code', text: match[2] })
    last = match.index + match[0].length
  }
  if (last < text.length) spans.push({ kind: 'text', text: text.slice(last) })
  return spans
}

export function parseChangelog(source: string): ChangelogRelease[] {
  const releases: ChangelogRelease[] = []
  let release: ChangelogRelease | undefined
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    const heading = RELEASE_HEADING.exec(line)
    if (heading) {
      release = { version: heading[1].replace(/^v/, ''), date: heading[2] ?? '', blocks: [] }
      releases.push(release)
    } else if (/^#\s/.test(line) || /^##\s/.test(line)) {
      release = undefined
    } else if (!release || !line) {
      continue
    } else if (line.startsWith('### ')) {
      release.blocks.push({ kind: 'heading', spans: parseInline(line.slice(4).trim()) })
    } else if (/^[-*]\s/.test(line)) {
      release.blocks.push({ kind: 'item', spans: parseInline(line.slice(2).trim()) })
    } else {
      release.blocks.push({ kind: 'paragraph', spans: parseInline(line) })
    }
  }
  return releases
}

type ParsedVersion = { core: [number, number, number]; prerelease: string }

function parseVersion(version: string): ParsedVersion | undefined {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(version.trim())
  if (!match) return undefined
  return { core: [Number(match[1]), Number(match[2]), Number(match[3])], prerelease: match[4] ?? '' }
}

/** Semantic-version order; returns undefined when either side is not a version. */
export function compareVersions(a: string, b: string): number | undefined {
  const left = parseVersion(a)
  const right = parseVersion(b)
  if (!left || !right) return undefined
  for (let index = 0; index < 3; index += 1) {
    if (left.core[index] !== right.core[index]) return Math.sign(left.core[index] - right.core[index])
  }
  if (left.prerelease === right.prerelease) return 0
  // A release ranks above its prereleases.
  if (!left.prerelease) return 1
  if (!right.prerelease) return -1
  const leftParts = left.prerelease.split('.')
  const rightParts = right.prerelease.split('.')
  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const l = leftParts[index]
    const r = rightParts[index]
    if (l === undefined) return -1
    if (r === undefined) return 1
    if (l === r) continue
    const ln = /^\d+$/.test(l) ? Number(l) : undefined
    const rn = /^\d+$/.test(r) ? Number(r) : undefined
    if (ln !== undefined && rn !== undefined) return Math.sign(ln - rn)
    if (ln !== undefined) return -1
    if (rn !== undefined) return 1
    return l < r ? -1 : 1
  }
  return 0
}

/**
 * Releases after `previous` up to and including `current`, newest first.
 * A null `previous` (an older build that kept no record) shows only `current`.
 * Prereleases are skipped unless they are `current`; `Unreleased` is never shown.
 */
export function releasesSince(releases: ChangelogRelease[], previous: string | null, current: string): ChangelogRelease[] {
  return releases
    .filter((release) => {
      const toCurrent = compareVersions(release.version, current)
      if (toCurrent === undefined || toCurrent > 0) return false
      if (toCurrent < 0 && parseVersion(release.version)!.prerelease) return false
      if (previous === null) return toCurrent === 0
      const toPrevious = compareVersions(release.version, previous)
      return toPrevious !== undefined && toPrevious > 0
    })
    .sort((a, b) => compareVersions(b.version, a.version)!)
}

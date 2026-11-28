import changelogSource from '../../../CHANGELOG.md?raw'
import versionSource from '../../../VERSION?raw'
import { describe, expect, it } from 'vitest'
import { compareVersions, parseChangelog, parseInline, releasesSince } from './changelog'

const SAMPLE = `# Changelog

Intro text.

## [Unreleased]

### Added
- Not shipped yet.

## [2.1.0] - 2026-11-12

### Added
- **Bold** and \`code\` here.

## [2.0.0] - 2026-11-12

### Fixed
- Two.

## [1.2.0] - 2026-10-02
- Stable.

## [1.2.0-beta] - 2026-10-02
- Beta.
`

describe('compareVersions', () => {
  it('orders versions', () => {
    expect(compareVersions('2.10.0', '2.9.0')).toBe(1)
    expect(compareVersions('v1.0.0', '1.0.0')).toBe(0)
    expect(compareVersions('1.2.0-beta', '1.2.0')).toBe(-1)
    expect(compareVersions('1.2.0-beta.2', '1.2.0-beta.10')).toBe(-1)
    expect(compareVersions('1.2.0-beta', '1.2.0-beta.1')).toBe(-1)
    expect(compareVersions('Unreleased', '1.0.0')).toBeUndefined()
  })
})

describe('parseInline', () => {
  it('splits bold and code', () => {
    expect(parseInline('a **b** `c` d')).toEqual([
      { kind: 'text', text: 'a ' }, { kind: 'bold', text: 'b' }, { kind: 'text', text: ' ' },
      { kind: 'code', text: 'c' }, { kind: 'text', text: ' d' },
    ])
  })
})

describe('parseChangelog', () => {
  const releases = parseChangelog(SAMPLE)

  it('reads every release section', () => {
    expect(releases.map((release) => release.version)).toEqual(['Unreleased', '2.1.0', '2.0.0', '1.2.0', '1.2.0-beta'])
    expect(releases[1].date).toBe('2026-11-12')
    expect(releases[1].blocks[0]).toEqual({ kind: 'heading', spans: [{ kind: 'text', text: 'Added' }] })
    expect(releases[1].blocks[1].kind).toBe('item')
  })

  it('selects releases after the last seen version', () => {
    expect(releasesSince(releases, '1.2.0', '2.1.0').map((release) => release.version)).toEqual(['2.1.0', '2.0.0'])
    expect(releasesSince(releases, '1.0.0', '1.2.0').map((release) => release.version)).toEqual(['1.2.0'])
    expect(releasesSince(releases, '1.0.0', '1.2.0-beta').map((release) => release.version)).toEqual(['1.2.0-beta'])
    expect(releasesSince(releases, null, '2.0.0').map((release) => release.version)).toEqual(['2.0.0'])
    expect(releasesSince(releases, '2.1.0', '2.0.0')).toEqual([])
  })

  it('covers the current VERSION in CHANGELOG.md', () => {
    expect(parseChangelog(changelogSource).some((release) => release.version === versionSource.trim())).toBe(true)
  })
})

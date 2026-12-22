import { describe, expect, it } from '@jest/globals'
import {
  cliFor,
  parseRemoteUrl,
  reviewRequestCommands,
} from '../scripts/forge.js'
import {
  formatReleaseNotes,
  formatReleasePrBody,
  generateChangelogContent,
  parseConventionalCommit,
  parseGitLog,
  prependChangelog,
} from '../scripts/release-changelog.js'
import { getDateYYYYMMDDHHMMSS } from '../scripts/release.helpers.js'

describe('forge helpers', () => {
  it('parses GitHub and GitLab remotes in ssh and https forms', () => {
    expect(parseRemoteUrl('git@github.com:remoteoss/json-schema-form.git')).toEqual({
      forge: 'github',
      host: 'github.com',
      path: 'remoteoss/json-schema-form',
    })
    expect(parseRemoteUrl('https://github.com/remoteoss/json-schema-form.git')).toEqual({
      forge: 'github',
      host: 'github.com',
      path: 'remoteoss/json-schema-form',
    })
    expect(parseRemoteUrl('git@gitlab.com:example-org/sub/json-schema-form.git')).toEqual({
      forge: 'gitlab',
      host: 'gitlab.com',
      path: 'example-org/sub/json-schema-form',
    })
    expect(parseRemoteUrl('https://user:secret@gitlab.example.com/org/repo.git')).toEqual({
      forge: 'gitlab',
      host: 'gitlab.example.com',
      path: 'org/repo',
    })
  })

  it('rejects unknown hosts and invalid URLs', () => {
    expect(() => parseRemoteUrl('https://bitbucket.org/org/repo.git')).toThrow(/neither GitHub nor GitLab/)
    expect(() => parseRemoteUrl('not a url')).toThrow(/not a URL/)
  })

  it('builds glab commands for GitLab and gh commands for GitHub', () => {
    expect(cliFor('gitlab')).toBe('glab')
    expect(cliFor('github')).toBe('gh')

    const glCommands = reviewRequestCommands(
      { forge: 'gitlab', host: 'gitlab.com', path: 'example-org/json-schema-form' },
      { title: '1.2.22', body: 'notes', branch: 'release/1.2.22', base: 'main' },
    )
    expect(glCommands.create).toEqual([
      'mr',
      'create',
      '--repo',
      'https://gitlab.com/example-org/json-schema-form',
      '--title=1.2.22',
      '--description=notes',
      '--target-branch=main',
      '--source-branch=release/1.2.22',
      '--remove-source-branch',
      '--yes',
    ])
    expect(glCommands.open).toEqual([
      'mr',
      'view',
      '--repo',
      'https://gitlab.com/example-org/json-schema-form',
      'release/1.2.22',
      '--web',
    ])
  })
})

describe('release changelog helpers', () => {
  it('parses git log records with multiline bodies', () => {
    const raw = [
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\x1Ffix(fields): handle null (#281)\x1Fbody line 1\nbody line 2\x1E',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\x1Ffeat: add option\x1F\x1E',
    ].join('\n')

    expect(parseGitLog(raw)).toEqual([
      {
        hash: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        subject: 'fix(fields): handle null (#281)',
        body: 'body line 1\nbody line 2',
      },
      {
        hash: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        subject: 'feat: add option',
        body: '',
      },
    ])
  })

  it('parses conventional commits and ignores non-conventional ones', () => {
    expect(parseConventionalCommit({
      hash: '1234567890abcdef',
      subject: 'fix(validation): reject invalid numbers (#290)',
      body: '',
    })).toEqual({
      type: 'fix',
      scope: 'validation',
      description: 'reject invalid numbers',
      prNumber: '290',
      hash: '1234567890abcdef',
    })

    expect(parseConventionalCommit({
      hash: 'abcdef1234567890',
      subject: 'Merge branch something into main',
      body: '',
    })).toBeNull()
  })

  it('generates changelog sections in CHANGELOG.md heading style', () => {
    const content = generateChangelogContent([
      { hash: '11111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', subject: 'feat(parser): support new keyword', body: '' },
      { hash: '22222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', subject: 'fix: handle empty array (#285)', body: '' },
      { hash: '33333333cccccccccccccccccccccccccccccccc', subject: 'docs: clarify release steps', body: '' },
      { hash: '44444444dddddddddddddddddddddddddddddddd', subject: 'ci: add release workflow', body: '' },
    ])

    expect(content).toBe([
      '##### New Features',
      '',
      '* **parser:** support new keyword ([11111111](https://github.com/remoteoss/json-schema-form/commit/11111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa))',
      '',
      '##### Bug Fixes',
      '',
      '* handle empty array ([#285](https://github.com/remoteoss/json-schema-form/pull/285)) ([22222222](https://github.com/remoteoss/json-schema-form/commit/22222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb))',
      '',
      '##### Documentation',
      '',
      '* clarify release steps ([33333333](https://github.com/remoteoss/json-schema-form/commit/33333333cccccccccccccccccccccccccccccccc))',
      '',
      '##### Chores',
      '',
      '* add release workflow ([44444444](https://github.com/remoteoss/json-schema-form/commit/44444444dddddddddddddddddddddddddddddddd))',
    ].join('\n'))
  })

  it('formats release notes and prepends before the latest release heading', () => {
    const notes = formatReleaseNotes('1.2.22', '##### Bug Fixes\n\n* fix bug', '2026-12-22')
    expect(notes).toBe('#### 1.2.22 (2026-12-22)\n\n##### Bug Fixes\n\n* fix bug')

    const existing = '#### 1.2.21 (2026-11-03)\n\n##### Chores\n\n* old entry\n'
    expect(prependChangelog(existing, notes)).toBe(
      '#### 1.2.22 (2026-12-22)\n\n##### Bug Fixes\n\n* fix bug\n\n#### 1.2.21 (2026-11-03)\n\n##### Chores\n\n* old entry\n',
    )

    expect(formatReleasePrBody('1.2.22', '##### Bug Fixes\n\n* fix bug', '2026-12-22')).toContain(
      '#### 1.2.22 (2026-12-22)',
    )
  })

  it('formats UTC timestamps for dev tags', () => {
    expect(getDateYYYYMMDDHHMMSS(new Date('2026-12-22T09:05:03.000Z'))).toBe('20261222090503')
  })
})

const REPOSITORY_URL = 'https://github.com/remoteoss/json-schema-form';

const CHANGELOG_SECTIONS = {
  feat: 'New Features',
  fix: 'Bug Fixes',
  docs: 'Documentation',
};

const CONVENTIONAL_SUBJECT = /^(\w+)(?:\(([^)]+)\))?(!)?\s*[-:]\s*(.+)$/;

const FIELD_SEPARATOR = '\x1f';
const RECORD_SEPARATOR = '\x1e';

/** The `git log --format` that `parseGitLog` reads: hash, subject and full body. */
export const GIT_LOG_FORMAT = '%H%x1f%s%x1f%b%x1e';

/** Reads the output of `git log --format=GIT_LOG_FORMAT`, keeping multi-line bodies. */
export function parseGitLog(output) {
  return output
    .split(RECORD_SEPARATOR)
    .map((record) => record.replace(/^\n+/, ''))
    .filter((record) => record.trim())
    .map((record) => {
      const [hash = '', subject = '', body = ''] = record.split(FIELD_SEPARATOR);
      return { hash: hash.trim(), subject: subject.trim(), body: body.trim() };
    });
}

export function parseConventionalCommit(commit) {
  const { subject, body } = commit;
  const match = subject.match(CONVENTIONAL_SUBJECT);

  if (!match) {
    return null;
  }

  const [, type, scope, , rawDescription] = match;
  const prMatch = `${rawDescription} ${body}`.match(/#(\d+)/);
  const prNumber = prMatch ? prMatch[1] : undefined;
  const description = rawDescription.replace(/\s*\(#\d+\)$/, '').trim();

  return {
    type,
    scope,
    description,
    prNumber,
    hash: commit.hash,
  };
}

export function generateChangelogContent(commits) {
  const parsedCommits = commits.map(parseConventionalCommit).filter(Boolean);

  if (parsedCommits.length === 0) {
    return null;
  }

  const sections = {
    'New Features': [],
    'Bug Fixes': [],
    'Documentation': [],
    'Chores': [],
  };

  for (const commit of parsedCommits) {
    const scopePrefix = commit.scope ? `**${commit.scope}:** ` : '';
    const prLink = commit.prNumber
      ? ` ([#${commit.prNumber}](${REPOSITORY_URL}/pull/${commit.prNumber}))`
      : '';
    const commitLink = commit.hash
      ? ` ([${commit.hash.slice(0, 8)}](${REPOSITORY_URL}/commit/${commit.hash}))`
      : '';
    const section = CHANGELOG_SECTIONS[commit.type] ?? 'Chores';
    sections[section].push(`* ${scopePrefix}${commit.description}${prLink}${commitLink}`);
  }

  return Object.entries(sections)
    .filter(([, items]) => items.length > 0)
    .map(([title, items]) => `##### ${title}\n\n${items.join('\n')}`)
    .join('\n\n');
}

export function formatUtcDate(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function formatReleaseNotes(version, sectionsContent, date = formatUtcDate()) {
  return `#### ${version} (${date})\n\n${sectionsContent}`;
}

export function formatReleasePrBody(version, sectionsContent, date = formatUtcDate()) {
  return `${formatReleaseNotes(version, sectionsContent, date)}\n\n---\n\nThis release was automatically generated from conventional commits.`;
}

export function prependChangelog(existingChangelog, entry) {
  const trimmed = existingChangelog.replace(/^\n+/, '');
  if (!trimmed) {
    return `${entry}\n`;
  }
  const lines = trimmed.split('\n');
  const firstReleaseIndex = lines.findIndex((line) => /^#### \d+\.\d+\.\d+/.test(line));
  if (firstReleaseIndex === -1) {
    return `${entry}\n\n${trimmed}`;
  }
  lines.splice(firstReleaseIndex, 0, `${entry}\n`);
  return lines.join('\n');
}

import { execFileSync } from 'node:child_process';

export const GITHUB_ORIGIN_MESSAGE =
  '🟠 origin is GitHub, which only mirrors the repository where development happens (see CONTRIBUTING.md). Releases are prepared there: point origin at it and run this again.';

const SCP_LIKE_URL = /^[\w.-]+@([^:/]+):(.+)$/;

/**
 * Tells which forge hosts a git remote URL (https, ssh:// or git@host:path),
 * and returns its host and project path. Credentials in the URL are dropped.
 */
export function parseRemoteUrl(url) {
  const trimmed = url.trim();
  let host;
  let rawPath;
  const scpLike = trimmed.match(SCP_LIKE_URL);
  if (scpLike) {
    [, host, rawPath] = scpLike;
  } else {
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error('The origin remote is not a URL git understands.');
    }
    host = parsed.hostname;
    rawPath = parsed.pathname;
  }
  const repoPath = rawPath.replace(/^\/+/, '').replace(/\.git$/, '');
  const lowerHost = host.toLowerCase();
  if (lowerHost === 'github.com' || lowerHost.endsWith('.github.com')) {
    return { forge: 'github', host: lowerHost, path: repoPath };
  }
  if (lowerHost.split('.').includes('gitlab')) {
    return { forge: 'gitlab', host: lowerHost, path: repoPath };
  }
  throw new Error(
    `The origin remote is on ${lowerHost}, which is neither GitHub nor GitLab.`,
  );
}

/** The forge of the `origin` remote of the current checkout. */
export function originRepo(cwd) {
  const url = execFileSync('git', ['remote', 'get-url', 'origin'], {
    cwd,
    encoding: 'utf8',
  });
  return parseRemoteUrl(url);
}

export function cliFor(forge) {
  return forge === 'github' ? 'gh' : 'glab';
}

export function glabRepoFlag(repo) {
  return ['--repo', `https://${repo.host}/${repo.path}`];
}

/**
 * The commands that open a pull request (GitHub) or a merge request (GitLab)
 * for a pushed branch, then open it in the browser.
 */
export function reviewRequestCommands(repo, request) {
  if (repo.forge === 'github') {
    return {
      create: [
        'pr',
        'create',
        '--title',
        request.title,
        '--body',
        request.body,
        '--base',
        request.base,
        '--head',
        request.branch,
      ],
      open: ['pr', 'view', request.branch, '--web'],
    };
  }
  return {
    create: [
      'mr',
      'create',
      ...glabRepoFlag(repo),
      `--title=${request.title}`,
      `--description=${request.body}`,
      `--target-branch=${request.base}`,
      `--source-branch=${request.branch}`,
      '--remove-source-branch',
      '--yes',
    ],
    open: ['mr', 'view', ...glabRepoFlag(repo), request.branch, '--web'],
  };
}

/** Opens the pull or merge request; returns false when the CLI failed. */
export function openReviewRequest(repo, request) {
  const cli = cliFor(repo.forge);
  const { create, open } = reviewRequestCommands(repo, request);
  try {
    execFileSync(cli, create, { stdio: 'inherit' });
  } catch {
    return false;
  }
  try {
    execFileSync(cli, open, { stdio: 'inherit' });
  } catch {
    console.warn('⚠️  Could not open it in the browser automatically');
  }
  return true;
}

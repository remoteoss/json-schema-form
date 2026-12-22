import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';

import {
  GITHUB_ORIGIN_MESSAGE,
  openReviewRequest,
  originRepo,
} from './forge.js';
import {
  formatReleaseNotes,
  formatReleasePrBody,
  generateChangelogContent,
  GIT_LOG_FORMAT,
  parseGitLog,
  prependChangelog,
} from './release-changelog.js';
import {
  askForConfirmation,
  checkGitStatus,
  getDateYYYYMMDDHHMMSS,
  git as runGit,
} from './release.helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const packageJsonPath = path.resolve(repoRoot, 'package.json');
const changelogPath = path.resolve(repoRoot, 'CHANGELOG.md');
const releaseWorkflowPath = path.resolve(repoRoot, '.github/workflows/release.yml');

const git = (args, options = {}) => runGit(args, { cwd: repoRoot, ...options });

const releaseTypes = ['dev', 'official'];
// 'major' is disabled to avoid accidental major releases
const bumpTypes = ['patch', 'minor'];
const STABLE_V1_TAG = /^[1-9]\d*\.\d+\.\d+$/;

function readPackageJson() {
  return JSON.parse(readFileSync(packageJsonPath, 'utf8'));
}

function listRemoteTags() {
  const output = git(['ls-remote', '--tags', '--refs', 'origin']);
  if (!output) {
    return [];
  }
  return output
    .split('\n')
    .map((line) => line.split('\t')[1]?.replace(/^refs\/tags\//, '').trim())
    .filter(Boolean);
}

function tagExists(tag) {
  try {
    git(['rev-parse', '--quiet', '--verify', `refs/tags/${tag}`]);
    return true;
  } catch {
    // Check remote too
  }
  return Boolean(git(['ls-remote', '--tags', 'origin', `refs/tags/${tag}`]));
}

function branchExists(branchName) {
  try {
    git(['rev-parse', '--quiet', '--verify', `refs/heads/${branchName}`]);
    return true;
  } catch {
    // Check remote too
  }
  const remote = git(['ls-remote', '--heads', 'origin', branchName]);
  return Boolean(remote);
}

function getLatestStableTag() {
  const tags = listRemoteTags()
    .filter((tag) => STABLE_V1_TAG.test(tag))
    .sort(semver.rcompare);
  return tags[0] ?? null;
}

async function releaseDev() {
  const branchName = git(['branch', '--show-current']);
  if (!branchName || branchName === 'main') {
    console.error('🟠 Dev releases must be cut from a feature branch, not from "main" or detached HEAD.');
    process.exit(1);
  }

  checkGitStatus(repoRoot);

  if (!existsSync(releaseWorkflowPath)) {
    console.error(
      '🟠 This branch does not contain .github/workflows/release.yml. Rebase it on main first so CI can publish the dev tag.',
    );
    process.exit(1);
  }

  const currentVersion = readPackageJson().version;
  if (!STABLE_V1_TAG.test(currentVersion)) {
    console.error(
      `🟠 package.json version "${currentVersion}" is not a stable v1 base version. Revert any -dev version in package.json before tagging a dev release.`,
    );
    process.exit(1);
  }

  const headShort = git(['rev-parse', '--short', 'HEAD']);
  const newVersion = `1.0.0-dev.${getDateYYYYMMDDHHMMSS()}`;
  if (tagExists(newVersion)) {
    console.error(`🟠 Tag ${newVersion} already exists. Wait a second and try again.`);
    process.exit(1);
  }

  console.log(`:: Branch: ${branchName} (${headShort})`);
  console.log(`:::::: New dev tag: ${newVersion}`);

  const answer = await askForConfirmation(
    `Create and push tag ${newVersion} to trigger a v1-dev CI release?`,
  );
  if (answer === 'no') {
    process.exit(1);
  }

  git(['tag', newVersion]);
  try {
    git(['push', 'origin', `refs/tags/${newVersion}`], { stdio: 'inherit' });
  } catch (error) {
    try {
      git(['tag', '-d', newVersion]);
    } catch {
      // Best-effort cleanup of local tag on push failure
    }
    throw error;
  }

  console.log(`🎉 Tag ${newVersion} pushed!`);
  console.log('The tag mirrors to GitHub, where the Release workflow builds, tests and publishes it to npm under v1-dev.');
  console.log(`Once published, install with: pnpm i @remoteoss/json-schema-form@${newVersion}`);
}

async function releaseOfficial(repo, bumpType) {
  if (!bumpTypes.includes(bumpType)) {
    console.error(`🟠 Invalid bump type. Use ${bumpTypes.join(', ')}\ne.g. pnpm run release patch`);
    process.exit(1);
  }

  const branchName = git(['branch', '--show-current']);
  if (branchName !== 'main') {
    const location = branchName ? `"${branchName}"` : 'detached HEAD';
    console.error(`🟠 You are on ${location}. Run stable releases from an up-to-date "main" branch.`);
    process.exit(1);
  }

  checkGitStatus(repoRoot);

  console.log('Fetching main and tags from origin...');
  git(['fetch', 'origin', 'main', '--tags']);

  if (git(['rev-parse', 'HEAD']) !== git(['rev-parse', 'origin/main'])) {
    console.error('🟠 Local main is not up to date with origin/main. Run: git pull');
    process.exit(1);
  }

  const packageJson = readPackageJson();
  const currentVersion = packageJson.version;
  if (!STABLE_V1_TAG.test(currentVersion)) {
    console.error(`🟠 package.json version "${currentVersion}" is not a stable v1 version.`);
    process.exit(1);
  }

  const latestTag = getLatestStableTag();
  if (!latestTag) {
    console.error('🟠 No stable v1 tag found on origin.');
    process.exit(1);
  }
  if (latestTag !== currentVersion) {
    console.error(
      `🟠 package.json has ${currentVersion}, but the latest stable v1 tag on origin is ${latestTag}. Ensure the previous release finished tagging before cutting a new one.`,
    );
    process.exit(1);
  }

  const newVersion = semver.inc(currentVersion, bumpType);
  if (!newVersion) {
    console.error(`🟠 Could not compute next ${bumpType} version from ${currentVersion}.`);
    process.exit(1);
  }
  if (tagExists(newVersion)) {
    console.error(`🟠 Tag ${newVersion} already exists.`);
    process.exit(1);
  }

  const releaseBranch = `release/${newVersion}`;
  if (branchExists(releaseBranch)) {
    console.error(`🟠 Branch ${releaseBranch} already exists locally or on origin.`);
    process.exit(1);
  }

  const rawLog = git(['log', `${latestTag}..HEAD`, '--no-merges', `--format=${GIT_LOG_FORMAT}`]);
  const commits = parseGitLog(rawLog);
  if (commits.length === 0) {
    console.error(`🟠 No commits found since ${latestTag}.`);
    process.exit(1);
  }

  const sectionsContent = generateChangelogContent(commits);
  if (!sectionsContent) {
    console.error(`🟠 No conventional commits found since ${latestTag}.`);
    process.exit(1);
  }

  const releaseNotes = formatReleaseNotes(newVersion, sectionsContent);

  console.log(`:: Current version: ${currentVersion}`);
  console.log(`:::::: New version (${bumpType}): ${newVersion}`);
  console.log(`\nChangelog preview:\n\n${releaseNotes}\n`);

  const answer = await askForConfirmation(
    `Create branch ${releaseBranch} and open the release merge request?`,
  );
  if (answer === 'no') {
    process.exit(1);
  }

  git(['checkout', '-b', releaseBranch], { stdio: 'inherit' });

  packageJson.version = newVersion;
  writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);

  const existingChangelog = existsSync(changelogPath) ? readFileSync(changelogPath, 'utf8') : '';
  writeFileSync(changelogPath, prependChangelog(existingChangelog, releaseNotes));

  git(['add', 'package.json', 'CHANGELOG.md'], { stdio: 'inherit' });
  git(['commit', '-m', newVersion], { stdio: 'inherit' });
  git(['push', '-u', 'origin', releaseBranch], { stdio: 'inherit' });

  console.log('Opening the release merge request...');
  const opened = openReviewRequest(repo, {
    title: newVersion,
    body: formatReleasePrBody(newVersion, sectionsContent),
    branch: releaseBranch,
    base: 'main',
  });

  if (opened) {
    console.log(`✅ Opened release merge request: ${newVersion}`);
  } else {
    console.log(
      `⚠️  Could not open the merge request automatically. Open it manually from ${releaseBranch} into main, titled "${newVersion}".`,
    );
  }

  console.log('\nNext steps:');
  console.log('1. Review and tweak CHANGELOG.md in the merge request if needed, get an approval, and merge to main.');
  console.log(`2. The pipeline on main creates the ${newVersion} tag on the merged commit.`);
  console.log('3. The tag mirrors to GitHub, where the Release workflow publishes to npm with provenance and creates the GitHub Release.');
}

async function init() {
  const releaseType = process.argv[2];
  const bumpType = process.argv[3];

  if (!releaseTypes.includes(releaseType)) {
    console.error(`🟠 Invalid release type "${releaseType ?? ''}". Use: ${releaseTypes.join(', ')}`);
    process.exit(1);
  }

  const repo = originRepo(repoRoot);
  if (repo.forge === 'github') {
    console.error(GITHUB_ORIGIN_MESSAGE);
    process.exit(1);
  }

  if (releaseType === 'dev') {
    await releaseDev();
  } else {
    await releaseOfficial(repo, bumpType);
  }
}

init().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

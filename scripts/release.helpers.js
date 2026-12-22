import { execFileSync } from 'node:child_process';
import readline from 'node:readline/promises';

export function git(args, options = {}) {
  const output = execFileSync('git', args, {
    encoding: 'utf8',
    ...options,
  });
  return typeof output === 'string' ? output.trim() : '';
}

export function checkGitStatus(cwd) {
  const changes = git(['status', '--porcelain'], cwd ? { cwd } : {});
  if (changes) {
    console.error('🟠 There are uncommitted git changes. Please commit or revert them and try again.');
    process.exit(1);
  }
}

export async function askForConfirmation(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await rl.question(`${question} (y/n) `);
  const normalizedAnswer = answer.trim().toLowerCase();

  rl.close();

  if (normalizedAnswer === 'y' || normalizedAnswer === 'yes') {
    console.log('Confirmed! Proceeding...');
    return 'yes';
  }
  if (normalizedAnswer === 'n' || normalizedAnswer === 'no') {
    console.log('Cancelled. Exiting...');
    return 'no';
  }
  console.log('Invalid input. Please enter y or n.');
  return askForConfirmation(question);
}

export function getDateYYYYMMDDHHMMSS(now = new Date()) {
  const twoDigits = (n) => String(n).padStart(2, '0');
  return (
    String(now.getUTCFullYear()) +
    twoDigits(now.getUTCMonth() + 1) +
    twoDigits(now.getUTCDate()) +
    twoDigits(now.getUTCHours()) +
    twoDigits(now.getUTCMinutes()) +
    twoDigits(now.getUTCSeconds())
  );
}

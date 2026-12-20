#!/usr/bin/env node
/**
 * The `approvals` CI check (GOVERNANCE.md, "Approval" and "Releases").
 *
 * validate-rules.mjs checks that a ruling's `approvals` list names the right
 * maintainers. Anyone can type those entries, so this check asks GitHub whether
 * the named maintainers really approved the pull request, on its latest commit:
 *
 *   1. A ruling the pull request adds needs an approving review from every
 *      maintainer its `approvals` list names.
 *   2. A ruling that already exists is never rewritten: only `supersededBy` may
 *      change.
 *   3. A change to the approval machinery itself (APPROVERS.yml, GOVERNANCE.md,
 *      CODEOWNERS, the ruling schema, the scripts and workflow that check it)
 *      needs every maintainer listed in APPROVERS.yml.
 *   4. A release pull request (label `release`) needs every maintainer too.
 *
 * The author of the pull request counts as approving it. Runs in GitHub Actions
 * on pull_request and pull_request_review events; reads the event payload from
 * GITHUB_EVENT_PATH and calls the API with GITHUB_TOKEN.
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { loadApprovers } from './approvers.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const PROTECTED = new Set([
  'APPROVERS.yml',
  'GOVERNANCE.md',
  '.github/CODEOWNERS',
  '.github/workflows/approvals.yml',
  'rulings/schema.json',
  'scripts/approvers.mjs',
  'scripts/check-approvals.mjs',
  'scripts/validate-rules.mjs',
]);

const RULING_FILE = /^rulings\/((?:OPEN|DF)-[0-9]+)\.yml$/;

const withoutSupersededBy = (doc) => {
  const { supersededBy, ...rest } = doc ?? {};
  return JSON.stringify(rest, Object.keys(rest).sort());
};

/**
 * Pure decision. `changes` is [{ status: 'A'|'M'|'D'|..., path, base, head }]
 * where base/head are parsed YAML for ruling files. `reviews` is the API list.
 * Returns { required: Map<handle, reason[]>, missing: string[], problems: string[] }.
 */
export function evaluate({ changes, maintainers, isRelease, author, headSha, reviews }) {
  const required = new Map();
  const need = (handle, reason) => {
    const k = handle.toLowerCase();
    if (!required.has(k)) required.set(k, []);
    required.get(k).push(reason);
  };
  const problems = [];

  for (const c of changes) {
    if (PROTECTED.has(c.path)) for (const m of maintainers) need(m, `changes ${c.path}`);
    const ruling = RULING_FILE.exec(c.path)?.[1];
    if (!ruling) continue;
    if (c.status === 'A') {
      for (const a of c.head?.approvals ?? []) {
        if (typeof a?.by === 'string') need(a.by, `approves ${ruling} for ${a.implementation}`);
      }
    } else if (c.status === 'M' && withoutSupersededBy(c.base) !== withoutSupersededBy(c.head)) {
      problems.push(`${ruling} already exists and a ruling is never rewritten; only supersededBy may change. Write a new ruling that supersedes it.`);
    }
  }
  if (isRelease) for (const m of maintainers) need(m, 'release pull request');

  // Latest decisive review per reviewer. COMMENTED neither grants nor revokes.
  const latest = new Map();
  for (const r of reviews) {
    const login = r?.user?.login?.toLowerCase();
    if (!login || !['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.state)) continue;
    const prev = latest.get(login);
    if (!prev || new Date(r.submitted_at) >= new Date(prev.submitted_at)) latest.set(login, r);
  }
  const missing = [];
  for (const [handle, reasons] of required) {
    if (handle === author.toLowerCase()) continue;
    const r = latest.get(handle);
    if (r?.state === 'APPROVED' && r.commit_id === headSha) continue;
    const why = !r || r.state === 'DISMISSED'
      ? 'has not approved'
      : r.state === 'CHANGES_REQUESTED'
        ? 'requested changes'
        : 'approved an earlier commit; approve the latest one';
    missing.push(`@${handle} ${why} (${reasons.join('; ')})`);
  }
  return { required, missing, problems };
}

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function yamlAt(rev, path) {
  try {
    return parseYaml(git('show', `${rev}:${path}`));
  } catch {
    return undefined;
  }
}

async function fetchReviews({ api, repo, number, token }) {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${api}/repos/${repo}/pulls/${number}/reviews?per_page=100&page=${page}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error(`GitHub API answered ${res.status} for the review list`);
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

async function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const pr = event.pull_request;
  if (!pr) throw new Error('not a pull request event');
  const baseSha = pr.base.sha;
  const headSha = pr.head.sha;
  const mergeBase = git('merge-base', baseSha, headSha).trim();

  const changes = git('diff', '--name-status', '--no-renames', mergeBase, headSha)
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [status, path] = line.split('\t');
      const isRuling = RULING_FILE.test(path);
      return {
        status: status[0],
        path,
        base: isRuling ? yamlAt(mergeBase, path) : undefined,
        head: isRuling ? yamlAt(headSha, path) : undefined,
      };
    });

  // Maintainers as the base branch lists them, so a pull request cannot pick
  // its own approvers. The first pull request that adds the file has no base
  // copy and falls back to its own.
  let approvers = loadApprovers(root);
  try {
    const baseText = git('show', `${mergeBase}:APPROVERS.yml`);
    const tmp = parseYaml(baseText);
    if (Array.isArray(tmp?.implementations)) {
      approvers = { ...approvers, implementations: tmp.implementations.map((i) => ({ maintainer: i.maintainer })) };
    }
  } catch {
    /* no base copy */
  }
  const maintainers = approvers.implementations.map((i) => i.maintainer).filter(Boolean);
  if (maintainers.length === 0) throw new Error('APPROVERS.yml lists no maintainers');

  const isRelease = (pr.labels ?? []).some((l) => l.name === 'release');
  const reviews = await fetchReviews({
    api: process.env.GITHUB_API_URL ?? 'https://api.github.com',
    repo: process.env.GITHUB_REPOSITORY,
    number: pr.number,
    token: process.env.GITHUB_TOKEN,
  });

  const { required, missing, problems } = evaluate({
    changes,
    maintainers,
    isRelease,
    author: pr.user.login,
    headSha,
    reviews,
  });

  if (required.size === 0 && problems.length === 0) {
    console.log('No ruling, release or approval rule changes here; no maintainer approval needed.');
    return;
  }
  for (const p of problems) console.log(`✗ ${p}`);
  for (const m of missing) console.log(`✗ ${m}`);
  if (problems.length || missing.length) {
    console.log('\nSee GOVERNANCE.md, "Approval". Re-run this check after the reviews are in.');
    process.exit(1);
  }
  console.log(`Approved by every maintainer it needs: ${[...required.keys()].map((h) => '@' + h).join(', ')}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`The approvals check could not run: ${err.message}`);
    process.exit(1);
  });
}

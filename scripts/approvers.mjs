/**
 * Reads APPROVERS.yml (GOVERNANCE.md, "Approval"). Shared by validate-rules.mjs,
 * which checks the `approvals` entries in ruling files, and check-approvals.mjs,
 * which checks them against the pull request's real reviews.
 *
 * Returns { implementations, grandfathered, problems }. `problems` is a list of
 * messages; when it is not empty the other fields may be incomplete.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

const HANDLE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const RULING_ID = /^(OPEN|DF)-[0-9]+$/;

export function loadApprovers(root) {
  const path = join(root, 'APPROVERS.yml');
  const problems = [];
  const out = { implementations: [], grandfathered: new Set(), problems };
  if (!existsSync(path)) {
    problems.push('is missing; GOVERNANCE.md says whose approval a ruling needs and this file lists them');
    return out;
  }
  let doc;
  try {
    doc = parseYaml(readFileSync(path, 'utf8'));
  } catch (err) {
    problems.push(`does not parse: ${err.message}`);
    return out;
  }
  if (!Array.isArray(doc?.implementations) || doc.implementations.length === 0) {
    problems.push('`implementations` must list at least one implementation');
  } else {
    const ids = new Set();
    for (const [i, impl] of doc.implementations.entries()) {
      const where = `implementations[${i}]`;
      if (typeof impl?.id !== 'string' || impl.id === '') { problems.push(`${where} has no id`); continue; }
      if (ids.has(impl.id)) problems.push(`${where}: duplicate id ${impl.id}`);
      ids.add(impl.id);
      if (typeof impl.maintainer !== 'string' || !HANDLE.test(impl.maintainer)) {
        problems.push(`${where} (${impl.id}): \`maintainer\` must be a GitHub handle`);
      }
      const former = impl.formerMaintainers ?? [];
      if (!Array.isArray(former) || former.some((h) => typeof h !== 'string' || !HANDLE.test(h))) {
        problems.push(`${where} (${impl.id}): \`formerMaintainers\` must be a list of GitHub handles`);
      }
      out.implementations.push({
        id: impl.id,
        maintainer: impl.maintainer,
        handles: new Set([impl.maintainer, ...(Array.isArray(former) ? former : [])]),
      });
    }
  }
  if (!Array.isArray(doc?.grandfathered)) {
    problems.push('`grandfathered` must be a list of ruling ids');
  } else {
    for (const id of doc.grandfathered) {
      if (typeof id !== 'string' || !RULING_ID.test(id)) problems.push(`grandfathered: "${id}" is not a ruling id`);
      else out.grandfathered.add(id);
    }
  }
  return out;
}

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// A local result is deliberately narrower than a release approval. Keep the
// missing browser and human/remote gates visible in every generated report.
export function createLocalReleaseReport({ sha, verifiedAt, node, registrySha256, steps }) {
  return {
    sha,
    verification: 'local',
    verifiedAt,
    node,
    registrySha256,
    steps,
    exclusions: [
      'CodeQL',
      'WebKit browser validation',
      'manual device and pedagogical approval',
      'remote deployment',
    ],
  };
}

// Publish a new report without overwriting an earlier run. The temporary file
// is private to this invocation and is linked only after its contents are
// complete. A failed verification must never remove another run's evidence.
export function writeLocalReleaseEvidence(directory, report, id = randomUUID()) {
  if (!/^[a-f0-9]{40}$/.test(report?.sha ?? '') || report?.verification !== 'local') {
    throw new Error('Invalid local verification report');
  }
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Invalid report identifier');
  fs.mkdirSync(directory, { recursive: true });
  const final = path.join(directory, `${report.sha}-${id}.json`);
  const temporary = path.join(directory, `.${report.sha}-${id}.pending`);
  let created = false;
  try {
    const descriptor = fs.openSync(temporary, 'wx', 0o600);
    created = true;
    try {
      fs.writeFileSync(descriptor, JSON.stringify(report, null, 2) + '\n');
      fs.fsyncSync(descriptor);
    } finally {
      fs.closeSync(descriptor);
    }
    // linkSync fails if the destination exists, rather than replacing it.
    fs.linkSync(temporary, final);
    return final;
  } finally {
    if (created) fs.unlinkSync(temporary);
  }
}

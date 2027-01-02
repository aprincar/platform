import { createTrailEvidenceCollector } from '@aprincar/learning-engine';
import { db, visitProfileEvidence } from '@aprincar/storage';

export async function loadTrailEvidence(profileId: string, nowMs = Date.now()) {
  const collector = createTrailEvidenceCollector(profileId, nowMs);
  await visitProfileEvidence(db, profileId, collector.add);
  return collector.finish();
}

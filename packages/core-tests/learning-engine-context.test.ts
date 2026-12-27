import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recommendNextExperience } from '../learning-engine/src/index.ts';
import type { RegistryEntry, SkillState } from '../extension-contracts/src/types.ts';

const mockRegistry: RegistryEntry[] = [
  {
    id: 'aprincar.counting-animals',
    version: '1.1.0',
    trust: 'official',
    publisher: 'Aprincar',
    name: { 'pt-BR': 'Conte os Bichos' },
    description: { 'pt-BR': 'Safari dos bichos' },
    skills: ['math.counting.1-10'],
    tags: ['math', 'counting', 'animals'],
    ageGuidance: { min: 4, max: 7 },
    manifestUrl: '/extensions/counting-animals/manifest.json',
    entryUrl: '/extensions/counting-animals/game.html',
    integrity: 'hash1',
  },
  {
    id: 'aprincar.fruit-basket',
    version: '1.1.0',
    trust: 'official',
    publisher: 'Aprincar',
    name: { 'pt-BR': 'Cesta de Frutas' },
    description: { 'pt-BR': 'Feira da cesta' },
    skills: ['math.counting.1-10'],
    tags: ['math', 'counting', 'fruits'],
    ageGuidance: { min: 4, max: 7 },
    manifestUrl: '/extensions/fruit-basket/manifest.json',
    entryUrl: '/extensions/fruit-basket/game.html',
    integrity: 'hash2',
  },
  {
    id: 'aprincar.color-match',
    version: '1.1.0',
    trust: 'official',
    publisher: 'Aprincar',
    name: { 'pt-BR': 'Mundo das Cores' },
    description: { 'pt-BR': 'Ateliê das cores' },
    skills: ['perception.colors.match'],
    tags: ['colors', 'logic', 'drag'],
    ageGuidance: { min: 2, max: 6 },
    manifestUrl: '/extensions/color-match/manifest.json',
    entryUrl: '/extensions/color-match/game.html',
    integrity: 'hash3',
  },
];

test('Learning Engine 2.0 recommends focus skills', () => {
  const result = recommendNextExperience({
    profile: { id: 'p1', name: 'Theo', age: 5, focusSkills: ['perception.colors.match'] },
    registry: mockRegistry,
  });

  assert.equal(result.recommended?.id, 'aprincar.color-match');
});

test('Learning Engine 2.0 penalizes immediate repetition and applies context diversity', () => {
  const skillStates: SkillState[] = [
    {
      profileId: 'p1',
      skillId: 'math.counting.1-10',
      state: 'developing',
      confidence: 0.6,
      evidenceCount: 3,
      independentSuccesses: 2,
      assistedSuccesses: 1,
      failures: 0,
      contextCount: 1,
      updatedAt: new Date().toISOString(),
    },
  ];

  // Child just played counting-animals; the engine should recommend fruit-basket (different context for same counting skill)
  const result = recommendNextExperience({
    profile: { id: 'p1', name: 'Lia', age: 5, interests: ['math'] },
    registry: mockRegistry,
    skillStates,
    recentGameIds: ['aprincar.counting-animals'],
  });

  assert.equal(result.recommended?.id, 'aprincar.fruit-basket');
  const topScore = result.ranked.find((r) => r.entry.id === 'aprincar.fruit-basket');
  assert.equal(topScore?.contextDiversityBonus, true);
});

test('Learning Engine 2.0 heavily prioritizes cached games when offline', () => {
  const result = recommendNextExperience({
    profile: { id: 'p1', name: 'Noah', age: 5 },
    registry: mockRegistry,
    offlineReadyIds: new Set(['aprincar.color-match']),
    isOffline: true,
  });

  assert.equal(result.recommended?.id, 'aprincar.color-match');
});

test('review recommendations use only the active profile and available official games', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  const profile = { id: 'p1', name: 'Lia', age: 5 };
  const evidence = [
    {
      id: 'ev1',
      profileId: 'p1',
      gameId: mockRegistry[0]!.id,
      sessionId: 'session1',
      skillId: 'math.counting.1-10',
      result: 'success' as const,
      independent: true,
      assistance: 'none' as const,
      difficulty: 0.5,
      confidence: 0.8,
      occurredAt: '2026-11-01T12:00:00Z',
      trust: 'official' as const,
    },
  ];
  const base = { profile, registry: mockRegistry, nowMs: now };
  const plain = recommendNextExperience(base);
  const review = recommendNextExperience({ ...base, evidence });
  const score = (value: ReturnType<typeof recommendNextExperience>) =>
    value.ranked.find((row) => row.entry.id === mockRegistry[0]!.id)?.score;
  assert.equal(score(review), score(plain)! + 24);
  assert.equal(
    review.ranked.find((row) => row.entry.id === mockRegistry[0]!.id)?.reason,
    'Uma atividade para rever com calma',
  );
  assert.equal(
    score(recommendNextExperience({ ...base, profile: { ...profile, id: 'p2' }, evidence })),
    score(plain),
  );
  assert.equal(
    score(
      recommendNextExperience({
        ...base,
        evidence: evidence.map((ev) => ({ ...ev, trust: 'experimental' as const })),
      }),
    ),
    score(plain),
  );
  assert.equal(
    recommendNextExperience({
      ...base,
      evidence,
      isOffline: true,
      offlineReadyIds: new Set([mockRegistry[2]!.id]),
    }).recommended?.id,
    mockRegistry[2]!.id,
  );
});

test('age eligibility is applied before focus, interest, and offline ranking', () => {
  const letters = {
    ...mockRegistry[0]!,
    id: 'letters',
    skills: ['literacy.letter.recognition'],
    tags: ['letters'],
  };
  const registry = [letters, mockRegistry[2]!];
  const profile = { id: 'p1', name: 'Teste', age: 2, focusSkills: ['letters'], interests: ['letters'] };
  const online = recommendNextExperience({ profile, registry });
  assert.deepEqual(online.ranked, []);
  const older = recommendNextExperience({ profile: { ...profile, age: 4 }, registry });
  assert.ok(older.ranked.some(({ entry }) => entry.id === 'aprincar.color-match'));
  assert.ok(older.ranked.some(({ entry }) => entry.id === 'letters'));
  const offline = recommendNextExperience({
    profile,
    registry,
    isOffline: true,
    offlineReadyIds: new Set(['letters']),
  });
  assert.equal(offline.recommended, null);
  assert.deepEqual(offline.ranked, []);
});

test('age boundaries are inclusive and an unmatched age receives no recommendation', () => {
  for (let age = 2; age <= 14; age++) {
    const result = recommendNextExperience({
      profile: { id: 'p1', name: 'Teste', age },
      registry: mockRegistry,
    });
    assert.ok(
      result.ranked.every(
        ({ entry }) => entry.ageGuidance && age >= entry.ageGuidance.min && age <= entry.ageGuidance.max,
      ),
    );
    if (age < 4 || age > 7) assert.equal(result.recommended, null);
  }
});

test('unknown and invalid ages cannot make a game eligible or enter recommendations', () => {
  assert.deepEqual(recommendNextExperience({ registry: mockRegistry }).ranked, []);
  for (const age of [undefined, NaN, Infinity, 1, 15, 5.5]) {
    const result = recommendNextExperience({
      profile: { id: 'legacy', name: 'Teste', age },
      registry: mockRegistry,
    });
    assert.deepEqual(result.ranked, []);
  }
});

test('cursive readiness gates every age before offline, favorites, focus and interest scoring', () => {
  const cursive: RegistryEntry = {
    ...mockRegistry[0]!,
    id: 'aprincar.cursive-letters',
    ageGuidance: { min: 6, max: 9 },
    skills: ['writing.cursive.trace'],
    tags: ['motor'],
  };
  for (let age = 2; age <= 14; age++) {
    for (const cursiveReadyAge of [undefined, age - 1, age]) {
      for (const isOffline of [false, true]) {
        for (const downloaded of [false, true]) {
          const profile = {
            id: 'p',
            name: 'Teste',
            age,
            cursiveReadyAge,
            interests: ['motor'],
            focusSkills: ['writing.cursive.trace'],
          };
          const { ranked } = recommendNextExperience({
            profile,
            registry: [cursive, { ...cursive, id: 'aprincar.draft', trust: 'experimental' }],
            isOffline,
            libraryIds: new Set([cursive.id]),
            offlineReadyIds: new Set(downloaded ? [cursive.id] : []),
          });
          const ready = age >= 6 && age <= 9 && age === cursiveReadyAge && (!isOffline || downloaded);
          assert.deepEqual(
            ranked.map((row) => row.entry.id),
            ready ? [cursive.id] : [],
            JSON.stringify({ age, cursiveReadyAge, isOffline, downloaded }),
          );
        }
      }
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const data = JSON.parse(fs.readFileSync(new URL('./jornadas.json', import.meta.url), 'utf8'));
const text = (value) => typeof value === 'string' && value.trim().length >= 12;

test('as propostas permanecem internas, pendentes e sem vínculos aprovados', () => {
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.status, 'draft');
  assert.equal(data.approved, false);
  assert.equal(data.publication, 'blocked_until_review');
  for (const track of data.tracks) {
    assert.deepEqual(track.review, { status: 'pending', reviewer: null, date: null });
    assert.deepEqual(track.audio, { status: 'pending', approved: false });
    assert.deepEqual(track.curriculumLinks, []);
  }
  for (const mission of data.physicalMissions) {
    assert.deepEqual(mission.review, { status: 'pending', reviewer: null, date: null });
  }
});

test('cada faixa possui cinco objetivos distintos e três contextos com ação observável', () => {
  assert.equal(new Set(data.tracks.map((item) => item.id)).size, data.tracks.length);
  const contextIds = new Set();
  for (const band of ['4-5', '6-7']) {
    const tracks = data.tracks.filter((item) => item.ageBand === band);
    assert.equal(tracks.length, 5);
    for (const track of tracks) {
      assert.ok(text(track.title) && text(track.objective) && text(track.readiness));
      assert.ok(text(track.accessibility));
      assert.ok(track.contexts.length >= 3);
      assert.equal(new Set(track.contexts.map((context) => context.setting)).size, track.contexts.length);
      for (const context of track.contexts) {
        assert.ok(!contextIds.has(context.id), `contexto duplicado: ${context.id}`);
        contextIds.add(context.id);
        assert.ok(text(context.invitation) && text(context.observableAction));
        if (context.support !== undefined) {
          assert.ok(
            context.support && typeof context.support === 'object' && !Array.isArray(context.support),
          );
          for (const [mode, value] of Object.entries(context.support)) {
            assert.ok(['modelar', 'experimentar', 'transferir'].includes(mode));
            assert.ok(text(value));
          }
        }
      }
    }
  }
  assert.equal(data.tracks.length, 10);
});

test('the rhyme examples use the existing pair for the selected context', () => {
  const rimas = data.tracks.find((track) => track.id === 'rimas');
  assert.match(rimas.support.modelar, /bola e mola/);
  assert.match(rimas.contexts[1].support.modelar, /mão e pão/);
  assert.match(rimas.contexts[2].support.modelar, /sapo e papo/);
});

test('toda trilha aponta para transferência física apropriada e 4–5 tem doze missões', () => {
  const missions = new Map(data.physicalMissions.map((mission) => [mission.id, mission]));
  assert.equal(missions.size, data.physicalMissions.length);
  assert.ok(data.physicalMissions.filter((mission) => mission.ageBand === '4-5').length >= 12);
  for (const track of data.tracks) {
    const mission = missions.get(track.transferMissionId);
    assert.ok(mission, `missão inexistente para ${track.id}`);
    assert.equal(mission.ageBand, track.ageBand);
    assert.ok(text(mission.steps) && text(mission.observation) && text(mission.safety));
  }
});

test('each objective offers distinct ways of supporting the same action without scoring readiness', () => {
  for (const mode of ['modelar', 'experimentar', 'transferir']) {
    const activities = data.tracks.map((t) => t.support?.[mode]);
    assert(activities.every(text), mode);
    assert.equal(new Set(activities).size, data.tracks.length);
  }
});

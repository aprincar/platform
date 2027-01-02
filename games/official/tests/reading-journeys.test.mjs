import test from 'node:test';
import assert from 'node:assert/strict';
import { activities as workshop, themes } from '../src/journeys/reading-workshop-content.mjs';
import { activities as lab, themes as labThemes } from '../src/journeys/reading-lab-content.mjs';
import { journeyGames } from '../src/config/journey-games.mjs';
import { leituras } from '../../../docs/product/drafts/oficina-leitura-espaco/atividades.mjs';
import { bilhetes, plantas, textos } from '../../../docs/product/drafts/oficina-leitura-espaco/situacoes.mjs';

const partsOf = (activities) => activities.flatMap((activity) => activity.parts);
const game = (slug) => journeyGames.find((item) => item.slug === slug);
const byKind = (kind) => partsOf(workshop).filter((part) => part.kind === kind);

test('both journeys have unique parts, known themes and only declared skills', () => {
  for (const [slug, activities, list, total] of [
    ['reading-workshop', workshop, themes, 31],
    ['reading-lab', lab, labThemes, 20],
  ]) {
    const parts = partsOf(activities);
    assert.equal(parts.length, total);
    assert.equal(new Set(parts.map((part) => part.id)).size, total);
    assert.equal(new Set(activities.map((item) => item.title)).size, activities.length);
    for (const item of activities) assert.ok(list.some((theme) => theme.id === item.theme), item.id);
    const skills = new Set(parts.map((part) => part.skillId).filter(Boolean));
    assert.deepEqual(skills, new Set([game(slug).skillId, ...game(slug).secondarySkills]));
  }
  // An invented story has no verifier, so it cannot name a skill.
  assert.deepEqual(byKind('story').map((part) => part.skillId), [undefined]);
});

// Keys written by hand from each text: the answer and the sentences that show it.
const key = {
  objeto: ['biblioteca', 0], dia: ['sexta-feira', 2], 'feira-tempo': ['ainda ia acontecer', 2],
  material: ['papel', 1], apoio: ['duas caixas', 2], 'ponte-dobra': ['Para a ponte ficar mais firme', 2, 3],
  'marcador-material': ['furador', 0], 'marcador-ordem': ['Pedir a um adulto que faça o furo', 2],
  'marcador-fita': ['Para achar a página depressa', 4],
  'orvalho-noite': ['Sem nuvens e com pouco vento', 0], 'orvalho-origem': ['Do vapor que está no ar', 1, 2],
  'orvalho-sumico': ['Porque a água já voltou para o ar', 3],
  'horta-dia': ['domingo', 3], 'horta-biscoito': ['precisava de água', 1, 2],
  'horta-nome': ['Porque apareceram duas folhinhas', 3],
  'sala-horario': ['Até as 12h', 4], 'sala-opiniao': ['A sala é o lugar mais gostoso da cidade', 3],
  'sala-porta': ['Porque a leitura em voz alta não atrapalha quem está fora', 0, 1],
};
test('each question has one answer, its supporting sentences and a hint that does not give it away', () => {
  const choices = byKind('choice');
  assert.deepEqual(choices.map((part) => part.id).sort(), Object.keys(key).sort());
  for (const part of choices) {
    const [answer, ...support] = key[part.id];
    assert.deepEqual(part.options.filter((option) => option.correct).map((option) => option.text), [answer]);
    assert.equal(new Set(part.options.map((option) => option.text)).size, 3, part.id);
    assert.deepEqual(part.support, support, part.id);
    assert.ok(part.support.length < part.sentences.length, part.id);
    assert.ok(!part.hint.toLowerCase().includes(answer.toLowerCase()), part.id);
  }
  // The first two texts are the ones already published in the review file.
  for (const [i, reading] of leituras.entries()) assert.equal(textos[i].frases.join(' '), reading.texto);
});

const moves = { norte: [0, -1], sul: [0, 1], leste: [1, 0], oeste: [-1, 0] };
// Breadth-first search, independent of the verifier: shortest way through the stop.
function solve({ width, height, walls }, from, to) {
  const seen = new Set([from.join()]);
  const queue = [[from, []]];
  for (const [cell, steps] of queue) {
    if (cell.join() === to.join()) return steps;
    for (const [name, [dx, dy]] of Object.entries(moves)) {
      const next = [cell[0] + dx, cell[1] + dy];
      if (next[0] < 0 || next[1] < 0 || next[0] >= width || next[1] >= height) continue;
      if (seen.has(next.join()) || walls.some((wall) => wall.join() === next.join())) continue;
      seen.add(next.join());
      queue.push([next, [...steps, name]]);
    }
  }
  return null;
}
test('places on a map never share a letter', () => {
  for (const part of byKind('route')) {
    const letters = part.map.places.map((place) => place.name[0]);
    assert.equal(new Set(letters).size, letters.length, part.id);
  }
});

test('every map can be solved and an unfinished path is never an attempt', () => {
  const routes = byKind('route').filter((part) => part.id.startsWith('trajeto-'));
  assert.equal(routes.length, 4);
  routes.forEach((part, i) => {
    const plan = plantas[i];
    const first = solve(part.map, plan.inicio, plan.parada);
    const rest = solve(part.map, plan.parada, plan.destino);
    assert.ok(first && rest, part.id);
    assert.equal(part.check([...first, ...rest]).outcome, true, part.id);
    assert.ok(part.talk.list([...first, ...rest]).items.length > 1, part.id);
    assert.equal(part.check([]).outcome, null);
    assert.equal(part.check(first).outcome, null, part.id);
    // Going straight to the end skips the stop only where the map has another way.
    const direct = solve({ ...part.map, walls: [...part.map.walls, plan.parada] }, plan.inicio, plan.destino);
    if (direct) assert.equal(part.check(direct).outcome, false, part.id);
  });
  assert.ok(plantas.some((plan, i) =>
    solve({ ...routes[i].map, walls: [...routes[i].map.walls, plan.parada] }, plan.inicio, plan.destino)));
});

// Where each note ends, read from the sentence and not from its stored steps.
const ends = { 'bilhete-patio': [3, 1], 'bilhete-feira': [4, 2], 'bilhete-ordem': [3, 1], 'bilhete-volta': [2, 1] };
test('each note matches its text, stays on the map and is checked step by step', () => {
  for (const note of bilhetes) {
    const part = byKind('route').find((item) => item.id === note.id);
    let cell = note.inicio;
    for (const step of note.passos) {
      cell = [cell[0] + moves[step][0], cell[1] + moves[step][1]];
      assert.ok(cell[0] >= 0 && cell[1] >= 0 && cell[0] < note.largura && cell[1] < note.altura, note.id);
    }
    assert.deepEqual(cell, ends[note.id]);
    assert.ok(part.map.places.some((place) => place.cell.join() === cell.join()), note.id);
    assert.equal(part.check(note.passos).outcome, true);
    assert.equal(part.check(note.passos.slice(0, -1)).outcome, null);
    assert.equal(part.check([...note.passos, 'sul']).outcome, false);
    for (let i = 0; i < note.passos.length; i++) {
      const wrong = [...note.passos];
      wrong[i] = wrong[i] === 'norte' ? 'sul' : 'norte';
      assert.equal(part.check(wrong).outcome, false, note.id + ' ' + i);
    }
  }
});

test('each cube net can be completed and the extra rule is only a hint', () => {
  const nets = Object.fromEntries(byKind('net').map((part) => [part.id, part]));
  const cross = [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]];
  const stairs = [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]];
  assert.equal(nets['malha-livre'].check(cross).outcome, true);
  assert.equal(nets['malha-sem-fila'].check(cross).outcome, null);
  assert.equal(nets['malha-sem-fila'].check(stairs).outcome, true);
  assert.equal(nets['malha-livre'].check([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]]).outcome, false);
  assert.equal(nets['malha-livre'].check(cross.slice(1)).outcome, null);
  for (const id of ['malha-cinco', 'malha-escada']) {
    const { fixed, size, check, opposites } = nets[id];
    assert.equal(fixed.length, 5);
    const taken = new Set(fixed.map(String));
    const answers = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
      if (!taken.has([x, y].join()) && check([...fixed, [x, y]]).outcome) answers.push([x, y]);
    assert.ok(answers.length > 0 && answers.length < 6, id);
    for (const cell of answers) assert.equal(opposites([...fixed, cell]).length, 3, id);
  }
});

// The same independent keys used for the review file.
const labKey = {
  'comparar-relatos': 'acba', 'afirmacao-opiniao': 'bacb', 'convite-publico': 'abac',
  'hipotese-investigacao': 'acab', 'dados-biblioteca': 'bcba',
};
test('the lab keeps sources, limits and criteria, and never shows a school year', () => {
  for (const [theme, expected] of Object.entries(labKey)) {
    const own = lab.filter((activity) => activity.theme === theme);
    assert.deepEqual(own.map((activity) => activity.card), ['Nível 1', 'Nível 2', 'Nível 3', 'Nível 4']);
    own.forEach(({ parts: [part] }, i) => {
      assert.equal('abc'[part.options.findIndex((option) => option.correct)], expected[i], part.id);
      assert.ok(part.hint && part.sources.length && part.talk.limits && part.talk.transfer, part.id);
      assert.equal(part.talk.checklist.length, 3, part.id);
      assert.ok(part.sources.every((source) => /fictíci|simulad/i.test(source.title)), part.id);
      const right = part.options.find((option) => option.correct).text;
      assert.ok(!part.hint.includes(right), part.id);
      assert.equal(Boolean(part.sources.some((source) => source.figure)), theme === 'dados-biblioteca', part.id);
      const shown = JSON.stringify([part, own[i].title]);
      assert.doesNotMatch(shown, /\d+º ano|gabarito|undefined|NaN/i);
    });
  }
});

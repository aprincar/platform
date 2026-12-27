import {
  mapa,
  verificarTrajeto,
  verificarPlanificacao,
} from '../../docs/product/drafts/oficina-leitura-espaco/atividades.mjs';

export function route({ add, button, report }) {
  add(
    'p',
    'Vá do início (I) à biblioteca (B), passando pelo jardim (J). Evite as barreiras (×). O norte fica acima.',
  );
  const board = add('div', '', undefined, 'board');
  const coordinates = ([x, y]) => `linha ${y + 1}, coluna ${x + 1}`;
  board.setAttribute('role', 'img');
  board.setAttribute(
    'aria-label',
    `Mapa com ${mapa.altura} linhas e ${mapa.largura} colunas. A primeira linha fica ao norte. ` +
      `Início: ${coordinates(mapa.inicio)}. Jardim: ${coordinates(mapa.jardim)}. ` +
      `Biblioteca: ${coordinates(mapa.destino)}. Barreiras: ${mapa.bloqueios.map(coordinates).join('; ')}.`,
  );
  const point = ([x, y]) => y * mapa.largura + x;
  const blocks = mapa.bloqueios.map(point);
  const landmarks = new Map([
    [point(mapa.inicio), 'Início'],
    [point(mapa.jardim), 'Jardim'],
    [point(mapa.destino), 'Biblioteca'],
  ]);
  const cells = Array.from({ length: 16 }, (_, i) =>
    add(
      'span',
      blocks.includes(i)
        ? '×'
        : i === point(mapa.inicio)
          ? 'I'
          : i === point(mapa.jardim)
            ? 'J'
            : i === point(mapa.destino)
              ? 'B'
              : '·',
      board,
      blocks.includes(i) ? 'wall' : '',
    ),
  );
  const sequence = add('p');
  sequence.setAttribute('aria-live', 'polite');
  const actions = add('div', '', undefined, 'row');
  const path = [point(mapa.inicio)],
    moves = [];
  function show() {
    cells.forEach((cell, i) => cell.classList.toggle('active', path.at(-1) === i));
    sequence.textContent =
      'Linha ' +
      (Math.floor(path.at(-1) / 4) + 1) +
      ', coluna ' +
      ((path.at(-1) % 4) + 1) +
      '. ' +
      (landmarks.has(path.at(-1)) ? landmarks.get(path.at(-1)) + '. ' : '') +
      moves.join(' → ');
    report('');
  }
  show();
  for (const [name, delta] of [
    ['Norte', -4],
    ['Sul', 4],
    ['Leste', 1],
    ['Oeste', -1],
  ]) {
    button(
      name,
      () => {
        const prev = path.at(-1),
          next = prev + delta;
        if (next < 0 || next > 15 || blocks.includes(next) || Math.abs((next % 4) - (prev % 4)) > 1)
          return report('Passagem bloqueada. Tente outra direção.');
        if (moves.length >= 32) return report('Desfaça um passo para continuar.');
        path.push(next);
        moves.push(name.toLowerCase());
        show();
      },
      actions,
    );
  }
  button(
    'Desfazer',
    () => {
      if (moves.length) {
        moves.pop();
        path.pop();
        show();
      }
    },
    actions,
  );
  button('Conferir', () => report(verificarTrajeto(moves).mensagem), actions, 'primary');
  add('aside', 'Fora da tela, desenhe o percurso e convide alguém a seguir suas instruções.');
}

export function net({ add, button, report }) {
  add(
    'p',
    'Escolha seis quadrados unidos pelas bordas que, dobrados, formem um cubo. Toque de novo para retirar.',
  );
  const board = add('div', '', undefined, 'board');
  const active = new Set();
  const count = add('p', '0 de 6 faces');
  count.setAttribute('aria-live', 'polite');
  for (let n = 0; n < 20; n++) {
    const cell = button(
      String(n + 1),
      () => {
        if (active.has(n)) active.delete(n);
        else if (active.size < 6) active.add(n);
        else return report('Retire uma face antes de escolher outra.');
        cell.setAttribute('aria-pressed', String(active.has(n)));
        count.textContent = active.size + ' de 6 faces';
        report('');
      },
      board,
    );
    cell.setAttribute('aria-label', 'Casa ' + (n + 1));
    const description = add('small', `Linha ${Math.floor(n / 4) + 1}, coluna ${(n % 4) + 1}.`, cell);
    description.id = `net-cell-coordinate-${n + 1}`;
    description.hidden = true;
    cell.setAttribute('aria-describedby', description.id);
    cell.setAttribute('aria-pressed', 'false');
  }
  button(
    'Conferir',
    () => report(verificarPlanificacao([...active].map((n) => [n % 4, Math.floor(n / 4)])).mensagem),
    undefined,
    'primary',
  );
  add('aside', 'Reproduza a malha no papel. Antes de dobrar, indique quais faces vão ficar opostas.');
}

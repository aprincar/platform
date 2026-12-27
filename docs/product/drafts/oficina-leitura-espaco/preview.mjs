import {
  historia,
  mapa,
  localizar,
  producaoAberta,
  verificarTrajeto,
  verificarPlanificacao,
} from './atividades.mjs';

const byId = (id) => document.getElementById(id);
const atividade = byId('atividade');
const panels = ['historia', 'mapa', 'cubo', 'bilhete'];
atividade.addEventListener('change', () => {
  for (const id of panels) byId(id).hidden = id !== atividade.value;
});
byId('historia-titulo').textContent = historia.titulo;
byId('historia-texto').textContent = historia.texto;
byId('bilhete-texto').textContent = historia.producao;
for (const pergunta of historia.perguntas) {
  const fieldset = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = pergunta.pergunta;
  fieldset.append(legend);
  const opcoes = [...pergunta.opcoes];
  for (let i = opcoes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [opcoes[i], opcoes[j]] = [opcoes[j], opcoes[i]];
  }
  for (const opcao of opcoes) {
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = pergunta.id;
    input.value = opcao;
    input.addEventListener('change', () => {
      byId('leitura-status').textContent = '';
    });
    label.append(input, document.createTextNode(opcao));
    fieldset.append(label);
  }
  byId('perguntas').append(fieldset);
}
byId('leitura-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const dados = new FormData(event.currentTarget);
  const resultados = historia.perguntas.map(
    (pergunta) => `${pergunta.pergunta} ${localizar(pergunta.id, dados.get(pergunta.id)).mensagem}`,
  );
  byId('leitura-status').textContent = resultados.join(' ');
});
const igual = (p, x, y) => p[0] === x && p[1] === y;
for (let y = 0; y < mapa.altura; y += 1) {
  for (let x = 0; x < mapa.largura; x += 1) {
    const cell = document.createElement('span');
    if (igual(mapa.inicio, x, y)) {
      cell.textContent = 'Início';
      cell.className = 'especial';
    } else if (igual(mapa.jardim, x, y)) {
      cell.textContent = 'Jardim';
      cell.className = 'especial';
    } else if (igual(mapa.destino, x, y)) {
      cell.textContent = 'Biblio\u00adteca';
      cell.className = 'especial';
    } else if (mapa.bloqueios.some((pos) => igual(pos, x, y))) {
      cell.textContent = 'Bloq.';
      cell.className = 'bloqueio';
    } else cell.textContent = '·';
    byId('mapa-grade').append(cell);
  }
}
let passos = [];
const renderPassos = () => {
  byId('passos').textContent = passos.length
    ? `Movimentos: ${passos.join(', ')}.`
    : 'Nenhum movimento escolhido.';
};
for (const button of document.querySelectorAll('[data-direcao]'))
  button.addEventListener('click', () => {
    if (passos.length >= 32) {
      byId('mapa-status').textContent = 'Limite de 32 movimentos. Desfaça ou confira o trajeto.';
      return;
    }
    passos.push(button.dataset.direcao);
    byId('mapa-status').textContent = '';
    renderPassos();
  });
byId('desfazer').addEventListener('click', () => {
  passos.pop();
  byId('mapa-status').textContent = '';
  renderPassos();
});
byId('limpar-mapa').addEventListener('click', () => {
  passos = [];
  byId('mapa-status').textContent = '';
  renderPassos();
});
byId('conferir-mapa').addEventListener('click', () => {
  byId('mapa-status').textContent = verificarTrajeto(passos).mensagem;
});
const escolhidas = new Set();
for (let y = 0; y < 4; y += 1)
  for (let x = 0; x < 4; x += 1) {
    const key = `${x},${y}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `Linha ${y + 1}, coluna ${x + 1}`);
    button.setAttribute('aria-pressed', 'false');
    button.textContent = '□';
    button.addEventListener('click', () => {
      if (escolhidas.has(key)) escolhidas.delete(key);
      else if (escolhidas.size < 6) escolhidas.add(key);
      else {
        byId('cubo-status').textContent = 'Escolha até seis quadrados; remova um para trocar.';
        return;
      }
      button.setAttribute('aria-pressed', String(escolhidas.has(key)));
      button.textContent = escolhidas.has(key) ? '■' : '□';
      byId('cubo-contagem').textContent = `${escolhidas.size} de 6 quadrados escolhidos.`;
      byId('cubo-status').textContent = '';
    });
    byId('cubo-grade').append(button);
  }
byId('limpar-cubo').addEventListener('click', () => {
  escolhidas.clear();
  for (const b of byId('cubo-grade').querySelectorAll('button')) {
    b.setAttribute('aria-pressed', 'false');
    b.textContent = '□';
  }
  byId('cubo-contagem').textContent = '0 de 6 quadrados escolhidos.';
  byId('cubo-status').textContent = '';
});
byId('conferir-cubo').addEventListener('click', () => {
  byId('cubo-status').textContent = verificarPlanificacao(
    [...escolhidas].map((key) => key.split(',').map(Number)),
  ).mensagem;
});
byId('dica-bilhete').addEventListener('click', () => {
  byId('bilhete-status').textContent = producaoAberta().mensagem;
});

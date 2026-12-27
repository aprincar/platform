import {
  historia,
  leituras,
  opcoesEmOrdem,
  mapa,
  localizar,
  producaoAberta,
  percorrer,
  instrucoes,
  ladoDaMalha,
  verificarPlanificacao,
  facesOpostas,
} from './atividades.mjs';

const byId = (id) => document.getElementById(id);
const atividade = byId('atividade');
function mostrar(id) {
  atividade.value = id;
  for (const painel of document.querySelectorAll('main > section')) painel.hidden = painel.id !== id;
}
mostrar('historia');
atividade.addEventListener('change', () => mostrar(atividade.value));

let leitura = historia;
const posicoes = new Map();
function montarLeitura() {
  byId('historia-titulo').textContent = leitura.titulo;
  byId('historia-texto').textContent = leitura.texto;
  byId('justificativa').textContent = leitura.justificativa;
  byId('leitura-status').textContent = '';
  byId('perguntas').replaceChildren();
  for (const pergunta of leitura.perguntas) {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = pergunta.pergunta;
    fieldset.append(legend);
    const n = pergunta.opcoes.length;
    const anterior = posicoes.get(pergunta.id);
    const inicio = anterior === undefined ? Math.floor(Math.random() * n) : (anterior + 1) % n;
    posicoes.set(pergunta.id, inicio);
    for (const opcao of opcoesEmOrdem(pergunta, inicio)) {
      const label = document.createElement('label');
      label.className = 'choice';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = pergunta.id;
      input.value = opcao;
      label.append(input, document.createTextNode(opcao));
      fieldset.append(label);
    }
    byId('perguntas').append(fieldset);
  }
}
montarLeitura();
byId('outra-leitura').addEventListener('click', () => {
  leitura = leituras[(leituras.indexOf(leitura) + 1) % leituras.length];
  montarLeitura();
  byId('historia-titulo').focus();
});
byId('leitura-form').addEventListener('change', () => {
  byId('leitura-status').textContent = '';
});
byId('leitura-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const dados = new FormData(event.currentTarget);
  byId('leitura-status').textContent = leitura.perguntas
    .map((pergunta) => `${pergunta.pergunta} ${localizar(pergunta.id, dados.get(pergunta.id)).mensagem}`)
    .join(' ');
});

const ponto = ([x, y]) => y * mapa.largura + x;
const casas = new Map([
  [ponto(mapa.inicio), ['I', 'Início']],
  [ponto(mapa.jardim), ['J', 'Jardim']],
  [ponto(mapa.destino), ['B', 'Biblioteca']],
  ...mapa.bloqueios.map((pos) => [ponto(pos), ['×', 'Bloqueio']]),
]);
const passos = [];
let trajeto = percorrer(passos);
const posicao = () => trajeto.caminho.at(-1);
const grade = byId('mapa-grade');
const coordenadas = (x, y) => `Linha ${y + 1}, coluna ${x + 1}`;
const setas = { ArrowUp: 'norte', ArrowDown: 'sul', ArrowLeft: 'oeste', ArrowRight: 'leste' };
for (let y = 0; y < mapa.altura; y++)
  for (let x = 0; x < mapa.largura; x++) {
    const celula = document.createElement('button');
    celula.type = 'button';
    celula.addEventListener('click', () => {
      const [a, b] = posicao();
      if (Math.abs(x - a) + Math.abs(y - b) !== 1) {
        byId('mapa-status').textContent = 'Escolha uma casa vizinha, acima, abaixo ou ao lado.';
        return;
      }
      andar(x > a ? 'leste' : x < a ? 'oeste' : y > b ? 'sul' : 'norte');
    });
    grade.append(celula);
  }
grade.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(setas, event.key)) return;
  event.preventDefault();
  andar(setas[event.key]);
  grade.children[ponto(posicao())].focus();
});
function renderPassos() {
  trajeto = percorrer(passos);
  const caminho = trajeto.caminho.map(ponto);
  const atual = ponto(posicao());
  for (const [i, botao] of Array.from(grade.children).entries()) {
    const [simbolo, nome] = casas.get(i) ?? ['·', 'Casa livre'];
    const ordem = caminho.lastIndexOf(i);
    const visitada = ordem >= 0;
    botao.classList.toggle('bloqueio', simbolo === '×');
    botao.classList.toggle('especial', casas.has(i) && simbolo !== '×');
    botao.classList.toggle('visitada', visitada);
    if (i === atual) botao.setAttribute('aria-current', 'location');
    else botao.removeAttribute('aria-current');
    const coords = coordenadas(i % mapa.largura, Math.floor(i / mapa.largura));
    botao.setAttribute('aria-label', `${coords}. ${nome}${visitada ? ', visitada' : ''}`);
    botao.textContent = simbolo === '·' && visitada ? String(ordem) : simbolo;
    if (i === atual) {
      const marcador = document.createElement('span');
      marcador.textContent = '●';
      botao.prepend(marcador);
    }
  }
  const lugar = casas.get(atual)?.[1];
  byId('posicao').textContent =
    `${coordenadas(...posicao())}${lugar ? ' · ' + lugar : ''}. ${trajeto.visitouJardim ? 'Jardim visitado.' : ''}`;
  const feitos = passos.slice(0, caminho.length - 1);
  byId('passos').textContent = feitos.length
    ? `Movimentos (${feitos.length}/32) — ${feitos.join(', ')}.`
    : 'Nenhum movimento escolhido.';
  byId('mapa-status').textContent = trajeto.erro ? trajeto.mensagem : '';
  byId('usar-rota').hidden = true;
  byId('desfazer').disabled = !passos.length;
  byId('limpar-mapa').disabled = !passos.length;
  const roteiro = instrucoes(passos);
  byId('rascunho').hidden = !roteiro;
  byId('roteiro').replaceChildren(
    ...(roteiro ?? []).map((texto) => {
      const li = document.createElement('li');
      li.textContent = texto;
      return li;
    }),
  );
  if (byId('genero').value === 'bilhete') limparRevisao();
}
function andar(direcao) {
  // A tentativa bloqueada pode ser desfeita ou substituída por outro movimento.
  if (trajeto.erro) passos.pop();
  if (passos.length >= 32) {
    byId('mapa-status').textContent = 'Limite de 32 movimentos. Desfaça ou confira o trajeto.';
    return;
  }
  passos.push(direcao);
  renderPassos();
}
for (const button of document.querySelectorAll('[data-direcao]'))
  button.addEventListener('click', () => andar(button.dataset.direcao));
byId('desfazer').addEventListener('click', () => {
  passos.pop();
  renderPassos();
});
byId('limpar-mapa').addEventListener('click', () => {
  passos.length = 0;
  renderPassos();
});
byId('conferir-mapa').addEventListener('click', () => {
  byId('mapa-status').textContent = trajeto.mensagem;
  byId('usar-rota').hidden = trajeto.estado !== 'correto';
});
byId('usar-rota').addEventListener('click', () => {
  byId('genero').value = 'bilhete';
  prepararTexto();
  mostrar('bilhete');
  byId('bilhete-titulo').focus();
});
byId('abrir-mapa').addEventListener('click', () => {
  mostrar('mapa');
  grade.children[ponto(posicao())].focus();
});

const escolhidas = new Set();
const letras = (i) => String.fromCharCode(65 + i);
const indices = () => [...escolhidas].sort((a, b) => a - b);
const pontos = () => indices().map((i) => [i % ladoDaMalha, Math.floor(i / ladoDaMalha)]);
function desenharMalha() {
  for (const [i, b] of Array.from(byId('cubo-grade').children).entries()) {
    b.setAttribute('aria-pressed', String(escolhidas.has(i)));
  }
  byId('cubo-contagem').textContent = `${escolhidas.size} de 6 quadrados escolhidos.`;
  byId('cubo-status').textContent = '';
  byId('opostas').hidden = true;
  byId('opostas-status').textContent = '';
}
for (let i = 0; i < ladoDaMalha ** 2; i++) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute(
    'aria-label',
    `${coordenadas(i % ladoDaMalha, Math.floor(i / ladoDaMalha))}. ${letras(i)}`,
  );
  button.textContent = letras(i);
  button.addEventListener('click', () => {
    if (escolhidas.has(i)) escolhidas.delete(i);
    else if (escolhidas.size < 6) escolhidas.add(i);
    else {
      byId('cubo-status').textContent = 'Escolha até seis quadrados. Remova um para trocar.';
      return;
    }
    desenharMalha();
  });
  byId('cubo-grade').append(button);
}
desenharMalha();
byId('limpar-cubo').addEventListener('click', () => {
  escolhidas.clear();
  desenharMalha();
});
byId('conferir-cubo').addEventListener('click', () => {
  const avaliacao = verificarPlanificacao(pontos());
  byId('cubo-status').textContent = avaliacao.mensagem;
  byId('opostas').hidden = avaliacao.estado !== 'correto';
  byId('opostas-status').textContent = '';
  for (const id of ['primeira', 'segunda']) {
    byId(id).replaceChildren(
      new Option('Letra', ''),
      ...indices().map((i, indice) => new Option(letras(i), String(indice))),
    );
  }
});
byId('opostas').addEventListener('change', () => {
  byId('opostas-status').textContent = '';
});
byId('conferir-opostas').addEventListener('click', () => {
  const a = byId('primeira').value,
    b = byId('segunda').value;
  const status = byId('opostas-status');
  if (!a || !b || a === b) {
    status.textContent = 'Escolha duas letras diferentes.';
    return;
  }
  const opostas = facesOpostas(pontos()).some((par) => par.includes(Number(a)) && par.includes(Number(b)));
  const par = letras(indices()[a]) + ' e ' + letras(indices()[b]);
  status.textContent = opostas
    ? par + ' ficam em lados opostos. Que outro par você consegue encontrar?'
    : par + ' ficam vizinhas ao dobrar. Imagine uma delas como chão. Qual face vira o teto?';
});

// A pessoa que lê escolhe a devolutiva. Nunca há coleta de texto nem decisão de domínio.
const revisoes = {
  bilhete: [
    ['ordem', 'Passos', 'Aponte o primeiro passo que gerou dúvida. Incluam a direção e o número de casas.'],
    [
      'lugar',
      'Lugares',
      'Marquem de onde sair, por onde passar e onde parar. Testem as três pistas na maquete.',
    ],
    [
      'claro',
      'Ficou claro',
      'Que informação mais ajudou? Proponham outro caminho e comparem os dois bilhetes.',
    ],
  ],
  conto: [
    [
      'motivo',
      'Motivo',
      'Pergunte por que o objeto era importante. Incluam uma pista no começo da história.',
    ],
    ['final', 'Final', 'Retomem o achado no final. O que mudou depois da descoberta?'],
    [
      'claro',
      'Ficou claro',
      'Conte qual trecho mais chamou sua atenção. Inventem outro final e comparem as versões.',
    ],
  ],
};
function limparRevisao() {
  byId('revisao').hidden = true;
  byId('dica-bilhete').setAttribute('aria-expanded', 'false');
  byId('bilhete-status').textContent = '';
  byId('orientacao').textContent = '';
  byId('parecer').value = '';
}
function prepararTexto() {
  const genero = byId('genero').value;
  byId('instrucoes').hidden = genero !== 'bilhete';
  byId('conto').hidden = genero !== 'conto';
  byId('inicio-conto').textContent =
    `No dia da feira, ${byId('personagem').value} encontrou ${byId('achado').value} no jardim. Então…`;
  byId('parecer').replaceChildren(
    new Option('Escolha', ''),
    ...revisoes[genero].map(([id, titulo]) => new Option(titulo, id)),
  );
  limparRevisao();
}
byId('bilhete-texto').textContent = historia.producao;
for (const id of ['genero', 'personagem', 'achado']) byId(id).addEventListener('change', prepararTexto);
byId('dica-bilhete').addEventListener('click', () => {
  if (!byId('revisao').hidden) return limparRevisao();
  byId('revisao').hidden = false;
  byId('dica-bilhete').setAttribute('aria-expanded', 'true');
  byId('bilhete-status').textContent =
    byId('genero').value === 'bilhete'
      ? producaoAberta().mensagem
      : 'Peça a uma pessoa que reconte a história e explique como o achado mudou o final.';
});
byId('parecer').addEventListener('change', () => {
  const escolha = revisoes[byId('genero').value].find(([id]) => id === byId('parecer').value);
  byId('orientacao').textContent = escolha?.[2] ?? '';
});
prepararTexto();
renderPassos();

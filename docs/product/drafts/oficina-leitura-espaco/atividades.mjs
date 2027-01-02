// Rascunho interno: dados fictícios, sem integração ao App ou avaliação de textos abertos.
export const historia = Object.freeze({
  titulo: 'O mapa da feira de invenções',
  texto:
    'Na escola imaginária Vila do Vento, Lia deixou um bilhete: “O caderno azul está na biblioteca. Para chegar lá, passe pelo jardim.” No pátio, Ravi encontrou uma caixa vazia e decidiu usá-la como maquete. A feira acontecerá na sexta-feira.',
  perguntas: [
    { id: 'objeto', pergunta: 'Onde está o caderno azul?', opcoes: ['biblioteca', 'pátio', 'jardim'] },
    { id: 'dia', pergunta: 'Em que dia será a feira?', opcoes: ['segunda-feira', 'sexta-feira', 'domingo'] },
  ],
  justificativa: 'Como a caixa vazia pode ajudar Ravi na feira? Que trecho apoia sua ideia?',
  producao:
    'Escreva um bilhete com instruções para outra pessoa encontrar um objeto imaginário. Explique como conferir se as instruções são claras.',
});

export const leituras = Object.freeze([
  historia,
  {
    titulo: 'Uma ponte para o vento',
    texto:
      'Na quinta-feira, Ravi levou uma maquete da escola ao pátio. Uma rajada derrubou a ponte de papel. Lia dobrou a folha como uma sanfona e apoiou as pontas em duas caixas. A nova ponte segurou até o caderno azul.',
    perguntas: [
      {
        id: 'material',
        pergunta: 'De que era feita a primeira ponte?',
        opcoes: ['madeira', 'papel', 'metal'],
      },
      {
        id: 'apoio',
        pergunta: 'Onde Lia apoiou as pontas?',
        opcoes: ['duas caixas', 'dois livros', 'dois bancos'],
      },
    ],
    justificativa: 'Como sabemos que a nova ponte resistiu a um peso? Qual frase dá essa pista?',
  },
]);

// Uma nova apresentação pode mudar a posição da resposta sem alterar o texto original.
export function opcoesEmOrdem(pergunta, inicio) {
  return [...pergunta.opcoes.slice(inicio), ...pergunta.opcoes.slice(0, inicio)];
}

// Coordenadas: x cresce para leste; y cresce para sul. A parada precisa ser visitada.
export const mapa = Object.freeze({
  largura: 4,
  altura: 4,
  inicio: [0, 3],
  parada: [1, 2],
  destino: [3, 0],
  bloqueios: [
    [0, 1],
    [2, 1],
  ],
  nomes: { inicio: 'início', parada: 'jardim', destino: 'biblioteca' },
  frases: { pela: 'pelo jardim', no: 'na biblioteca', ao: 'à biblioteca' },
});
const respostas = { objeto: 'biblioteca', dia: 'sexta-feira', material: 'papel', apoio: 'duas caixas' };
const movimentos = { norte: [0, -1], sul: [0, 1], leste: [1, 0], oeste: [-1, 0] };
const igual = (a, b) => a[0] === b[0] && a[1] === b[1];
const resultado = (estado, mensagem) => ({ estado, mensagem });

export function localizar(id, escolha) {
  const pergunta = leituras.flatMap((leitura) => leitura.perguntas).find((item) => item.id === id);
  if (!pergunta || typeof escolha !== 'string' || !pergunta.opcoes.includes(escolha))
    return resultado('inconclusivo', 'Escolha uma das opções desta pergunta.');
  return escolha === respostas[id]
    ? resultado('correto', 'A informação aparece no texto.')
    : resultado('rever', 'Releia o trecho que fala sobre essa pergunta e compare as opções.');
}

// Texto livre exige leitura humana: não é classificado, persistido nem devolvido.
export function producaoAberta() {
  return resultado('inconclusivo', 'Peça a uma pessoa para ler suas instruções e verificar se estão claras.');
}

// O mapa e a conferência usam exatamente o mesmo caminho, inclusive ao desfazer.
export function percorrer(passos, planta = mapa) {
  const caminho = [[...planta.inicio]];
  const { pela, no, ao } = planta.frases;
  let visitouParada = false;
  const resumo = (estado, mensagem, erro = null) => ({ estado, mensagem, caminho, visitouParada, erro });
  if (
    !Array.isArray(passos) ||
    !passos.length ||
    passos.length > 32 ||
    Array.from(passos).some((p) => typeof p !== 'string' || !Object.hasOwn(movimentos, p))
  )
    return resumo('inconclusivo', 'Informe uma sequência de movimentos do mapa.');
  for (const passo of passos) {
    const [x, y] = caminho.at(-1);
    const [dx, dy] = movimentos[passo];
    const proxima = [x + dx, y + dy];
    const fora =
      proxima[0] < 0 || proxima[0] >= planta.largura || proxima[1] < 0 || proxima[1] >= planta.altura;
    if (fora || planta.bloqueios.some((b) => igual(b, proxima))) {
      const motivo = fora ? 'fica fora do mapa' : 'está em um local bloqueado';
      return resumo('rever', `O passo ${caminho.length} ${motivo}. Escolha outra direção.`, caminho.length);
    }
    caminho.push(proxima);
    if (igual(proxima, planta.parada)) visitouParada = true;
  }
  if (!visitouParada) return resumo('rever', `O caminho precisa passar ${pela} antes de terminar ${no}.`);
  if (!igual(caminho.at(-1), planta.destino))
    return resumo('rever', `Você passou ${pela}. Ainda falta chegar ${ao}.`);
  return resumo('correto', `O trajeto passa ${pela} e chega ${ao}.`);
}

export function verificarTrajeto(passos) {
  const { estado, mensagem } = percorrer(passos);
  return resultado(estado, mensagem);
}

// Agrupa somente movimentos consecutivos. A escolha do caminho é de quem escreve.
export function instrucoes(passos, planta = mapa) {
  if (percorrer(passos, planta).estado !== 'correto') return null;
  const trechos = [];
  for (const direcao of passos) {
    const anterior = trechos.at(-1);
    if (anterior?.direcao === direcao) anterior.casas++;
    else trechos.push({ direcao, casas: 1 });
  }
  return trechos.map(
    ({ direcao, casas }) => `Vá ${casas} ${casas === 1 ? 'casa' : 'casas'} para o ${direcao}.`,
  );
}

export const ladoDaMalha = 5;

const neg = (v) => v.map((n) => -n);
const mesmaOrientacao = (a, b) => ['r', 'd', 'n'].every((k) => a[k].every((v, i) => v === b[k][i]));
function dobrar(o, dx, dy) {
  if (dx === 1) return { r: neg(o.n), d: o.d, n: o.r };
  if (dx === -1) return { r: o.n, d: o.d, n: neg(o.r) };
  if (dy === 1) return { r: o.r, d: neg(o.n), n: o.d };
  return { r: o.r, d: o.n, n: neg(o.d) };
}

// Verifica se seis quadrados de uma grade formam uma planificação do cubo.
// Não avalia construções físicas ou a explicação aberta da criança.
function dobrarMalha(celulas) {
  if (
    !Array.isArray(celulas) ||
    celulas.length !== 6 ||
    Array.from(celulas).some(
      (c) =>
        !Array.isArray(c) ||
        c.length !== 2 ||
        Array.from(c).some((v) => !Number.isSafeInteger(v) || Math.abs(v) > 100),
    )
  )
    return resultado('inconclusivo', 'Informe seis posições inteiras da malha.');
  const chaves = celulas.map(([x, y]) => `${x},${y}`);
  if (new Set(chaves).size !== 6)
    return resultado('inconclusivo', 'Cada quadrado precisa ocupar uma posição diferente.');
  const celulasPorChave = new Map(chaves.map((k, i) => [k, celulas[i]]));
  const orientacoes = new Map([[chaves[0], { r: [1, 0, 0], d: [0, 1, 0], n: [0, 0, 1] }]]);
  const fila = [chaves[0]];
  for (let i = 0; i < fila.length; i++) {
    const chave = fila[i],
      [x, y] = celulasPorChave.get(chave),
      orientacao = orientacoes.get(chave);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const vizinha = `${x + dx},${y + dy}`;
      if (!celulasPorChave.has(vizinha)) continue;
      const nova = dobrar(orientacao, dx, dy),
        anterior = orientacoes.get(vizinha);
      if (anterior && !mesmaOrientacao(anterior, nova))
        return resultado('rever', 'Algumas faces se sobrepõem ao dobrar.');
      if (!anterior) {
        orientacoes.set(vizinha, nova);
        fila.push(vizinha);
      }
    }
  }
  if (orientacoes.size !== 6) return resultado('rever', 'Os quadrados precisam estar ligados pelas bordas.');
  const normais = chaves.map((chave) => orientacoes.get(chave).n);
  const indices = new Map(normais.map((n, i) => [n.join(','), i]));
  if (indices.size !== 6) return resultado('rever', 'Algumas faces ocupariam o mesmo lado do cubo.');
  // Vetores normais de faces opostas têm sentidos contrários.
  const pares = normais.map((n, i) => [i, indices.get(neg(n).join(','))]).filter(([i, j]) => i < j);
  return { ...resultado('correto', 'A malha pode formar as seis faces de um cubo.'), pares };
}

export function verificarPlanificacao(celulas) {
  const { estado, mensagem } = dobrarMalha(celulas);
  return resultado(estado, mensagem);
}

export function facesOpostas(celulas) {
  return dobrarMalha(celulas).pares ?? [];
}

// Rascunho interno: dados fictícios, sem integração ao App ou avaliação de textos abertos.
export const historia = Object.freeze({
  titulo: 'O mapa da feira de invenções',
  texto:
    'Na escola imaginária Vila do Vento, Lia deixou um bilhete: “O caderno azul está na biblioteca. Para chegar lá, passe pelo jardim.” No pátio, Ravi encontrou uma caixa vazia e decidiu usá-la como maquete. A feira acontecerá na sexta-feira.',
  perguntas: [
    { id: 'objeto', pergunta: 'Onde está o caderno azul?', opcoes: ['biblioteca', 'pátio', 'jardim'] },
    { id: 'dia', pergunta: 'Em que dia será a feira?', opcoes: ['segunda-feira', 'sexta-feira', 'domingo'] },
  ],
  producao:
    'Escreva um bilhete com instruções para outra pessoa encontrar um objeto imaginário. Explique como conferir se as instruções são claras.',
});

// Coordenadas: x cresce para leste; y cresce para sul. O jardim precisa ser visitado.
export const mapa = Object.freeze({
  largura: 4,
  altura: 4,
  inicio: [0, 3],
  jardim: [1, 2],
  destino: [3, 0],
  bloqueios: [
    [0, 1],
    [2, 1],
  ],
});
const respostas = { objeto: 'biblioteca', dia: 'sexta-feira' };
const movimentos = { norte: [0, -1], sul: [0, 1], leste: [1, 0], oeste: [-1, 0] };
const igual = (a, b) => a[0] === b[0] && a[1] === b[1];
const resultado = (estado, mensagem) => ({ estado, mensagem });

export function localizar(id, escolha) {
  const pergunta = historia.perguntas.find((item) => item.id === id);
  if (!pergunta || typeof escolha !== 'string' || !pergunta.opcoes.includes(escolha))
    return resultado('inconclusivo', 'Escolha uma das opções desta pergunta.');
  return escolha === respostas[id]
    ? resultado('correto', 'A informação aparece no texto.')
    : resultado('rever', 'Releia o bilhete ou a última frase e tente novamente.');
}

// Texto livre exige leitura humana: não é classificado, persistido nem devolvido.
export function producaoAberta() {
  return resultado('inconclusivo', 'Peça a uma pessoa para ler suas instruções e verificar se estão claras.');
}

export function verificarTrajeto(passos) {
  if (
    !Array.isArray(passos) ||
    passos.length === 0 ||
    passos.length > 32 ||
    passos.some((p) => !Object.hasOwn(movimentos, p))
  )
    return resultado('inconclusivo', 'Informe uma sequência de movimentos do mapa.');
  let pos = [...mapa.inicio];
  let visitouJardim = false;
  for (const passo of passos) {
    const [dx, dy] = movimentos[passo];
    const proxima = [pos[0] + dx, pos[1] + dy];
    if (
      proxima[0] < 0 ||
      proxima[0] >= mapa.largura ||
      proxima[1] < 0 ||
      proxima[1] >= mapa.altura ||
      mapa.bloqueios.some((b) => igual(b, proxima))
    )
      return resultado('rever', 'Há um movimento para fora do mapa ou para um local bloqueado.');
    pos = proxima;
    if (igual(pos, mapa.jardim)) visitouJardim = true;
  }
  if (!igual(pos, mapa.destino) || !visitouJardim)
    return resultado('rever', 'Confira se o trajeto passa pelo jardim e termina na biblioteca.');
  return resultado('correto', 'O trajeto passa pelo jardim e chega à biblioteca.');
}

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
export function verificarPlanificacao(celulas) {
  if (
    !Array.isArray(celulas) ||
    celulas.length !== 6 ||
    celulas.some(
      (c) =>
        !Array.isArray(c) || c.length !== 2 || c.some((v) => !Number.isSafeInteger(v) || Math.abs(v) > 100),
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
  const faces = new Set([...orientacoes.values()].map((o) => o.n.join(',')));
  return faces.size === 6
    ? resultado('correto', 'A malha pode formar as seis faces de um cubo.')
    : resultado('rever', 'Algumas faces ocupariam o mesmo lado do cubo.');
}

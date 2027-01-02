export const GAME_INSTRUCTIONS: Readonly<Record<string, string>> = {
  'aprincar.counting-animals':
    'Conte os bichos. Depois, toque no número que mostra quantos bichos você contou.',
  'aprincar.fruit-basket':
    'Toque ou arraste as frutas para a cesta. Nas próximas fases, junte ou retire frutas conforme o desafio. Depois, confira.',
  'aprincar.block-tower': 'Veja quantos blocos o jogo pede. Monte a torre com essa quantidade e confira.',
  'aprincar.color-match': 'Leve a peça até a mesma cor. Para combinar formas, ative Formas.',
  'aprincar.pattern-play': 'Complete o lugar vazio ou crie um grupo de peças e repita na mesma ordem.',
  'aprincar.letter-hunt': 'Veja a letra pedida. Encontre a mesma letra entre as opções.',
  'aprincar.write-a': 'Observe a letra e desenhe por cima do guia. Experimente com calma.',
  'aprincar.paint-free': 'Escolha uma cor e desenhe do seu jeito. Você pode experimentar outras cores.',
  'aprincar.memory-animals':
    'Vire duas cartas. Tente encontrar os pares iguais e lembre onde cada bicho aparece.',
  'aprincar.space-shapes-3d': 'Arraste para girar as formas. Toque na forma que o jogo pede.',
  'aprincar.prewriting-trails': 'Siga os caminhos com o dedo, do começo até o fim.',
  'aprincar.print-letters': 'Siga o guia e trace a letra de forma com calma.',
  'aprincar.cursive-letters': 'Acompanhe o caminho da letra cursiva com um movimento contínuo.',
  'aprincar.letter-sound-explorer':
    'Escolha uma família de sílabas. Toque nas letras e nos sons para explorar.',
  'aprincar.syllable-listening': 'Toque em ouvir som. Escute até o fim e escolha a sílaba que ouviu.',
  'aprincar.word-builder': 'Observe a figura e a palavra. Escolha as sílabas em ordem e confira.',
  'aprincar.math-workshop':
    'Escolha uma situação e um caminho para resolver. Preencha os números e confira. Depois, compare com outro caminho.',
  'aprincar.math-lab':
    'Escolha um tema e um nível. Preencha os passos do método e confira. Depois, compare com o outro método.',
  'aprincar.reading-workshop':
    'Escolha uma atividade. Leia, responda e toque na frase que mostra isso. Nos mapas, use as setas.',
  'aprincar.reading-lab':
    'Escolha um tema e um nível. Leia as fontes, marque uma resposta e confira. Depois, explique a alguém.',
  'aprincar.guided-painting':
    'Observe a pista de cada desenho. Escolha a tinta ou o símbolo igual e toque na região.',
};

// Use only voices explicitly marked as local. Never send child information
// or instructions to an external speech service.
export function speakLocalInstruction(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const speech = window.speechSynthesis;
  const voice = speech
    .getVoices()
    .find(
      (candidate) =>
        candidate.localService === true && candidate.lang.toLowerCase().replaceAll('_', '-') === 'pt-br',
    );
  if (!voice) return false;
  speech.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.85;
  speech.speak(utterance);
  return true;
}

export function stopLocalInstruction() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

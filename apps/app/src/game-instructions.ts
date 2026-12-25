export const GAME_INSTRUCTIONS: Readonly<Record<string, string>> = {
  'aprincar.counting-animals':
    'Conte os bichos. Depois, toque no número que mostra quantos bichos você contou.',
  'aprincar.fruit-basket':
    'Toque ou arraste as frutas para a cesta. Nas próximas fases, junte ou retire frutas conforme o desafio. Depois, confira.',
  'aprincar.block-tower': 'Veja quantos blocos o jogo pede. Monte a torre com essa quantidade e confira.',
  'aprincar.color-match': 'Observe as cores. Leve cada peça até o lugar que tem a mesma cor.',
  'aprincar.pattern-play': 'Observe as peças da sequência. Escolha a peça que vem depois.',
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
  'aprincar.guided-painting': 'Observe as cores e os símbolos. Escolha a tinta e pinte a região indicada.',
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

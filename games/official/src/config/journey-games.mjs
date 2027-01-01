// Activities for journeys that are still under review. Nothing here reaches the
// catalog until content/journey-releases/<slug>.json approves the exact artifact.
export const journeyGames = [
  {
    slug: 'math-workshop',
    name: 'Oficina de Matemática',
    description: 'Resolva situações com números, medidas e padrões por mais de um caminho.',
    objective: 'Comparar estratégias e explicar como cada uma chega ao resultado.',
    version: '1.0.0',
    ages: [8, 10],
    skillId: 'math.problem-solving.two-step',
    secondarySkills: [
      'math.multiplication.groups',
      'math.division.equal-sharing',
      'math.patterns.constant-step',
      'math.counting.combinations',
      'math.fractions.number-line',
      'math.decimals.measurement',
      'math.percentages.benchmark',
      'math.equality.missing-value',
    ],
    interests: ['numbers', 'puzzles'],
    playType: 'practice',
    permissions: ['storage'],
    experience: {
      fantasy: 'Oficina de desafios',
      mechanic: 'strategy-comparison',
      interaction: 'type',
      progression: { maxLevel: 1, adaptive: false },
      learningSignals: ['strategySteps', 'attempts', 'result'],
    },
    template: 'src/journeys/math-workshop.html',
    entry: 'src/journeys/math-workshop.js',
  },
].map((item) => ({ ...item, id: 'aprincar.' + item.slug }));

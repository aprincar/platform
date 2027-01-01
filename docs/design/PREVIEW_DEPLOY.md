# Prévia approved-v5 encerrada

A prévia do redesenho (`98fab1890a9a256dccbcd8431ca8a1150473c850`, branch `feat/approved-ui-1to1`) não é mais publicada em `/platform/preview/approved-ui/`.

O visual aprovado já está no App. A prévia era um App antigo servido na mesma origem da produção e, por isso, abria o mesmo banco local. As telas dela não conhecem as regras atuais: a página de ajustes, por exemplo, removia o PIN dos responsáveis.

O próximo deploy de `main` retira a prévia do ar, porque o GitHub Pages substitui o site inteiro. Uma prévia futura precisa de outra origem.

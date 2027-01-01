# Versão de testes

A branch `testes` contém a versão candidata, que hoje é a 0.2: partida em mapa sorteado, desenvolvida em `versao-0.2`. A 0.1, de mapa fixo, continua na página oficial e na marca `v0.1`. Para atualizar a prévia, integre nela apenas as mudanças que serão testadas. Leve as mudanças de jogo aprovadas à `integration` pela branch de desenvolvimento original. Mantenha este fluxo separado da promoção para a `main`.

Cada push em `testes` valida o rig e o pacote web, roda a simulação e joga uma fenda inteira no Chrome sem tela, com um robô no lugar do jogador. Um erro de shader ou de página impede a publicação, e uma fenda que o robô não consiga terminar também. O fluxo também recusa qualquer diferença nos arquivos de arte em relação ao commit que entregou a arte em teste. Quem muda a arte de propósito atualiza essa referência em `testes.yml` num commit separado. As imagens ficam no artefato `Chrome` da execução. O workflow monta um único site com dois caminhos.

- A [versão oficial](https://jperpetuo.github.io/cinderfall-bastion/) vem da pasta `docs` de `main`. A página inicial precisa bater com a que está no ar.
- A [prévia](https://jperpetuo.github.io/cinderfall-bastion/testes/) usa a cópia verificada de `work/site`, com a mesma física da oficial. Confira o [commit publicado](https://jperpetuo.github.io/cinderfall-bastion/testes/versao.txt) se o navegador exibir uma versão antiga.

No ambiente `github-pages`, autorize somente as branches que podem publicar, incluindo `main` e `testes`. A origem da publicação oficial continua em `main /docs`. O site é público. Os dois caminhos compartilham as preferências locais do navegador.

Uma publicação posterior feita diretamente pela `main` substitui o site completo. Nesse caso, execute novamente o fluxo de testes sobre a versão atual da branch para repor a prévia. O fluxo verifica as duas revisões antes de publicar e recusa uma compilação antiga.

## Simulação

`npm test` roda tudo em sequência. Para dividir o trabalho, abra as cinco partes ao mesmo tempo: `node simulation-test.cjs --part=runs`, `doors`, `map`, `foes` e `rest`. A parte `doors` leva inimigos por todas as portas de um mapa, nos dois sentidos. A primeira joga partidas completas em quatro mapas. A segunda confere os mapas, as melhorias, as rampas e a colisão. A terceira cuida dos inimigos e a última do restante.

`node tools/maze-check.mjs` confere o gerador do mapa e também faz parte do `npm test`: as portas de cada sala precisam se ligar e cada fase de 40 sorteios precisa ter caminho da chegada ao coração. Dois números mudam o intervalo de sorteios. Rode depois de mexer em `suites.js` ou `maze.js`.

`node tools/arcade-view.cjs --gpu` faz no computador o mesmo teste de Chrome do GitHub, usando a placa de vídeo. `--map=7` repete o mapa 7 e `--plain` desliga o WebGPU, como num computador mais antigo. Se a placa recusar um desenho, a mensagem diz a peça, o material e o destino.

## Comparação do Rapier nos fragmentos

A 0.2 é publicada sem o Rapier, e o workflow não o testa mais. O build padrão continua em `work/site` com a física original. `npm run test:rapier` produz `work/rapier` com Rapier 0.19.3 e testa a simulação completa. O comando `node tools/check-fragment-pages.cjs` compara os dois jogos web, confere os pacotes de arte e verifica que `--pages` rejeita `--rapier`. O código de produção, os personagens, o dano das explosões e o controle do jogador não dependem do Rapier.

Antes de voltar a usá-lo, confira o tempo por quadro em `npm run bench:fragments` e a transferência em `node tools/startup.cjs work/site` e `node tools/startup.cjs work/rapier`. Compare no mesmo computador, um comando de cada vez.

Em jogo, atire na lateral e na tampa de um tanque perto da parede e da rampa. Observe se os pedaços giram, colidem, param e desaparecem sem atravessar o piso. Reinicie com peças no ar. Verifique o impacto no controle e na fluidez em explosões simultâneas.

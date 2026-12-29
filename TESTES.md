# Versão de testes

A branch `testes` contém a versão candidata. A primeira revisão parte de `codex/reaper-motion` em `adb17a7`. Para atualizar a prévia, integre nela apenas as mudanças que serão testadas. Leve as mudanças de jogo aprovadas à `integration` pela branch de desenvolvimento original. Mantenha este fluxo separado da promoção para a `main`.

Cada push em `testes` valida o rig e os dois pacotes web, roda a simulação normal e a com Rapier, mede o custo dos fragmentos e abre o build com Rapier no Chrome sem tela. Um erro de shader ou de página impede a publicação. O fluxo também recusa qualquer diferença nos arquivos de arte em relação ao commit que entregou a arte em teste. Quem muda a arte de propósito atualiza essa referência em `testes.yml` num commit separado. As duas imagens ficam no artefato `Chrome` da execução. O workflow monta um único site com dois caminhos.

- A [versão oficial](https://jperpetuo.github.io/cinderfall-bastion/) vem da pasta `docs` de `main`. A página inicial precisa bater com a que está no ar.
- A [prévia](https://jperpetuo.github.io/cinderfall-bastion/testes/) usa a cópia verificada de `work/rapier` quando esta alteração chegar à branch `testes`. Confira o [commit publicado](https://jperpetuo.github.io/cinderfall-bastion/testes/versao.txt) se o navegador exibir uma versão antiga.

No ambiente `github-pages`, autorize somente as branches que podem publicar, incluindo `main` e `testes`. A origem da publicação oficial continua em `main /docs`. O site é público. Os dois caminhos compartilham as preferências locais do navegador.

Uma publicação posterior feita diretamente pela `main` substitui o site completo. Nesse caso, execute novamente o fluxo de testes sobre a versão atual da branch para repor a prévia. O fluxo verifica as duas revisões antes de publicar e recusa uma compilação antiga.

## Comparação do Rapier nos fragmentos

O build padrão continua em `work/site` com a física original. `npm run test:rapier` produz `work/rapier` com Rapier 0.19.3 e testa a simulação completa. O comando `node tools/check-fragment-pages.cjs` compara os dois jogos web, confere os pacotes de arte e verifica que `--pages` rejeita `--rapier`. O código de produção, os personagens, o dano das explosões e o controle do jogador não dependem do Rapier.

O push em `codex/rapier-testes` prepara a mesma estrutura e mede a abertura no Chrome sem acionar o deploy. Antes da promoção, confira o tempo por quadro em `npm run bench:fragments` e a transferência em `node tools/startup.cjs work/site` e `node tools/startup.cjs work/rapier`. Compare no mesmo computador, um comando de cada vez.

Em jogo, atire na lateral e na tampa de um tanque perto da parede e da rampa. Observe se os pedaços giram, colidem, param e desaparecem sem atravessar o piso. Reinicie com peças no ar. Verifique o impacto no controle e na fluidez em explosões simultâneas.

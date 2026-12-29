# Versão de testes

A branch `testes` contém a versão candidata. A primeira revisão parte de `codex/reaper-motion` em `adb17a7`. Para atualizar a prévia, integre nela apenas as mudanças que serão testadas. Leve as mudanças de jogo aprovadas à `integration` pela branch de desenvolvimento original. Mantenha este fluxo separado da promoção para a `main`.

Cada push em `testes` roda a validação do rig, da simulação e do pacote web. O workflow monta um único site com dois caminhos.

- A [versão oficial](https://jperpetuo.github.io/cinderfall-bastion/) vem da pasta `docs` de `main`. A página inicial precisa bater com a que está no ar.
- A [prévia](https://jperpetuo.github.io/cinderfall-bastion/testes/) vem do build atual de `testes`. Confira o [commit publicado](https://jperpetuo.github.io/cinderfall-bastion/testes/versao.txt) se o navegador exibir uma versão antiga.

No ambiente `github-pages`, autorize somente as branches que podem publicar, incluindo `main` e `testes`. A origem da publicação oficial continua em `main /docs`. O site é público. Os dois caminhos compartilham as preferências locais do navegador.

Uma publicação posterior feita diretamente pela `main` substitui o site completo. Nesse caso, execute novamente o fluxo de testes sobre a versão atual da branch para repor a prévia. O fluxo verifica as duas revisões antes de publicar e recusa uma compilação antiga.

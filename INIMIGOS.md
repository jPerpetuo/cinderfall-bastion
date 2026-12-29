# Inimigos · próxima rodada

Feedback de quem joga, registrado em 29/12/2026 sobre a versão `fedadda` da branch `testes`. Nada aqui foi aplicado. O ambiente escuro foi aprovado na mesma conversa ("está impecável") e serve de régua: os inimigos precisam parecer do mesmo jogo que o cenário.

## O que foi dito

| Tema | Feedback | Onde fica hoje |
| --- | --- | --- |
| Aparência | Ainda um pouco cartunescos perto do cenário, que está ficando fotorrealista. Pede remodelagem. | `bestiary.py` (Reaper, Seer, Warden), `beasts.js` (Hound, Weaver), `fiends.js` e `hide.js` (pele) |
| Animação | Ainda travada. A do Reaper está um pouco melhor. Os outros usam animações muito antigas. | Reaper: clipes em `animation/` e `reaper.js`. Seer e Warden: poses calculadas em `fiends.js`. Hound e Weaver: poses calculadas em `beasts.js` |
| Física no corpo | Talvez falte física nos rigs: peso, cauda, tecido solto, reação ao impacto, queda. | `collapse` em `fiends.js`, molas dos clipes do Reaper, `fall` em `beasts.js` |
| Salto que marca o chão | Muito cartunesco, com cara de arcade. | Anel e crista `quake` em `battle.js`, avisos de `groundEffects` em `tactics.js` |
| Projéteis | Muito coloridos, com azul e roxo que destoam de um lugar tão escuro. | `orb`, `arc` e `boltFinish` em `effects.js` |
| Partículas | Faltam partículas em geral. Os efeitos dos personagens ainda são simples. | `burst`, `explode` e `arrive` em `effects.js`, fragmentos em `storm.js` |

## Restrições que continuam valendo

- Terror e gore, nada cartunesco. Doom só como referência.
- O Reaper continua um demônio vivo, com pouco metal, chifres naturais e sem chaminé. A lâmina se chama garra.
- O jogador precisa reconhecer cada ataque no escuro. Trocar a cor de um projétil ou de um aviso pede outro sinal no lugar: brilho, forma, som ou luz no chão.
- Ossos, pivôs, tempos de ataque e pontos fracos são contrato com o combate. Veja o [contrato](ASSET_CONTRACT.md).
- O custo conta. Em 1080p High a versão `fedadda` caiu de cerca de 200 para 140 FPS na máquina de quem joga, e agora o jogo também mira celular. Toda melhoria precisa de uma versão leve.

## Ordem sugerida

1. Efeitos: projéteis, salto e partículas. Mudam muito a sensação e não mexem no rig.
2. Animação do Warden, da Seer, do Hound e da Weaver no formato de clipes que o Reaper já usa.
3. Molas e peso: cauda, garras, vísceras, reação ao tiro e queda.
4. Remodelagem por espécie, comparando sempre dentro do cenário escuro e não em fundo neutro.

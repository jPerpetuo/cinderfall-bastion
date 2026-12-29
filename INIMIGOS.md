# Inimigos · próxima rodada

Feedback de quem joga, registrado em 29/12/2026 sobre a versão `fedadda` da branch `testes`. A coluna "Onde fica hoje" descreve aquela versão. O que já mudou está em [Estado](#estado). O ambiente escuro foi aprovado na mesma conversa ("está impecável") e serve de régua: os inimigos precisam parecer do mesmo jogo que o cenário.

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

## Decisões de 29/12/2026

| Tema | Decisão |
| --- | --- |
| Weaver | É a que mais agradou. Mantém o desenho. Faltam animações de aranha: usar todas as patas para controlar o corpo. O salto hoje é só a pose parada subindo na vertical. |
| Seer | Retrabalho simples, sem refazer tudo. |
| Warden | É o pior. Refazer: monstro grande, bem gore, mistura de carne com metal, com uma arma no lugar de um dos braços. Quem joga vai mandar imagens de referência. Servem de ponto de partida, sem copiar. |
| Onda do Warden | Vira uma onda de fogo com presença. Ela já não acerta quem está atrás de um objeto, mas o efeito atravessa o objeto e parece que vai acertar. O fogo precisa parar onde o dano para. |
| Reação ao tiro | Os inimigos sangram mais e mostram que receberam o dano. Hoje parece tiro em parede de metal, sem impacto. |
| Tiros | Brasa e sangue nos inimigos. Branco elétrico pálido na arma de raio, no lugar do azul. |
| Gancho | Desligado por enquanto. |

## Estado

| Etapa | Situação |
| --- | --- |
| 1. Gancho e visor de celular | Na `testes` desde `a3cceb4`. |
| 2. Sons e efeitos gerais | Pronta para teste de quem joga. |
| 3. Inimigos, um por vez | A fazer. Cada um passa por prévia antes de publicar. |

O que a etapa 2 deixou pronto para os próximos inimigos:

- `fx.bleed` recebe ponto, direção e dano. O sangue sai por trás do alvo, respinga de volta e `spatter` mancha o que estiver atrás.
- `rock` e `sway`, em `battle.js`, inclinam o corpo inteiro em volta dos pés a cada acerto. Um modelo novo ganha isso sem trabalho extra, desde que o pivô continue no chão.
- `vessels.scatter(ponto, 'metal' | 'stone' | 'flesh', quantidade, direção, força)` joga destroços soltos. No build com Rapier eles são corpos rígidos. No build comum usam um passo balístico simples.
- `fx.wave` desenha a onda de fogo do Warden. O dano exige fogo aceso naquele ponto e linha livre até quem joga.
- Efeitos sorteiam com `fx.roll()`. Assim uma partícula nova não muda o resultado de uma luta nos testes.

## Ordem combinada

1. Gancho desligado e visor de celular novo.
2. Sons e efeitos gerais: explosão, arma de raio, tiros, sangue, onda de fogo, chão rachando e Rapier nos estilhaços.
3. Um inimigo por vez, do modelo à queda, com prévia no cenário escuro antes de publicar: Hound, Weaver, Seer, Warden e um acabamento no Reaper.

Cada etapa vai para a `testes`. A `main` só recebe o que quem joga aprovar, uma coisa de cada vez.

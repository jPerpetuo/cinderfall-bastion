# Inimigos · próxima rodada

Feedback de quem joga, registrado em 29/12/2026 sobre a versão `fedadda` da branch `testes`. A coluna "Onde fica hoje" descreve aquela versão. O que já mudou está em [Estado](#estado). O ambiente escuro foi aprovado na mesma conversa ("está impecável") e serve de régua: os inimigos precisam parecer do mesmo jogo que o cenário.

## O que foi dito

| Tema | Feedback | Onde fica hoje |
| --- | --- | --- |
| Aparência | Ainda um pouco cartunescos perto do cenário, que está ficando fotorrealista. Pede remodelagem. | `bestiary.py` (Reaper, Seer, Warden), `beasts.js` (Hound, Weaver), `fiends.js` e `hide.js` (pele) |
| Animação | Ainda travada. A do Reaper está um pouco melhor. Os outros usam animações muito antigas. | Reaper: clipes em `animation/` e `reaper.js`. Seer: poses calculadas em `fiends.js`. Warden: clipes desde a etapa 7. Hound e Weaver: poses calculadas em `beasts.js` |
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

### Depois de jogar a etapa 2

| Tema | Decisão |
| --- | --- |
| Sons, explosão, onda de fogo, arma branca | Aprovados por enquanto. |
| Sangue | Ainda parece uma bolha. Trocar por espirros finos e gotas, com mais gore. |
| Golpe no chão | O círculo e a rachadura desenhada por cima do piso ficaram artificiais. O aviso vira uma névoa sutil, sem contorno. O piso quebra de verdade e se refaz depois de alguns segundos. |
| Reaper | Ao fincar a garra, espinhos crescem do chão, ficam ali por um tempo e machucam quem encostar. |
| Tiro de quem joga | Precisa sair da ponta da arma. |
| Projéteis dos inimigos | Hoje todos jogam uma bola que só muda de cor. Cada um precisa de um ataque que faça sentido sair daquele bicho. |
| Weaver | Cospe um líquido venenoso que causa dano ao longo do tempo. |

### Referências do Warden

Quem joga mandou três monstros de vários ângulos e disse que as ideias podem ser misturadas. Servem de vocabulário, sem copiar nenhum deles.

- Grande, forte e pesado. Demoníaco, com pernas e cascos de bode.
- Terror com tecnologia velha. Sem cyberpunk, com pouca cor e pouca luz própria.
- Pele grossa e machucada. O corpo mostra que já apanhou em muitas batalhas e continua vivo, e é isso que intimida.
Ajustes pedidos depois da primeira prévia, em 29/12/2026:

- Mais alto e musculoso, sem gordura. A primeira versão parecia um bode gordo com cara de bobo.
- Pernas mais fortes, cascos maiores e menos pelo, para a base aguentar o tronco.
- Rosto que dê medo. Olhos acesos com um rastro de luz que mostre o movimento.
- Armadura mais visível no ombro e junto dos músculos.
- Canhão um pouco maior. A outra mão menor, com os dedos dobrados em repouso.

Desenho atual: carcereiro da fundição. Tronco em V, crânio de chifres longos com meia máscara de ferro, gaiola cravada sobre o coração, ombreira grande de espinhos do lado do canhão e uma menor, quebrada, do outro. Placas na coxa, no joelho e na canela.

O rastro dos olhos perde brilho quando a cabeça anda rápido. Sem isso vira um tubo de luz, que não combina com o cenário.

As propostas de feixe do Seer, canhão do Warden e estilhaços do Reaper foram liberadas em 29/12/2026.

## Estado

| Etapa | Situação |
| --- | --- |
| 1. Gancho e visor de celular | Na `main` desde `a3cceb4`. |
| 2. Sons e efeitos gerais | Na `main` desde `363ad7f`. Jogada em 29/12/2026. |
| 3. Ajustes da etapa 2 | Sangue em espirros, tiro na boca da arma, névoa, piso quebrado e espinhos do Reaper. Jogada em 29/12/2026. Na `main`. |
| 4. Hound | Sem projétil. Galope com a coluna dobrando, bote com agachamento e corpo esticado, mordida que prende e sacode, investida raspando a pata. Mesmo desenho. Jogado e aprovado em 29/12/2026. Na `main`. |
| 5. Weaver | Mesmo desenho. Oito patas que se apoiam no chão e carregam o corpo, bote com agachamento e patas abertas, cuspe duplo e arco alto de veneno, poça que envenena e seca. Jogado e aprovado em 29/12/2026. Na `main`. |
| 6. Seer | Mesmo corpo, com um olho só, aberto à força por um aro de ferro. Voo com batida de asa e peso. No lugar das bolas, um feixe sai do olho: um persegue quem joga, o outro risca o chão e deixa metal derretido. Jogado em 29/12/2026. Na `main`. |
| 7. Warden | Feito antes dos outros, a pedido. Corpo, dez animações, canhão com um tiro pesado que explode e quebra o piso (dois quando está furioso) e rastro nos olhos. Jogado e aprovado em 29/12/2026. Na `main`. |
| 8. Reaper | Lascas de osso no lugar da bola dourada. Elas ficam presas na parede por alguns segundos. As ondas de garra não mudaram. Jogado em 29/12/2026. Na `main`. |
| 9. Ataque carregado do Seer | Ele para no ar por cerca de dois segundos enquanto a energia cresce em volta do olho. O feixe grosso corre em linha reta na direção de quem joga e passa dele. Depois de 0,85 s, a linha explode para cima de uma ponta à outra. Sai-se de lado; recuar ou pular não livra. A primeira versão cortava na horizontal e punia quem desviava como nos outros ataques. Jogado em 29/12/2026. Na `main`. |
| 10. Dificuldade | A vida de quem joga e o dano recebido mudam com o nível. Os ataques não têm ajuste próprio por inimigo. Jogado em 29/12/2026. Na `main`. |
| 11. Peso dos golpes | A tela treme e inclina conforme a força, a distância e o lado do golpe, inclusive quando ele só passa perto. Jogado em 29/12/2026. Na `main`. O padrão subiu: o antigo 150% virou 100%, e o controle vai até 125%. |
| 12. Portal de chegada | O ar rasga, costelas saem da fenda e a forçam a abrir, tendões arrebentam e o bicho vem andando por um túnel de carne até sair coberto de sangue. Leva de 1,9 s (Hound) a 3,7 s (Warden). Jogado em 29/12/2026. Na `main`. |
| 13. Vozes e sons | Cada espécie tem voz própria. O bicho não grita mais a cada gesto: só nos golpes pesados e de vez em quando nos outros, um de cada vez. Quase todo som tem várias versões. Jogado em 29/12/2026. Na `main`. |
| 14. Corpo fora das máquinas | Cada bicho mantém distância conforme o tamanho do corpo desenhado, sem mudar ataques nem dano. Um braço do Warden ainda pode entrar em uma máquina de vez em quando. Na `main`. |
| 15. Aviso da próxima sala | Entre uma sala e outra, o primeiro bicho da próxima onda é ouvido antes de aparecer. Nas pausas, sustos só de som tocam fora da vista. Nenhum ataque muda. Jogado em 30/12/2026. Na `main`. |

Cada inimigo passa por prévia no cenário escuro antes de publicar.

O que a etapa 2 deixou pronto para os próximos inimigos:

- `fx.bleed` recebe ponto, direção e dano. O sangue sai por trás do alvo, respinga de volta e `spatter` mancha o que estiver atrás.
- `zones.add(inimigo, ponto, raio, aviso, duração, tipo)` avisa com névoa e quebra o piso no golpe. O tipo `'spikes'` faz os espinhos do Reaper crescerem. `upheaval.js` desenha as placas e os espinhos.
- `rock` e `sway`, em `battle.js`, inclinam o corpo inteiro em volta dos pés a cada acerto. Um modelo novo ganha isso sem trabalho extra, desde que o pivô continue no chão.
- `vessels.scatter(ponto, 'metal' | 'stone' | 'flesh', quantidade, direção, força)` joga destroços soltos. No build com Rapier eles são corpos rígidos. No build comum usam um passo balístico simples.
- `fx.wave` desenha a onda de fogo do Warden. O dano exige fogo aceso naquele ponto e linha livre até quem joga.
- `fx.shell(ponto, direção)` cria o obus do Warden e `fx.blaze` acende a boca do canhão. `zones.crack(ponto, raio)` quebra o piso sem aviso, para o que cai de cima.
- `fx.ray(inimigo, origem, fim, força, normal, dt)` desenha o feixe do Seer. Força abaixo de 0,3 é só o aviso. `zones.sear(ponto)` deixa metal quente no chão.
- `fx.quills.volley(ponto, direção, velocidade)` cria uma salva de lascas e `fx.quills.lodge(lasca, normal)` prende uma na parede.
- `fx.gaze(inimigo, rig, dt)` desenha o rastro para qualquer `rig` que publique `eyes`, com dois pontos em relação à raiz.
- `weight.thump(ponto, força, alcance)` faz a tela sentir uma pancada próxima e `weight.drone` faz o mesmo para o que dura. O dano recebido já chama `weight.struck`. Força vai de 0 a 1.
- `zones.fault()` abre uma linha e `zones.strain(linha, ponto)` acrescenta marcas que explodem para cima.
- Efeitos sorteiam com `fx.roll()`. Assim uma partícula nova não muda o resultado de uma luta nos testes.

## Para depois

- Sons: quem joga acha os golpes fracos. A revisão será feita de uma vez, com todos juntos.
- Ambientação de susto no mapa: grunhidos antes de o inimigo aparecer, silêncio, salas em que nada surge logo na entrada. Hoje entrar na sala já abre o primeiro portal (`spawnAt` em `begin`).

## Publicação

Cada etapa vai para a `testes`, na ordem da tabela de estado. A `main` só recebe o que quem joga aprovar, uma coisa de cada vez.

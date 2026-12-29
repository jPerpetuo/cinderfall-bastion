# Animação do Reaper · guia de integração

Doze movimentos prontos para o Reaper, com esqueleto e pesos próprios. **Nada aqui está ligado ao jogo ainda.** `motion.js` não é lido por `build.cjs`, e o jogo continua com as poses calculadas em `fiends.js` até a integração trocar o tocador.

A arte mantém esta pasta e `motion.js`. A integração mantém `fiends.js`, `battle.js`, `effects.js`, `build.cjs`, testes e contratos.

## Arquivos

| Arquivo | Função |
| --- | --- |
| `../motion.js` | Pacote gerado: 34 ossos, 4 pesos por vértice, 12 clipes a 60 Hz |
| `player.mjs` | Leitor de referência, sem dependências. Decodifica, amostra e monta a pose |
| `check.mjs` | Confere o pacote contra `bestiary.js` |
| `export.py` | Gera `motion.js` a partir de `bestiary.js` |
| `rig.py`, `bake_clip.py` | Esqueleto, pesos, braços, pernas e molas |
| `warden_rig.py`, `warden_clips.py` | Esqueleto, pernas de bode, canhão e poses do Warden |
| `clips_*.py`, `root.json` | Poses de cada movimento e deslocamento copiado de `battle.js` |

```sh
python animation/export.py     # Python 3 com numpy, sem Blender
node animation/check.mjs
```

Sempre que `bestiary.js` mudar no Reaper, rode os dois. `source` guarda a identidade da malha, e `check.mjs` falha se o pacote for de outra exportação.

## Warden

`motion.titan` usa o mesmo formato, com 31 ossos e dez clipes: `run`, `idle`, `sweep`, `slam`, `charge`, `leap`, `volley`, `barrage`, `stagger` e `death`. Não há `skins`, porque os dois pesos de `bestiary.js` bastam. `scale` é o tamanho no jogo (1,64). As posições continuam em metros do modelo.

- `run`: ciclo de 4,88 m. O casco esquerdo (`+1`) apoia em 0 e o direito em 0,5.
- `volley` e `barrage`: disparos em `marks.shots`. `barrage` tem dois e entra quando o Warden está furioso.
- `leap.marks.planted`: intervalo em que os cascos ficam presos ao chão depois da queda.
- `sockets.bore`: direção do cano no espaço do cotovelo. `fiends.js` recua `barrel-1` por ela a cada tiro.

`check.mjs` confere os dois personagens. Nenhum osso pode girar mais de 60 graus em um quadro, e nenhum clipe pode afundar no piso além do limite de cada golpe.

## Formato

`motion.reaper` contém:

- `bones`: `[nome, pai, x, y, z]` em milímetros, com pivôs absolutos, igual a `bestiary.js`. São 34. Os 20 atuais mantêm nome e pivô, com uma exceção: `chest` sobe de y 1.400 para 1.960. Mudam os pais de `chest`, `skull`, `arm±1` e `viscera`. Novos: `spine1`, `spine2`, `neck`, `clav±1`, `toe±1`, `tail1` a `tail7`.
- `skins`: uma por superfície, na ordem de `bestiary.reaper.skins`. São 8 bytes por vértice: 4 × Uint8 com os ossos e 4 × Uint8 com os pesos, soma 255. Substituem o buffer 3 da pele. Posição, cor, UV e triângulos continuam vindo de `bestiary.js`.
- `clips`: `data` é Int16, com 140 valores por quadro: 34 rotações locais `x, y, z, w` (÷ 32767), posição do quadril em relação à raiz em metros (÷ 8000) e o fator de brilho do material emissivo (÷ 8000). Só o quadril tem translação.
- `sockets`: `[osso, x, y, z]` em metros, no espaço do osso. `muzzle` é a glândula do braço direito, `bladeMid` e `bladeTip` são a garra.

Os textos em base64 funcionam com `bytes()` de `packed.js` e com o empacotador do Pages em `build.cjs`. Para ligar:

1. Em `build.cjs`: `link('motion', …)` junto dos outros pacotes de geometria e `'motion'` na lista do `--pages`.
2. Em `tools/check-pages.cjs`: a lista de nomes e o total de 4 pacotes passam a 5.

## Tempo

`lead` é o preparo antes da ação começar. Quadro do clipe = `(lead + segundos desde o início da ação) × 60`. `end` é quando o corpo já voltou à postura. `marks` está em segundos desde o início da ação.

| Clipe | Quando | Como avançar |
| --- | --- | --- |
| `run` | andando | Por distância: um ciclo a cada 3,56 m. A fase é `gait / 2π`; a pata esquerda (`+1`) pisa em 0 e a direita em 0,5 |
| `idle` | parado | Relógio mais a semente do inimigo. Ciclo de 4 s |
| `sweep` | `sweep` | `attack × 0,909 s`, depois segue pelo relógio até `end`. Acertos em 0,50 e 0,866 |
| `guard` | `guard` | Bloqueio até 1,11 s, depois abre os braços na janela vulnerável |
| `charge` | `charge` | Corre de 0,72 a 1,23 s. Se acertar antes, a raiz para: pule para `marks.brake` |
| `leap` | `leap` | No ar de 0,31 a 0,90 s. Vale para qualquer distância |
| `volley` | `volley` | Dois disparos únicos, em 0,65 e 0,862 s |
| `cutRise`, `cutBack`, `cutDiagonal` | ataque novo | Projétil em 0,65 s |
| `stagger` | `stagger` | Pelo início do atordoamento. Dura 0,94 s e se recompõe até 1,14 s |
| `death` | morte no chão | `deathTime`. Segura o último quadro |

A raiz continua sendo movida por `battle.js`. `travel`, quando existe, é o deslocamento `[y, z]` com que o clipe foi feito (÷ 2000, em metros). Serve para testes, não para mover o inimigo.

## O que precisa mudar no jogo

**`fiends.js`**

1. Montar o Reaper com `motion.reaper.bones` e os quatro pesos. Seer e Warden ficam como estão.
2. Tocador com mistura de 80 a 150 ms entre clipes, também quando um movimento é interrompido.
3. Aplicar por cima do clipe: olhar para o jogador (`neck` e `skull`), reação aos tiros (`hitBias`, `twist`) e apoio dos pés em rampas.
4. Desligar no Reaper o atraso dos ossos (`drag`) e as poses calculadas. Cauda, garras, vísceras e mandíbula já têm mola gravada no clipe.
5. `collapse` não tem margens para `neck`, `clav` e `toe`. Use `death` quando ele morre de pé em piso plano, e `collapse` no ar, em rampas ou bordas.
6. `spine` e `tail` são lidos por nome hoje para o Seer. No Reaper os nomes têm número.

**`battle.js`**

1. **Cortes.** Três ações novas com o relógio de `volley` (`[.65, .55]`). Uso à média distância, em alternância com carga e salto. A frequência é decisão de jogo.
2. **Tiro da glândula.** Hoje o Reaper nunca escolhe `volley`. Se passar a escolher, os disparos saem de `sockets.muzzle`, um por marca, e não em leque a partir do núcleo.
3. **Projétil em arco.** `arc` dá a saída em relação à raiz (`from`), a direção do comprimento (`axis`), o tamanho (2,83 m) e a velocidade (14 m/s). A colisão atual é um cilindro de 0,835 m em torno do jogador. O arco precisa ser testado como segmento inclinado, senão pular ou sair de lado não funciona como o desenho promete:
   - `cutRise`: em pé, centro a 1,60 m. Desvia com passo lateral;
   - `cutBack`: deitado, a 0,93 m do chão. Desvia com pulo;
   - `cutDiagonal`: do pé esquerdo do monstro ao ombro direito dele, de 0,36 a 2,34 m de altura e 1 m para cada lado. Desvia com dash lateral ou com pulo sobre a ponta baixa.
4. **Mira.** O núcleo fica mais baixo e se move mais: até 0,90 m na carga (hoje 1,35 m) e 0,69 m no pouso do salto (hoje 1,11 m). Confira os cilindros de acerto e a dificuldade.
5. **Sons.** Passos da carga em `marks.steps`. Na morte, os joelhos batem em 0,60 s e o peito em 1,12 s; hoje o baque toca perto de 0,25 s.
6. No pouso do salto a garra fica cravada de 0,94 a 1,55 s. Não empurre a raiz nesse intervalo.

**`effects.js`**

Arco amarelo com o mesmo brilho do tiro: lado convexo para a frente, borda da frente quente e borda de trás rasgada. Cresce de 45% a 100% em 0,10 s. O arco do vídeo de estudo é uma marcação, não um arquivo para importar.

## Limites conhecidos

- Não há clipe para curva, passo lateral, recuo, subida em plataforma, chegada em cena nem carga que bate na parede. Mantenha o tratamento atual por cima de `run` e `idle`.
- Impacto e morte foram feitos para tiros pela frente.
- As transições entre movimentos não foram testadas.
- No salto a garra entra 0,36 m no chão de propósito. Na morte o corpo encosta até 0,07 m abaixo do piso por poucos quadros.
- Guardar a 30 Hz não serve: nos golpes rápidos o erro chega a 0,29 m.
- Nada disso foi visto rodando no jogo.

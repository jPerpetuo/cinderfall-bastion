# Contrato dos personagens · 3D-01

A referência para a revisão é o conteúdo de `bestiary.js` na base da integração. Os números abaixo foram medidos no pacote jogável `6a7a922`. Os limites são o orçamento inicial do piloto e podem ser revistos em conjunto com a frente de motor.

## Identidade e origem

| No jogo | Chave de runtime | Nome no Blender | Ossos | Origem |
| --- | --- | --- | ---: | --- |
| Reaper | `reaper` | Ravager | 20 | `bestiary.py` |
| Seer | `seer` | Oracle | 18 | `bestiary.py` |
| Warden | `titan` | Warden | 31 | `bestiary.py` |
| Hound | `hound` | — | — | `beasts.js` |
| Weaver | `weaver` | — | — | `beasts.js` |

A 3D-01 autoriza mudanças de forma, distribuição dos vértices, pigmento e pesos no Reaper (`reaper`), Seer (`seer`) e Warden (`titan`). Preserve a ordem de geração, a semente de cada personagem, os ossos e os pivôs. Confira o efeito das rotinas compartilhadas nos três. Hound e Weaver são uma entrega separada.

## Escala, eixos e pontos de contato

- Em `beast(kind, offset)`, os pontos são milímetros no espaço do jogo. +Y aponta para cima e +Z para a frente. No Blender, em metros, `(X, Y, Z) = (x, -z, y) / 1000`. A separação visual das armaduras na cena não faz parte da malha exportada.
- `bones` contém `[nome, pai, x, y, z]` com pivôs absolutos em milímetros. A raiz usa `null`. O carregador subtrai o pivô do pai para calcular a translação local. Não exporte os pivôs como deslocamentos relativos.
- No Reaper padrão, `height` é 2,84 m e `radius` é 0,47 m. São parâmetros do jogo, não a altura limite dos chifres. O ponto fraco segue `heart` com deslocamento local de 0,091 m em Z. A cabeça segue `skull` com deslocamento de 0,031 m em Y e 0,097 m em Z. Os raios básicos são 0,215 m e 0,19 m, respectivamente.
- Não desloque o coração, a cabeça ou os pés do local em que o jogo registra o contato. Confira alinhamento das garras na varredura, contato das patas e continuidade do pescoço na abertura da boca. O Reaper usa as próprias garras e não possui um encaixe de arma de fogo.

## Animação do Reaper no jogo

A hierarquia de 20 ossos abaixo descreve `bestiary.js`. Em execução, o Reaper usa a tabela de 34 ossos de `motion.reaper` e as quatro superfícies de `motion.reaper.skins`, na mesma ordem das malhas de origem. Cada vértice recebe quatro índices Uint8 seguidos de quatro pesos Uint8 cuja soma é 255. Substituem apenas as influências do buffer 3. O pivô de `chest` sobe a 1.960 mm. A cadeia inclui duas vértebras, pescoço, clavículas, dedos dos pés e sete segmentos de cauda. O Seer continua com 18 ossos.

O [guia da arte](animation/README.md) define os doze clipes a 60 Hz, os encaixes, as marcas de tempo e a ordem dos dados. `reaper.js` interpola as rotações locais, o quadril e a emissão. `fiends.js` monta os ossos e aplica olhar, impactos e apoio em rampas. A corrida usa 3,56 m por ciclo. A raiz e o relógio das ações pertencem a `battle.js`. A glândula usa `sockets.muzzle` no cotovelo direito. O centro do peito e do abdome acompanha os ossos. A cauda continua fora do volume de acerto.

A arte mantém os geradores e os dados exportados. Ao mudar o Reaper, a arte deve regenerar `motion.js` e verificar a assinatura de origem com `node animation/check.mjs`. O comando também roda em `npm test`. Compare a reprodução com `animation/player.mjs`, incluindo interrupções, e confira os encaixes nas três variantes. Não converta o pacote para 30 Hz.

## Warden refeito

Em 29/12/2026 o Warden foi refeito a pedido de quem joga. A mudança está só na `testes` e aguarda a revisão da integração. O esqueleto passou de 22 para 31 ossos: duas vértebras, pescoço, clavículas, pernas de bode com `hock±1`, uma mão com `claws1`, `tips1` e `thumb1`, uma corrente (`link1`, `link2`) e o canhão (`hand-1`, `barrel-1`). O lado do canhão não tem `claws-1`. `tools/rig.mjs` aceita a troca apenas contra um pacote que ainda tenha o Warden de 22 ossos. Depois disso, a hierarquia volta a ser fixa.

A pele mantém os cinco buffers e as duas influências. `motion.titan` traz os ossos, dez clipes a 60 Hz e os encaixes `muzzle` e `bore`, sem `skins`. O corpo é modelado em metros e escalado por `motion.titan.scale` (1,64) nos três eixos. Os volumes de acerto continuam em metros: altura 4,8, raio 0,884, coração 0,404 e cabeça 0,357. A origem fica no chão, sob o quadril. Ao mudar o Warden, regenere `motion.js` do mesmo modo que no Reaper.

`fiends.js` publica `rig.eyes`, dois pontos em relação à raiz, para o rastro de luz. O canhão atira nas marcas `shots` de `volley`, ou de `barrage` quando o Warden está furioso.

## Hierarquia exportada em `bestiary.js`

| Índices | Sequência exata no Reaper | Relações |
| --- | --- | --- |
| 0–5 | `hips`, `chest`, `heart`, `viscera`, `skull`, `jaw` | `hips` é raiz. `chest` depende de `hips`. `heart`, `viscera` e `skull` dependem de `chest`. `jaw` depende de `skull`. |
| 6–9 | `arm-1`, `elbow-1`, `hand-1`, `claws-1` | Cadeia a partir de `chest` no lado X negativo. |
| 10–12 | `thigh-1`, `shin-1`, `paw-1` | Cadeia a partir de `hips` no lado X negativo. |
| 13–16 | `arm1`, `elbow1`, `hand1`, `claws1` | Cadeia a partir de `chest` no lado X positivo. |
| 17–19 | `thigh1`, `shin1`, `paw1` | Cadeia a partir de `hips` no lado X positivo. |

Conserve nomes, índices, pais e pivôs da pose de repouso. Controles auxiliares do Blender podem ser usados para inspeção se ficarem fora do esqueleto exportado. Se uma correção exigir novo osso, pivô ou novo atributo, descreva a limitação e proponha uma alteração coordenada em `fiends.js` e nos testes.

## Geometria e orçamento

`skins` tem quatro elementos na ordem abaixo. A emissão continua separada e é desenhada junto da pele escolhida. O orçamento inicial permite redistribuir detalhes sem aumentar os máximos de triângulos por superfície.

| Superfície do Reaper | Vértices de referência | Máximo de triângulos | Vértices com dois pesos na referência |
| --- | ---: | ---: | ---: |
| Próxima | 48.678 | 94.600 | 8.536 |
| Média | 13.528 | 24.300 | 2.590 |
| Distante | 5.128 | 7.500 | 1.138 |
| Emissiva | 1.108 | 2.160 | 0 |

Cada malha deve ter menos de 65.536 vértices. As contagens de vértices e de pesos mistos acima servem para comparação. As três peles precisam diminuir em complexidade. Compare a silhueta e o volume nas transições. Preserve a máscara emissiva do núcleo e o contraste necessário para o jogador distinguir os pontos vulneráveis. Reutilize os materiais, `Pigment` e `Swatch` existentes. O piloto não requer mapas externos nem novos passes de desenho.

Cada superfície é uma lista de cinco buffers em base64. Os tipos multibyte usam ordem little-endian.

| Posição | Conteúdo | Codificação |
| --- | --- | --- |
| 0 | XYZ | 3 × Int16 por vértice em unidades de 1/8000 m no espaço do jogo. Verifique os limites antes de quantizar. |
| 1 | Pigmento RGB | 3 × Uint8 por vértice em sRGB |
| 2 | Coordenadas UV | 2 × Uint16 normalizados por vértice |
| 3 | Influências | 3 × Uint8 com os índices de dois ossos e o peso do segundo. O leitor de dois pesos usa `1 − w/255` e `w/255`. O Reaper animado usa o pacote de quatro pesos descrito acima. |
| 4 | Triângulos | 3 × Uint16 por triângulo com índices válidos |

`pack` preserva as duas maiores influências e as renormaliza. Verifique a deformação depois da simplificação. Grupos extras no Blender não garantem influências adicionais no jogo. Não edite as strings em base64.

## Verificação e limites

`npm run rig:check -- --base=4b2b05f` confere a estrutura, os ossos, o tamanho dos buffers, os índices, os pesos compactados e os orçamentos dos três personagens. O verificador e o exportador exigem igualdade integral para quem estiver fora da lista em `tools/rig.mjs`. A autorização ampliada vale para o conteúdo de `bestiary.js` de `4b2b05f`, inclusive em revisões que mantêm esse arquivo intacto. A rodada de 28/12/2026 pede uma melhoria gráfica de todos os inimigos, com os desenhos atuais, e reabre Seer e Warden também na base de `c2dfd9e`. Essa ampliação está só na `testes` e aguarda a revisão da integração. Em bases com outro pacote, só o Reaper pode mudar até nova autorização da integração. Sem `--base`, a comparação usa `HEAD`. Na revisão, escolha sempre a base anterior às mudanças.

O teste não detecta todos os problemas anatômicos, atravessamentos, vazamentos de luz, perdas de volume ou deslocamentos causados pela animação. Inspecione os perfis frontal, lateral e em três quartos, além das poses descritas em [CLAUDE.md](CLAUDE.md). O teste numérico e a revisão artística se complementam.

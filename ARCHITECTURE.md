# Cinderfall Bastion · mapa do projeto

FPS original de campanha para um jogador na fundição Ares, em Marte. A campanha atual tem cinco encontros e cinco tipos de inimigo. O jogador usa armas, salto duplo e dash. O gancho continua no código, sem tecla nem botão. Os ataques têm sinais visuais de antecipação. A silhueta do oponente, a cabeça e o núcleo visível precisam continuar legíveis em movimento.

## Da cena ao jogo

| Etapa | Arquivos | Comportamento |
| --- | --- | --- |
| Autoria de personagens | `bestiary.py` | O Blender cria malhas, grupos, armaduras, pigmento, níveis de detalhe e superfícies emissivas. Salva `Bestiary.blend` e `bestiary.js`. |
| Personagens do Blender | `bestiary.js`, `motion.js` → `reaper.js`, `fiends.js` | `makeFiend` monta o Reaper com 34 ossos e quatro influências por vértice, e o Warden com 31 ossos e duas. Os dois tocam os clipes de `motion.js`. O Seer usa duas influências e é movido por `seer.js`: batida de asa, molas na coluna e nos pés e um olho que segue o alvo. A posição do olho (`ORB`) e o tempo do feixe (`BURN`) ficam nesse arquivo; o olho precisa bater com `ORB` em `bestiary.py`. A cena Blender não é carregada no navegador. |
| Personagens procedurais | `beasts.js` e `arachnid.js` | `makeBeast` constrói Hound e Weaver diretamente em JavaScript. `arachnid.js` move o Weaver: cada garra fica presa a um ponto do mundo até a vez dela de dar o passo, e o corpo responde às patas. |
| Pele dos personagens | `hide.js` | `flay` acrescenta dobras, fibra, grão de osso e umidade a partir da pose de repouso. `kindle` cuida dos órgãos emissivos. A carne de `storm.js` e o coração de `heart.js` usam a mesma textura. O relevo é medido na própria textura (`tissueForm`), e não com `dFdx` da altura: a derivada de tela dá um só valor a cada quatro pixels e deixa a carne quadriculada. |
| Combate | `battle.js` e `tactics.js` | `createDemon` escolhe a fábrica do personagem e acrescenta o efeito de aparição. A batalha mantém estado, inimigos e encontros. |
| Efeitos e destroços | `effects.js`, `breakage.js` e `fragment-physics.js` | Só mudam o que se vê. A exceção é a onda de fogo: `battle.js` pede `fx.wave.burning` antes de causar dano, para o fogo e o dano pararem no mesmo lugar. O Rapier move tanques quebrados e destroços soltos e não toca em jogador, inimigos ou tiros. |
| Feixe do Seer | `battle.js`, `stare.js` e `tactics.js` | `stareDown` em `battle.js` mira, para o feixe na cobertura e causa o dano. `stare.js` só desenha o feixe e o corte. O metal quente que machuca é contado em `tactics.js` (`sear` e `brand`). |
| Feixe carregado do Seer | `battle.js`, `tactics.js` e `rift.js` | A ação `sunder` fixa a linha em `cleave` pouco antes do disparo. `stareDown` marca cada ponto atingido com `zones.strain`, e cada marca tem seu próprio pavio (`RIFT.swell`). `rupture`, em `tactics.js`, conta o dano: uma linha machuca uma vez. `rift.js` só desenha a cortina, com a altura e a duração de `RIFT`. |
| Estilhaços do Reaper | `battle.js` e `quills.js` | Uma salva é um único item de `bolts` com seis lascas. `quills.js` sorteia o leque e desenha; `fly`, em `battle.js`, resolve parede, tanque e jogador. A salva machuca uma vez só: 18 pela lasca do meio, 9 pelas de fora. |
| Chegada dos inimigos | `breach.js`, `battle.js` e `effects.js` | `GATE` guarda tamanho e tempos por espécie, e `emerge` diz onde o corpo está. `walkOut`, em `battle.js`, anda com ele e libera os tiros quando o peito atravessa (`e.veiled`). A IA começa quando `e.arrival` chega a zero. O contorno (`TEAR`) é o mesmo no portal e no material do corpo: o que ainda está atrás do plano só aparece pela abertura. |
| Passagem entre as salas | `passage.js`, `run.js`, `breach.js` e `weapons.js` | `GATE.way` é a fenda por onde o jogador segue. Ela fica quase fechada (`AJAR`) e quem a abre são as mãos: `HANDS` guarda o caminho de cada uma e `edgeAt` diz onde está a borda naquela altura, para os dedos ficarem sobre ela com qualquer contorno. Mudou o contorno no shader, mude também em `edgeAt`. O braço é resolvido por ombro, cotovelo e punho (`bend`), com o cotovelo aberto para o lado. As luvas articuladas (`glove`) são só da passagem; o coração usa as outras. A troca de sala acontece em `PASS.cover`, com a imagem da sala seguinte já na frente dos olhos. |
| O que não se vê | `rooms.js`, `breakage.js`, `lamps.js` e `game.js` | Cada quadro só desenha as peças que aparecem pelas portas abertas (`slits` e `sees`). As peças escondidas voltam para o mapa de sombras. A sombra de uma lâmpada só é refeita quando algo se mexe embaixo dela. |
| Peso dos golpes | `impact.js`, chamado por `battle.js` e `tactics.js` | `struck` responde ao dano recebido, `thump` e `blast` a pancadas próximas, `drone` ao que dura. O tremor cai em cerca de meio segundo e o empurrão é uma mola. Quase tudo é inclinação e deslocamento, para a mira não fugir do alvo. Nada disso entra em colisão ou dano. |
| Dificuldade | `battle.js` | `VIGOR` é a vida de quem joga e `SEVERITY` multiplica o dano recebido, por nível. Cada ataque tem um único valor de base. |
| Golpes no chão | `tactics.js` e `upheaval.js` | `tactics.js` avisa com névoa, conta o tempo e decide o dano. `upheaval.js` levanta as placas do piso, que copiam o acabamento de `deckTable` em `terrain.js` e voltam ao lugar, e faz crescer os espinhos do Reaper. Os espinhos machucam quem encosta e não bloqueiam o caminho. As poças de veneno do Weaver também ficam em `tactics.js`; o envenenamento é contado em `battle.js`. |
| Movimento | `collision.js`, `tether.js` e `pointer.js` | Colisões, testes de trajetória, gancho e entrada de mouse. `clearance` diz quanto um corpo largo precisa recuar para sair de parede ou máquina. `battle.js` usa isso com as medidas de `ROOM` e `REACH`. Uma peça inclinada só tem chão sob o centro do corpo, então uma fresta entre rampa e parede prende o jogador. Onde ela existe, `kerbs` segura os corpos na borda e deixa passar tiros, sangue e destroços. |
| Ambiente | `bastion.py`, `blight.py`, `vessel.py` e seus dados gerados | Arquitetura, clima e destroços. Mantenha essas exportações separadas do bestiário. |
| Renderização | `graphics.js`, `prepass.js`, `webgpu-visibility.js`, `temporal-gl.js`, `smaa.js` | Three.js r180 e WebGL 2 para a cena. WebGPU auxilia no processamento temporal quando disponível. `prepass.js` grava antes a profundidade das peças sólidas grandes e da arma, e o material iluminado só roda no que fica visível. Uma malha entra nessa passada por `userData.mass` (`plain`, `lip` ou `deck`). Quem deforma vértices de outro jeito fica de fora. Há caminhos alternativos sem WebGPU. `lamps.js` distribui um conjunto fixo de luzes entre as luminárias exportadas por `bastion.py` e captura um reflexo por câmara. `surfaces.js` gera as texturas de chapa e piso. |
| Celular | `device.js`, `touch.js` | `device.js` decide uma vez se o aparelho é de mão, ajusta a resolução ao ritmo de quadros e agrupa as cópias visíveis dos lotes. `touch.js` transforma os dedos em direção, mira e botões, e ajuda a mira só no toque. Entram no combate por `steer`, `press`, `trigger` e `mouse`, os mesmos caminhos do teclado e do mouse. |
| Apresentação | `shell.html`, `game.js`, `screen.js`, `settings.js` | Menu, ciclo principal, opções e visor com layout vertical ou horizontal. |
| Empacotamento | `build.cjs` | A versão offline incorpora tudo no HTML. A versão web usa `pages-loader.js`, código e cinco pacotes de dados com nomes derivados do conteúdo. Respeite a sintaxe de módulos já suportada pelo empacotador. |

## Onde uma mudança de rig pode quebrar a jogabilidade

- `fiends.js` cria a hierarquia na ordem da tabela de ossos. Os índices da pele apontam para essa ordem. O ponto fraco acompanha `heart` e a cabeça acompanha `skull`.
- Guardas, ataques, impacto, pés plantados e morte usam código em tempo de execução. Uma pose salva no Blender não altera essas trajetórias. Para ajustar o movimento, entregue a pose problemática e os ossos envolvidos ao integrador.
- As variantes do Reaper deformam principalmente crânio e chifres. Compare as três. Confira a leitura do núcleo ao alternar entre as malhas de perto, média distância e longe.
- O custo da malha visível inclui a pele selecionada e a emissão. As três peles ficam disponíveis para troca de distância. A soma das três não representa o custo de um único desenho.

## Como validar

| Comando | Escopo |
| --- | --- |
| `npm run rig:check -- --base=4b2b05f` | Compara a 3D-01 com o pacote anterior. A lista em `tools/rig.mjs` autoriza Reaper, Seer e Warden nessa base. O contrato de ossos, pesos, buffers e orçamentos continua obrigatório para todos. |
| `npm run rig:export -- --base=origin/integration` | Executa o Blender numa pasta descartável, valida a saída e atualiza o pacote local se houver alterações. |
| `npm test` | Gera `outputs/Cinderfall-Bastion.html` e roda simulações de campanha, colisões, movimento, rigs, HUD, áudio e entrada em Node. |
| `npm run build:pages` | Além da cópia offline, grava e verifica a página, o script e os dados públicos. Reservado para a integração de versões jogáveis. |

Os scripts `bestiary-test.cjs`, `profile.cjs` e `stress.cjs` usam navegador. Só os execute em ambiente autorizado. Veja também [README.md](README.md) para comandos opcionais e controles.

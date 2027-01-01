# Plano de trabalho

Ponto de partida jogável em [6a7a922](https://github.com/jPerpetuo/cinderfall-bastion/commit/6a7a922c1d7a3620e6cda895cc98347074233dce). A configuração das branches e ferramentas não muda a jogabilidade. Consulte a ponta atual de cada branch antes de começar.

| ID | Responsável | Estado | Entrega verificável |
| --- | --- | --- | --- |
| 3D-01 | Claude · `claude/3d-assets` | [PR #1](https://github.com/jPerpetuo/cinderfall-bastion/pull/1) integrado | Remodelar Reaper, Seer e Warden. Entregar gerador e pacote conforme o [contrato](ASSET_CONTRACT.md). |
| OPT-01 | Codex · `codex/optimization` | Concluída | [HUD, carregamento, renderização e medições](PERFORMANCE.md) em 1080p. |
| INT-01 | Codex · `integration` | Integrada em `29226fe` | Validar a 3D-01 em uma cópia isolada, reproduzir a exportação e comparar os três inimigos com `4b2b05f` em 1080p High. Aguardar aprovação antes do merge e da publicação. |
| 3D-02 | Arte e integração | PR #2 integrado em `1ef8359` | Hound e Weaver, montagem e luminosidade à distância. |
| 3D-03 | Arte | PR #3 integrado em `c2dfd9e` | Reaper com garra, paredes e pacote de doze movimentos. |
| INT-02 | Codex · `codex/reaper-motion` | Em teste | Reproduzir a animação de 34 ossos, sincronizar os ataques e gerar duas prévias offline. Aguardar o teste do jogador antes de promover a versão. |
| FIS-01 | Codex · `codex/rapier-testes` | Em comparação | Integrar `b3451d2` à base de testes `3daded8`. Validar Reaper, cenário e tanques nos dois builds. Manter a produção intacta e aguardar aprovação para a integração. |
| MOB-01 | Claude · `testes` | Em teste | Controles de toque, visor de celular e predefinição Mobile. Falta medir em aparelhos reais. Veja [PERFORMANCE.md](PERFORMANCE.md). |
| INI-01 | Arte e integração | A fazer | Remodelagem, animação e efeitos dos inimigos, a partir do [feedback registrado](INIMIGOS.md). |
| FX-01 | Codex · `codex/ramp-effects` | Em teste | Projetar avisos, fogo persistente e luz dos itens nos trechos conectados de piso. Conferir dano, saltos, mezaninos e atração da munição nas oito rampas nos dois builds. |
| ARC-01 | Claude · `versao-0.2` | Em teste | Versão 0.2: salas maiores, coração duas salas adiante, munição escassa, upgrades revistos, carne e sangue refeitos, portal quase fechado que o personagem tateia, abre com as mãos e atravessa a pé, menos desenho por quadro, Warden com armadura que quebra, segunda fase e golpes novos, e bichos que carregam melhorias pequenas. |

## Versão 0.2 · para depois

Decidido com quem joga e ainda não começado. Cada item espera um pedido próprio.

- Inimigos novos.
- Armas novas. O jogador carrega duas e troca durante a partida. Ideias: railgun e um laser que segue o alvo.
- Upgrades para as armas novas.
- Mapas com formas próprias em cada fase, em vez de trechos do mesmo mapa 3x3: salas, corredores, curvas, rampas e pátio como peças que se encaixam, montadas enquanto o jogador atravessa o portal. `plan.turn` já confere se dá para andar do começo ao fim. O que prende as salas ao lugar atual são `DRAWN`, `GAPS` e as posições em `rooms.js`.
- Mais salas e mais objetos, aos poucos. Fases só em salas fechadas, pátio aberto só para o Warden e, depois, uma sala com altura.
- Texturas melhores e peças com mais polígonos. Quem joga pediu para ser o próximo passo.
- Cores dos portadores menos fortes, se ainda incomodar.
- Otimização depois das mudanças acima.

## INT-02 · validação

- A base com a arte nova usa `c2dfd9e`. Compare as paredes isoladamente entre `d0a8a34` e `f7bd3fa`. A comparação do motor usa a base com paredes, na mesma resolução e com o mesmo preset.
- Rode `npm run rig:check -- --base=29226fe`, `npm test`, `npm run test:pages` e `npm run build`. O teste de animação cobre o vínculo com a malha e o teste da simulação compara o tocador ao de referência. Verifique os três cortes com jogador parado, passo, pulo e dash, os dois tiros, o freio da carga e a morte em diferentes pisos.
- Para a revisão visual, observe a trajetória e o brilho dos arcos, a leitura do núcleo na guarda e no pouso, a transição interrompida por impactos e a cauda na queda. Ainda falta aprovação em GPU física. A experiência de fragmentos com Rapier permanece isolada.

## 3D-01 · critérios de aceite

- A nova anatomia deve manter a identidade do Reaper, a leitura da guarda e da abertura para atacar o núcleo.
- Verificar as três variantes do Reaper, as asas do Seer e a leitura dos olhos, núcleo, canhões e golpes do Warden. Observar a axila no salto, as trocas de nível de detalhe e a estabilidade de peças finas com TAA na Foundry e no Cryo Vault.
- Comparar repouso, guarda, ataque, reação a impacto e queda. Registrar evidências disponíveis e o que ainda exige validação humana. Não afirmar que poses foram verificadas visualmente com base apenas no teste numérico.
- Reproduzir o pacote com Blender 5.3.1 usando `npm run rig:export -- --base=4b2b05f`. Preservar ossos, pivôs, formato e limites por malha. Apenas `reaper`, `seer` e `titan` estão autorizados nessa base.
- Entregar métricas por nível de detalhe, variação em bytes e resultados de `npm run rig:check -- --base=4b2b05f`, `npm test` e `npm run test:pages`. A integração avalia qualquer mudança na animação procedural.

## OPT-01 · comparação controlada

Use o mesmo commit de geometria, resolução, preset, trajetória e semente nas duas medições. Separe tempo de CPU, GPU e carregamento. Registre o hardware e informe a mediana e o percentil 95 dos tempos de quadro quando houver captura real. O alvo de 60 FPS corresponde a cerca de 16,7 ms por quadro. Não use o tempo da simulação em Node como estimativa de FPS. Sem autorização para testes no navegador, comece por perfis de CPU em Node e deixe as medições gráficas pendentes.

## Registro de entrega

Informe o ID, a branch, o commit base e o commit entregue. Liste arquivos modificados, efeito esperado, testes executados, resultados antes/depois, riscos e o que ainda precisa de inspeção. Aponte a revisão para `integration`. Evite editar este quadro simultaneamente em duas branches.

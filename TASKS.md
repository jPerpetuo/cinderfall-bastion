# Plano de trabalho

Ponto de partida jogável em [6a7a922](https://github.com/jPerpetuo/cinderfall-bastion/commit/6a7a922c1d7a3620e6cda895cc98347074233dce). A configuração das branches e ferramentas não muda a jogabilidade. Consulte a ponta atual de cada branch antes de começar.

| ID | Responsável | Estado inicial | Entrega verificável |
| --- | --- | --- | --- |
| 3D-01 | Claude · `claude/3d-assets` | Pronta para começar | Reaper. Melhorar a modelagem e a deformação em ombros, cotovelos e mandíbula. Entregar gerador e pacote validados conforme [CLAUDE.md](CLAUDE.md). |
| OPT-01 | Codex · `codex/optimization` | Pronta para começar | Registrar a linha de base do motor com a geometria atual. Identificar o primeiro gargalo reproduzível e justificar uma otimização isolada. |
| INT-01 | Codex · `integration` | Aguarda as entregas | Revisar cada frente separadamente, testar a combinação e gerar a versão jogável. |
| 3D-02 | Arte e integração | Após a revisão de 3D-01 | Decidir quais melhorias devem passar para Seer e Warden. Tratar Hound e Weaver separadamente. |

## 3D-01 · critérios de aceite

- A nova anatomia deve manter a identidade do Reaper, a leitura da guarda e da abertura para atacar o núcleo.
- Comparar repouso, guarda, ataque, reação a impacto e queda. Registrar evidências disponíveis e o que ainda exige validação humana. Não afirmar que poses foram verificadas visualmente com base apenas no teste numérico.
- O pacote deve ser reproduzível pelo gerador. Preservar o contrato, os limites por malha e os dados dos outros dois inimigos do Blender.
- Entregar métricas por nível de detalhe, variação em bytes e resultados de `rig:check` e `npm test`. A integração avalia qualquer mudança na animação procedural.

## OPT-01 · comparação controlada

Use o mesmo commit de geometria, resolução, preset, trajetória e semente nas duas medições. Separe tempo de CPU, GPU e carregamento. Registre o hardware e informe a mediana e o percentil 95 dos tempos de quadro quando houver captura real. O alvo de 60 FPS corresponde a cerca de 16,7 ms por quadro. Não use o tempo da simulação em Node como estimativa de FPS. Sem autorização para testes no navegador, comece por perfis de CPU em Node e deixe as medições gráficas pendentes.

## Registro de entrega

Informe o ID, a branch, o commit base e o commit entregue. Liste arquivos modificados, efeito esperado, testes executados, resultados antes/depois, riscos e o que ainda precisa de inspeção. Aponte a revisão para `integration`. Evite editar este quadro simultaneamente em duas branches.

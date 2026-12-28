# Plano de trabalho

Ponto de partida jogável em [6a7a922](https://github.com/jPerpetuo/cinderfall-bastion/commit/6a7a922c1d7a3620e6cda895cc98347074233dce). A configuração das branches e ferramentas não muda a jogabilidade. Consulte a ponta atual de cada branch antes de começar.

| ID | Responsável | Estado | Entrega verificável |
| --- | --- | --- | --- |
| 3D-01 | Claude · `claude/3d-assets` | [PR #1](https://github.com/jPerpetuo/cinderfall-bastion/pull/1) em revisão | Remodelar Reaper, Seer e Warden. Entregar gerador e pacote conforme o [contrato](ASSET_CONTRACT.md). |
| OPT-01 | Codex · `codex/optimization` | Concluída | [HUD, carregamento, renderização e medições](PERFORMANCE.md) em 1080p. |
| INT-01 | Codex · `integration` | Em revisão | Validar a 3D-01 em uma cópia isolada, reproduzir a exportação e comparar os três inimigos com `4b2b05f` em 1080p High. Aguardar aprovação antes do merge e da publicação. |
| 3D-02 | Arte e integração | Após o PR #1 | Avaliar Hound e Weaver em branch e PR próprios. Medir custo de montagem e luminosidade do Hound à distância. |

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

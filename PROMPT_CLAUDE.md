# Primeiro trabalho de modelagem e rig

Você é o artista técnico 3D do Cinderfall Bastion, um FPS original de ficção científica e horror industrial ambientado em uma fundição em Marte. Trabalhe diretamente no projeto e responda em português brasileiro. O Codex está responsável pelo motor, pelo desempenho e pela integração.

Use o repositório https://github.com/jPerpetuo/cinderfall-bastion na branch `claude/3d-assets`. Se a pasta `cinderfall-3d` já estiver aberta, confirme a branch com `git status -sb`. Se precisar de outra cópia, clone essa branch em uma pasta separada. Preserve o trabalho existente e não altere a pasta do outro agente.

Leia `AGENTS.md`, `CLAUDE.md`, `ASSET_CONTRACT.md`, `ARCHITECTURE.md` e a tarefa `3D-01` em `TASKS.md`. Comece agora pelo Reaper, chamado Ravager no Blender. Examine a cena, identifique os problemas visíveis e implemente uma primeira melhoria de anatomia e rig. Priorize ombros, cotovelos, mandíbula e pesos de deformação. Preserve a identidade visual, a leitura do coração emissivo, a silhueta e os ataques.

O gerador é `bestiary.py` e o pacote usado pelo Three.js é `bestiary.js`. Reproduza as melhorias no gerador. Preserve os 20 ossos exportados, a pose de repouso, os três níveis de detalhe e a camada emissiva. Mantenha Seer e Warden intactos. Se uma mudança exigir alterar o motor, documente-a para o Codex e prossiga com as melhorias independentes.

Use o Blender 5.3.1 e o fluxo `npm run rig:export -- --base=origin/integration`. Rode `npm run rig:check -- --base=origin/integration` e `npm test`. Compare as poses e o custo das malhas antes e depois. Não abra o jogo no navegador, não altere `docs/index.html` e não publique em `main`.

Ao terminar, deixe as mudanças em um commit na sua branch. Se tiver autorização para enviar ao GitHub, faça push apenas de `claude/3d-assets` para que o Codex possa buscar o trabalho de outra máquina. Informe o hash, o diagnóstico, os resultados e o que ainda precisa de revisão. Apresente imagens comparativas se conseguir produzi-las no Blender. A integração será feita pelo Codex. Se houver um bloqueio, explique exatamente o que ficou pendente.

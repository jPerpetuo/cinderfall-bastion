# Cinderfall Bastion · trabalho em paralelo

Confira `git status -sb`, `git branch --show-current` e `git worktree list` antes de editar. Cada tarefa usa uma pasta própria. Preserve mudanças de terceiros. Se estiver na pasta errada, abra a pasta correta ou use um clone separado. Não troque a branch de uma sessão em uso.

| Branch | Pasta sugerida | Responsabilidade |
| --- | --- | --- |
| `main` | `cinderfall-bastion` | Versão pública. O Pages publica `docs/`. |
| `integration` | `cinderfall-integration` | Codex reúne as mudanças, testa e prepara o HTML final. |
| `codex/optimization` | `cinderfall-optimization` | Codex mede e otimiza o motor, preservando o comportamento. |
| `claude/3d-assets` | `cinderfall-3d` | Claude cuida dos modelos e pesos indicados na tarefa 3D-01. |

**Leia primeiro** [tarefas](TASKS.md) e a seção relevante da [arquitetura](ARCHITECTURE.md). Para modelos, consulte também o [contrato de assets](ASSET_CONTRACT.md) e as [instruções para Claude](CLAUDE.md). Responda ao usuário em português brasileiro.

## Começar em outra máquina

Escolha **uma** branch por cópia. Exemplo para a equipe de arte em um diretório novo.

```sh
git clone --branch claude/3d-assets https://github.com/jPerpetuo/cinderfall-bastion.git cinderfall-3d
cd cinderfall-3d
git fetch origin
npm install --ignore-scripts --no-package-lock
npm test
```

No checkout já preparado, use a pasta da sua branch. Instale as dependências só se faltarem. Node 24 e Three.js 0.180.0 foram usados na preparação. Em PowerShell, use `npm.cmd` se a política local bloquear `npm.ps1`. Para outra frente, substitua a branch e o nome da pasta no exemplo.

## Limites de edição

- **Arte** edita `bestiary.py` e entrega `bestiary.js` regenerado. Os demais personagens e o formato de exportação ficam estáveis nesta etapa. Peça revisão do contrato antes de mudar a interface do rig.
- **Motor** começa pelo perfil de desempenho. Priorize `graphics.js`, `webgpu-visibility.js`, `temporal-gl.js`, `effects.js` ou `architecture.js` de acordo com a medição. Não altere a geometria para produzir ganhos artificiais.
- **Integração** coordena mudanças que cruzam as duas áreas, incluindo `fiends.js`, `beasts.js`, `battle.js`, `build.cjs`, contratos, testes e documentação compartilhada. Informe dependências na entrega da tarefa para evitar edições simultâneas.
- Não edite o HTML empacotado à mão. Nas branches de trabalho use `npm test` ou `npm run build`. Só a integração gera `docs/index.html` e `docs/assets/` com `npm run build:pages` antes de uma versão jogável.
- Cada pasta tem seus próprios `node_modules/`, `work/` e `outputs/`. Não versione esses diretórios, cenas `.blend`, logs, chaves, capturas privadas ou pacotes de terceiros.
- Evite despejar bundles no chat. Use `git diff --stat`, selecione os fontes e compare contagens ou hashes. Não abra `bestiary.js` e `docs/index.html` inteiros para leitura humana.

## Entrega e integração

1. Antes de abrir uma tarefa nova, atualize as referências remotas e compare sua branch com `origin/integration`. Se houver divergência, coordene a atualização preservando os commits em andamento. Para um ciclo novo use avanço rápido quando possível.
2. Faça commits pequenos e explícitos na branch responsável. Não use push forçado. Envie apenas a branch de trabalho quando autorizado. A revisão deve ter `integration` como destino. Não publique em `main` a partir de uma branch de trabalho.
3. Inclua escopo, arquivos, testes, medidas antes/depois, limitações e dependências na descrição da entrega. O responsável pela integração mantém [TASKS.md](TASKS.md). As sessões não compartilham a conversa.
4. Integre uma frente por vez. Reexecute os testes entre elas. Em caso de conflito em dados gerados, reconcilie primeiro os fontes e refaça a exportação. Nunca combine trechos de base64 manualmente.
5. Na integração, verifique o contrato contra a base anterior à mudança, rode `npm test` e confira `git -c core.whitespace=cr-at-eol diff --check`. Para publicar, rode `npm run build:pages`. O HTML offline é independente. A versão web inclui `docs/index.html` e os arquivos versionados de `docs/assets/`. Faça commit do conjunto verificado antes de promover para `main`.
6. Confira o commit e o deploy do Pages após a publicação autorizada. Registre separadamente o que foi testado em hardware. Não abra o navegador do Codex para executar o jogo sem nova orientação do usuário. Os testes Node não demonstram FPS, qualidade visual nem funcionamento em GPU real.

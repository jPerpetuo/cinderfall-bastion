# Claude · modelagem e rig de Cinderfall Bastion

Leia [AGENTS.md](AGENTS.md), [ASSET_CONTRACT.md](ASSET_CONTRACT.md), [ARCHITECTURE.md](ARCHITECTURE.md) e a tarefa 3D-01 em [TASKS.md](TASKS.md). Trabalhe em português com o usuário. Mantenha comentários no código em inglês, seguindo os fontes existentes.

## 3D-01 · Reaper, Seer e Warden

A autorização inclui os três personagens do Blender sobre a base `4b2b05f`. Aplique os critérios de [TASKS.md](TASKS.md) aos três. As orientações específicas do Reaper seguem abaixo.

Abra a pasta da branch `claude/3d-assets`. Confira `git status -sb` e `git branch --show-current`. Em outra máquina, siga o clone dedicado descrito em AGENTS.md. Não troque a branch da pasta de outro agente.

O Reaper é um inimigo de curta distância. Na cena do Blender ele aparece como **Ravager**. A direção de arte combina massa muscular, tendões tensionados, placas de queratina e um núcleo emissivo que o jogador deve reconhecer durante a luta. Crie anatomia original coerente com a fundição marciana. Preserve a leitura da silhueta, o contraste dos órgãos e a antecipação dos golpes.

1. Faça uma avaliação curta do modelo atual e escolha as falhas visuais mais importantes que puder demonstrar. Use vista frontal, perfil e três quartos. Compare o mesmo enquadramento antes e depois.
2. Melhore o desenho da cintura escapular, a continuidade entre peitoral e braço e o volume na flexão do cotovelo. Confira também a separação da mandíbula e do pescoço. Priorize formas que continuem legíveis à média distância. Evite adicionar detalhe invisível em jogo.
3. Revise os pesos em `beast()`, sobretudo a vizinhança dos ossos em `adj` e a criação de grupos em `mesh()`. Confira a pose de repouso, guarda cruzada, carga, varredura, salto, reação ao impacto e queda. Observe a influência máxima de dois ossos por vértice. Preserve os pivôs do runtime.
4. Use `bestiary.py` como fonte reproduzível. Alterações manuais no `.blend` servem para experimentação e precisam ser reproduzidas pelo gerador para chegar ao jogo. Não substitua a cadeia de exportação por outro formato. Verifique as variantes normal, queimada e pálida do Reaper em `fiends.js`.
5. Faça a primeira melhoria concreta de modelagem e pesos. Se uma pose exigir mudança de código no motor, registre a necessidade para integração e continue as correções independentes.

## Fluxo de trabalho

```sh
git status -sb
git branch --show-current
git rev-parse origin/integration
npm run rig:check -- --base=origin/integration
npm run rig:export -- --base=origin/integration
```

Faça uma exportação de referência antes de editar. Cada execução de `rig:export` copia o gerador para uma pasta nova em `work/bestiary-…/`. Abra o `Bestiary.blend` dessa pasta para inspeção. O exportador substitui o `bestiary.js` da branch somente após a validação. O comando também exibe o caminho do novo diretório. Se necessário, configure `BLENDER_BIN` com o caminho do executável do Blender 5.3.1. Não execute o gerador em cima de uma cena manual ainda não salva.

Depois de trabalhar em `bestiary.py`, execute novamente os comandos abaixo. Se o remoto avançou, use o ID de base anotado no começo da tarefa.

```sh
npm run rig:export -- --base=origin/integration
npm run rig:check -- --base=origin/integration
npm test
git diff --stat
git -c core.whitespace=cr-at-eol diff --check -- bestiary.py
```

Sem acesso ao Blender ou ao remoto, identifique a limitação, faça o que estiver ao seu alcance e informe exatamente quais validações faltam. Não invente medições nem publique um pacote desatualizado. Se faltar a referência `origin/integration` em um clone de branch única, obtenha-a com `git fetch origin refs/heads/integration:refs/remotes/origin/integration` ou use o commit base confirmado.

## Entrega

A alteração de produção do piloto deve se concentrar em `bestiary.py` e `bestiary.js`. Não mude o motor, colisões, ataques, outras espécies, visor ou `docs/index.html`. Não envie a cena gerada para o Git. Mantenha imagens de comparação e estudos em `work/` e apresente-as ao usuário se disponíveis.

Informe o diagnóstico, o que mudou em geometria e pesos, as contagens por superfície e as limitações de avaliação. Registre os resultados das verificações e o commit na branch de arte. A revisão tem como destino `integration`. Não faça merge nem publique o jogo.

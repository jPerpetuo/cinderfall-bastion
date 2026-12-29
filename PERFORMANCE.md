# Cinderfall Bastion · HUD e desempenho em 1080p

Comparação entre a base `9c7e968` e o motor `1e92422`. Os modelos exportados são os mesmos. A versão do Reaper em desenvolvimento pelo artista deve ser medida separadamente quando chegar à integração.

## Resultados locais

Chrome instalado em modo headless, RTX 5060 Ti, WebGPU ativo, High a 1920 × 1080 com escala de 100%. O High anterior usava Hybrid. O atual usa TAA com nitidez adaptativa. A carga da GPU variou durante as medições. As durações abaixo são observações em uma máquina, sem garantia de tempo de quadro em outro sistema.

| Medida | Base | Versão final |
| --- | ---: | ---: |
| HTML inicial da web sem compressão | 12.634.343 B | 23.040 B |
| Transferência na primeira navegação local | 5.998.244 B | 5.976.587 B |
| Transferência na segunda navegação local | 5.998.244 B | 8.547 B |
| Primeira abertura até o menu | 10,53 a 14,11 s | 6,59 s |
| Segunda abertura até o menu | 5,08 a 7,49 s | 4,01 s |
| Memória externa de buffers após coleta | 180,65 MB | 156,96 MB |
| Heap JavaScript após coleta | 13,17 MB | 13,32 MB |
| Chamadas WebGL médias por quadro no perfil | 322,6 | 263,7 |

O teste de carregamento usa HTTP local, gzip para HTML e JavaScript, cache de 10 minutos para assets e HTML sem cache. Simula a revalidação da página com assets inalterados. O GitHub Pages e a conexão do jogador podem produzir outros tempos e volumes transferidos. A redução de bytes no primeiro acesso é pequena. A economia principal vem do cache entre revisões de código. Os buffers externos vêm de `Runtime.getHeapUsage`. Essa medida não inclui toda a memória do processo nem a VRAM. As chamadas de desenho vêm de `renderer.info.render.calls` e não contam os comandos WebGPU.

## Combate contra o Warden

O teste usa proteção contra dano, alterna armas, salta e usa dash. Cada amostra cobre cerca de 15,2 segundos após aquecimento. O percentil 95 indica em quanto tempo 95% dos quadros foram apresentados ou atualizados pelo relógio do jogo.

| Execução com limite de 60 FPS | FPS médios | P95 | Pior quadro | Acima de 25 ms |
| --- | ---: | ---: | ---: | ---: |
| Base inicial | 59,59 | 16,8 ms | 120,9 ms | 1 |
| Base repetida antes da candidata | 56,80 | 26,6 ms | 139,6 ms | 59 |
| Base repetida com ordem invertida | 59,31 | 17,0 ms | 154,2 ms | 9 |
| Versão final, 911 quadros | 60,00 | 16,9 ms | 20,8 ms | 0 |

Com o limite do jogo desativado, a base variou entre 65,41 e 107,57 FPS. A execução final registrou 118,85 FPS. Uma das versões intermediárias só alcançou 55,31 FPS com a GPU sob carga. Mesmo no teste final houve quadros acima de 16,67 ms. A média de 60 FPS não equivale a um limite rígido por quadro.

## Decisões da implementação

- Munição, dash e armadura ficam no canto inferior direito. A mira, o aviso de ataques no chão e as marcas direcionais continuam ativos. A remoção do indicador do gancho permite verificar o alvo apenas ao disparar.
- O carregador baixa quatro pacotes independentes. O teste de ida e volta verifica os nomes, as referências e todos os dados descompactados contra os originais. O HTML offline segue autocontido. As texturas e os sons são sintetizados em execução.
- O modo High usa TAA e nitidez adaptativa. O modo Ultra e a seleção manual Hybrid mantêm a multiamostragem. SMAA e o TAA de contingência em GLSL são alternativas. Preservamos a troca de qualidade e os ajustes personalizados.
- O mundo usa uma única luz com sombra. A arma ganha seu próprio mapa no nível máximo de sombras. Os flashes, projéteis e explosões reutilizam luzes sem sombra. A munição usa dois lotes transparentes. A carcaça dos tanques é desenhada em conjunto até haver fragmentos em movimento.
- Pilares, passarelas, chuva e detritos já usavam lotes, instâncias ou partículas. Uma fusão global tornaria a seleção por setor e distância menos eficaz. O gerador do cenário e as malhas dos personagens permanecem intactos.
- As variantes do Reaper compartilham atributos fixos. Materiais representativos mantêm os programas de pele compilados. Os efeitos reutilizam dados de partículas e fumaça. Os sons continuam usando buffers de áudio em cache, com limite de 48 vozes posicionais e até 56 disparos sonoros simultâneos no total, além das camadas contínuas. Cada reprodução ainda exige uma fonte de áudio descartável.
- O teste de campanha separa o sorteio de IDs dos objetos gráficos do sorteio de combate e usa movimento lateral no último encontro. Alterar lotes deixava o bot estacionário exposto a uma sequência diferente de ataques. Os critérios de 15 eliminações e cinco encontros foram mantidos. O balanceamento do jogo permanece inalterado.

## Reprodução

Com as dependências de desenvolvimento disponíveis, rode `npm test`, `npm run test:pages` e `npm run rig:check`. A integração usa `npm run build:pages`. Os comandos abaixo exigem Playwright e Chrome instalados e devem ser executados um de cada vez.

```sh
node tools/startup.cjs work/site
node profile.cjs Bastion
node stress.cjs high
node options-test.cjs
```

Para repetir a base, copie o HTML offline da revisão anterior para `outputs/Cinderfall-Base.html` e use `node profile.cjs Base` e `node stress.cjs high Base`. O teste de abertura da base aceita o diretório HTTP anterior como argumento. A comparação de chamadas usa a mesma instrumentação nos dois arquivos.

## Paredes e Reaper animado · prévia de 28/12/2026

Chrome headless em GitHub Actions, WebGL 2, SwiftShader por CPU, High, TAA em GLSL e 1920 × 1080 a 100%. `tools/reaper-profile.cjs` usa a Foundry, câmera e semente fixas, primeiro Reaper em cena e simulação em passos de 1/60 s. Após a carga e dois quadros de aquecimento, mede dez quadros, cinco com atualização da sombra do cenário. A leitura de um pixel força a conclusão do trabalho de renderização. Cada par rodou sequencialmente no mesmo executor. Os dois pares usaram máquinas distintas.

| Alteração | Média por quadro | Mediana | P95 | Chamadas médias | Triângulos na sombra do cenário quando atualizada |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Antes das paredes](https://github.com/jPerpetuo/cinderfall-bastion/actions/runs/52410120894/job/162119815251) · `d0a8a34` | 12.987 ms | 12.984 ms | 13.108 ms | 265,2 | 290.824 |
| Paredes · `f7bd3fa` | 13.074 ms | 13.057 ms | 13.214 ms | 265,2 | 326.816 |
| [Arte integrada, sem clipes](https://github.com/jPerpetuo/cinderfall-bastion/actions/runs/52410384590/job/162120693549) · `c2dfd9e` | 12.789 ms | 12.784 ms | 12.871 ms | 265,2 | 326.816 |
| Clipes e ataques · `0966efc` | 12.872 ms | 12.871 ms | 12.940 ms | 266,0 | 326.816 |

A sombra ganhou 35.992 triângulos por atualização (+12,4%). O tempo médio do par das paredes subiu 0,7%. No par com a mesma arte, a ativação dos clipes e ataques acrescentou 0,6% ao tempo médio. A amostra é pequena e o P95 coincide com o maior tempo observado. O custo de rasterização em software domina esses números. A meta de 16,67 ms em hardware físico com WebGPU continua pendente. Compare somente as linhas do mesmo par. A comparação mede a abertura da luta, sem uma sequência longa de ataques.

[CPU e carregamento](https://github.com/jPerpetuo/cinderfall-bastion/actions/runs/52410670514) em testes separados

- AMD EPYC 7763, Node 24.24.0. A mediana do custo de pose, hierarquia e matrizes por Reaper passou de 11,54 para 8,57 µs. Foram três rodadas de aquecimento e doze rodadas alternadas com 4.800 atualizações cada. Esse tempo exclui IA, áudio e renderização.
- O HTML offline passou de 13.851.752 para 15.185.719 bytes. No servidor HTTP local, o pacote de animação transferiu 406.720 bytes na primeira carga. O total transferido passou de 7.049.588 bytes a frio para 8.574 com cache. Com o mesmo cache, os cinco pacotes e o motor não precisaram de nova transferência.
- Para repetir, compile uma cópia de cada revisão com `npm run build`. Passe os caminhos dos dois HTML, primeiro a base, a `node tools/reaper-cpu.cjs` e a `node tools/reaper-profile.cjs`. Para o perfil visual use Playwright com Chrome instalado. O teste bloqueia captura do ponteiro apenas na cópia de medição.

## Celular · prévia de 29/12/2026

O celular abre na predefinição Mobile. Ela usa modelos um nível abaixo, menos lâmpadas simultâneas, sombras de 512, SMAA e resolução adaptativa. **Nenhum aparelho real foi medido.** Os números abaixo vêm do Chrome sem tela na RTX 5060 Ti, com tela de 844 × 390, densidade 3 e toque emulado.

| Cena | Triângulos no Low anterior | Triângulos no Mobile | Chamadas |
| --- | ---: | ---: | ---: |
| Arena | 1,38 mi | 0,74 mi | 256 → 245 |
| Arena, de costas para o portal | 1,30 mi | 0,71 mi | 194 → 185 |
| Barril de perto | 1,89 mi | 0,75 mi | 252 → 217 |
| Slag Vault | 1,15 mi | 0,58 mi | 153 → 151 |
| Cryo Vault | 1,21 mi | 0,72 mi | 152 → 148 |
| Passagem | 1,94 mi | 1,04 mi | 231 → 201 |

A contagem inclui as sombras refeitas naquele quadro. Memória de buffers após coleta: 193 MB antes, 169 MB agora. Com o processador limitado a um quarto da velocidade, a abertura levou 13,7 s. O material com mais variáveis entre shaders ocupa 11 vetores dos 15 garantidos pelo WebGL 2, o maior uso de uniformes é 141 vetores e o de texturas é 10.

No PC, os tanques passaram a projetar sombra com um tambor de 18 lados dentro da casca. A arena no High foi de 2,32 para 2,01 milhões de triângulos, com imagem equivalente e sem mudança clara no tempo por quadro nesta máquina.

Ao testar num aparelho, anote o modelo, o navegador, a resolução mostrada em Settings e o contador de quadros depois de dois minutos de combate. O aquecimento só aparece com o tempo.

## Rodada de otimização · 29/12/2026

RTX 5060 Ti, i5-12600KF, Chrome sem tela, WebGPU ativo, 1920 × 1080. A base é o `e083d18`. Havia outros programas usando a placa, então a tabela traz o décimo percentil de 60 quadros por cena, com as duas versões medidas em alternância. O tempo de GPU soma as passadas WebGL e WebGPU.

| Cena e preset | GPU antes | GPU agora |
| --- | ---: | ---: |
| Arena, High | 4,5 a 5,0 ms | 2,9 a 3,1 ms |
| Reapers de perto, High | 6,5 ms | 3,0 ms |
| Parede oeste, High | 6,0 ms | 2,7 ms |
| Slag Vault, High | 4,2 a 5,1 ms | 2,3 a 2,9 ms |
| Arena, Ultra | 7,4 ms | 5,1 ms |
| Slag Vault, Ultra | 6,1 ms | 4,5 ms |
| Arena, Low | 2,2 a 2,5 ms | 1,6 a 1,8 ms |

O processador ficou no mesmo patamar, entre 4 e 6 ms por quadro na arena. A primeira abertura foi de cerca de 11,5 para 10,1 s. As seguintes, com os shaders em cache, levam perto de 5,5 s, sem comparação com a base. Memória de buffers em JavaScript: 193 MB, igual. **Nenhum notebook sem placa de vídeo foi medido.**

O que mudou:

- **Profundidade antes da cor.** `prepass.js` desenha as peças sólidas grandes e a arma uma vez sem cor. O material iluminado roda só no que fica à vista. Foi o maior ganho.
- **Luzes que saem cedo.** Face virada para o outro lado e lâmpada apagada não calculam brilho nem sombra. O mapa de sombra é lido em nível fixo, o que permite ao driver pular o trecho. A penumbra usa nove amostras e o resto usa cinco.
- **Névoa e reflexo só onde a arma não cobre.** A composição passou para depois da arma, no fundo do teste de profundidade.
- **Só o que está na tela.** Os lotes de peças e os tanques mandam apenas as cópias visíveis, também com WebGPU.
- **Abertura em paralelo.** Os shaders das câmaras vão para o driver enquanto armas e inimigos são montados. As luzes pontuais usam um laço de verdade em vez de dez cópias. O ruído dos materiais saiu do WebGPU, onde a espera custava mais de um segundo.
- **Máquina fraca.** A primeira abertura lê o nome do chip. Vídeo integrado começa em Low, ou em Medium se for um dos fortes, com anisotropia 4. A resolução adaptativa vem ligada em Low, Medium e High.

A imagem foi comparada pixel a pixel com a base em High, Medium, Low, Ultra e sem WebGPU, com a mesma semente. As diferenças ficam nos inimigos e efeitos em movimento. No Low há duas lâmpadas de facho e três pontuais acesas por vez, em vez de três e cinco, e o fundo do Slag Vault fica um pouco mais escuro.

Para repetir em hardware próprio, meça com um programa de cada vez. Render por software (SwiftShader) ocupa todos os núcleos por minutos e não deve rodar em máquina de uso diário.

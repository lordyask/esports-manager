# TTT · First Journey · P00 Technical Foundation

**Checkpoint local para o Game Director e Nox.** O ambiente opt-in separa a persistência e os arquivos de transferência da linha experimental. Os dados, o motor e as regras jogáveis continuam os da base. Este pacote permite testar mudanças futuras com dados sintéticos. A aprovação de parâmetros de design e dos próximos pacotes continua independente.

## Base e proveniência

- O workspace disponibilizado nesta execução estava sem checkout. A auditoria usou um clone novo em `/workspace/ttt-auditoria`, remote `https://github.com/lordyask/esports-manager.git`. Branch inicial `main`, HEAD e tracking `b80d12eba34a9561926875ac954969e6efc17b4e`. Status inicial limpo, inclusive não rastreados. Havia uma worktree nesse clone. Foram consultados 28 refs remotos, incluindo o ponteiro de branch padrão, e sete tags.
- O deployment `github-pages` **8309981202**, com status `success`, associa diretamente esse SHA à URL pública. O HTML servido tinha o título “NEXUS — Beta 2.1.6 · Doca V2 e Arena Premium”. A tag `v2.1.6-beta` resolve para `754d8c059c60a420678755c4b46cfcc095d9b267`, onze commits antes. [Execução de Pages](https://github.com/lordyask/esports-manager/actions/runs/47525087246)
- A baseline terminou antes da edição dos fontes. A worktree da candidata é `/workspace/ttt-p00`, branch local `dev/ttt-beta-3.0-p00-foundation`, pai igual ao SHA publicado. Para obter o SHA que contém este relatório, use `git log -1 --format=%H -- docs/P00_REPORT.md` dentro da worktree. O manifesto da entrega externa também contém esse SHA.
- Linux, Git 2.56.1, Node 24.22.3, npm 11.19.1. `package-lock.json` v3, Next 16.4.6, React e React DOM 19.3.1, TypeScript 7.0.2 e fake-indexeddb 6.2.6. Next exporta HTML e bundles por webpack. Pages executa npm ci, suíte, typecheck, build com base path, upload do artefato e deploy em push à main ou acionamento manual. Nenhum desses gatilhos foi acionado pelo P00.

## Inventário de engenharia

Símbolos abaixo referem-se à baseline publicada. Os dados oficiais continuam pertencendo ao domínio que hoje os valida.

| Área | Entrada, saída e dono atual | Reaproveitamento e lacuna |
|---|---|---|
| Fundação e mercado | `lib/first-access.ts#registerCircuit` valida a inscrição; `lib/game.ts#validateDraft` recebe cinco IDs únicos de `data/catalog.json`, papéis, agentes e IGL. `lib/career.ts#startCircuitCareer` fixa a ordem em `career.roster`. | Reutilizar identidade e validação; adaptar inscrições para vínculos e disponibilidade. O catálogo tem 24 candidatos. Os sete NPCs de cinco atletas de `data/opponents.json` são carregados por `opponentFor/opponentProfiles`, com perfis próprios e atributos fixos. Prefixos A:/B: identificam atores na partida. Slot da competição, clube, pessoa e ator precisam de identidades distintas no mercado futuro. |
| Calendário e competição | `career-state.ts#currentFixture/dayClosed/validateCareer`, `career.ts#advancePreview/advanceCareer/startCareerMatch/acceptCareerResult`, `circuit-state.ts#standings/finishCircuit`, `circuit.ts#acceptNpcResult`. De dia, agenda, seed e elenco saem sessão, classificação e resultados. | Reutilizar as travas de dia, treino e partida, os critérios existentes e o snapshot do confronto. Hoje a carreira competitiva v2 guarda um ciclo de 28 dias; `user` é slot especial e a estreia própria habilita oportunidades. Calendário longo, edições, séries e regras futuras precisam de contrato explícito. |
| Economia institucional | `club-finance.ts#clubFinance/cashCents/financeOutlook` reconstrói contratos e extrato em centavos a partir dos dias fechados, elenco, colocação, patrocínio e Staff. | Saldo deriva do extrato. Inscrição, folha, operação e receitas têm IDs de lançamento. Projeção e bônus condicional não são dinheiro recebido. Crédito de compra de armas pertence a `src/economy.ts` e às contas da sessão; não conectar essas duas unidades monetárias. |
| Atividade diária e treino | `career.ts#trainCareer` consome a oportunidade e registra recibo do dia. `development.ts#growthFor/previewTraining/validateDevelopment` usa atributos, XP residual e familiaridade por agente. `career-state.ts#careerDevelopment` reconstrói evolução validando recibos. | Preservar a fonte única e a validação de uma ação disponível. Não existe contrato comum para disponibilidade bilateral, descanso e estamina pessoal persistente. OVR do catálogo é um campo; `app/beta.tsx#playerView` calcula a exibição treinada pela média dos oito atributos. Aptidões por função têm pesos próprios. Hoje o potencial limita a soma a potencial × 8 e também afeta XP por sessão. OVR e cap futuros exigem especificações separadas. |
| Motor, mapa e NPCs | `src/seed.ts#matchSeed/roundSeed`, `game.ts#previewRound/advanceSession`, `lib/worker.ts`, `simulation.ts#simulateRound`, `src/doca-v2.ts`, `src/ai.ts`, `lib/club-policy.ts#clubPlan`. Da revisão, perfil, contas, planos e seed saem eventos ordenados, estado RNG, equipamento, compras e resultado. | Manter o snapshot, identidade da partida e ordem dos eventos. A geometria é `doca-v2-central-2`, política atual r7, motor 0.6.1. `src/content.ts` mapeia revisões anteriores. NPCs usam o mesmo simulador. Repetir um comando idêntico não repete a rodada. Prévia tática pode consultar o plano sem consumir sorteio. |
| Persistência e histórico | `storage.ts#commitWorkspace/loadWorkspace` lê, compara revisão e grava `{revision,text}` em transação. `game.ts#decodeSave/prepareImport`, `history.ts#readHistory/mergeHistory`, `archive.ts#readArchive/rescueArchive` verificam formato, referências, digest e limites. | Save schema 6; carreira v2, circuito v1; histórico schema 1, até 20 partidas, arquivos até 64 MiB. Versão do banco, schema, regras, motor e conteúdo têm funções diferentes. As versões congeladas em `legacy/` fornecem decodificadores; os leitores antigos de IndexedDB não são o caminho de inicialização atual. |
| Integração visual TTT | `app/page.tsx` inicia ProgressReset e Beta; `app/beta.tsx` coordena sessão, navegação e worker. Central, composição, prévia e relatórios delegam a componentes em `app/`. | Manter controles, destinos e leitura dos dados reais. A etapa visual depende dos tokens, logo e QA do design, separadamente. Nenhuma arte, regra, estilo ou layout foi editado aqui. |

## Persistência e fronteira do laboratório

Usar perfil descartável e origem de loopback exclusiva. A origem inclui protocolo, host e porta. `NEXT_PUBLIC_TTT_ENV=p00` é lido **na build**. O seletor ausente mantém o comportamento público; valor desconhecido produz erro. Abrir o bundle estável em uma sessão real continua sendo abrir o jogo estável. Um nome de branch ou uma pasta de URL não fornece isolamento.

| Superfície | Estável | P00 |
|---|---|---|
| IndexedDB atual e de legado | `esports-manager-beta-1.1`, `esports-manager-beta` | Os dois nomes recebem `ttt-p00.`. O código abre versão 2; o teste conserva um sentinela estável no legado ainda em versão 1. |
| Stores e reset | `workspace/active`, `rollouts/general-progress-reset-2026-11`; reset confirmado limpa somente workspace nos dois bancos da linha e grava `done`. | Mesmas stores, exclusivamente nos bancos experimentais. Controle de revisão e recuperação de bytes ilegíveis continuam no caminho existente. |
| Preferências e sinalização entre abas | localStorage `nexus.ui.motion`; BroadcastChannel `nexus.progress-reset` | Ambos recebem o prefixo. A mensagem solicita releitura do banco da própria linha. |
| Service worker, Cache Storage, cookies, sessionStorage | Auditoria dos caminhos ativos não encontrou uso aplicativo. O manifesto possui scope/start_url no base path. O bundle de simulação é um Web Worker. | Mesma configuração. Chromium verificou zero registros SW, zero caches e cookies vazios nas duas origens de teste. Recursos HTTP e cache do navegador permanecem próprios da origem/perfil. |
| Arquivos | Save e histórico JSON, relatórios CSV, cópia original do Acervo, diagnóstico e recuperação. | Downloads recebem prefixo de nome. Saves e históricos normais recebem envelope de transporte `ttt-p00-transfer-v1`; o conteúdo interno continua validado pelo codec existente. Arquivo cru estável é recusado no importador experimental; a baseline recusa o envelope. CSV, diagnóstico, backup bruto de recuperação e original do Acervo conservam a finalidade de consulta/preservação. O diagnóstico experimental informa `environment: ttt-p00`. |

O envelope é identificação de compatibilidade, sem pretensão de autenticação ou criptografia. Mantêm-se validação interna e limite de payload. Uma futura conversão autorizada deve preservar original exportável, trabalhar em cópia, validar catálogo, IDs, versão, limites e digest, apresentar perdas e pedir confirmação antes da troca atômica. Versão desconhecida ou referência inválida aborta a operação. Rollback de código e restauração consentida de dados são procedimentos independentes.

## Contratos propostos para os próximos pacotes

Proposta para revisão, sem schema de produção nem migração nesta branch.

| Contrato | Referências e responsabilidades |
|---|---|
| Carreira, catálogo e vínculos | `careerId` possui revisão de persistência e versões independentes de schema, catálogo, regras e engine. `orgId` identifica a organização; `slotId` sua vaga em uma edição. `athleteId` é estável através de transferência; `agentId` e `mapId` apontam ao catálogo versionado. Contrato de atleta referencia clube e período de validade. |
| Agenda e competição | `dayId` e data interna dão ordem às operações. `eventId/editionId` definem competição e instância; `seriesId` reúne confrontos. No início, congelar participantes, elegibilidade, mapa, estratégia e regras com referência à seed derivada. Resultados concluídos mantêm snapshot e recibos. |
| Trabalho diário | `unitId/activityId` identifica unidade e execução, com participantes, alvos, disponibilidade e dia. XP carrega alvo e residual; estamina individual guarda desgaste e recuperação separados do OVR, familiaridade e potencial. Validar oferta e aceite dos dois participantes antes de consumir disponibilidade. |
| Operação e finanças | `operationId` estável liga comando, revisão esperada e recibos. Futuro fechamento deve confirmar resultado, XP, desgaste, recuperação diária e lançamentos financeiros juntos. Retry do mesmo conteúdo retorna o recibo; conflito de revisão ou conteúdo não aplica parcialmente. Saldo e classificação são derivados; orçamento futuro, premiação condicional e ganho de XP previsto são projeções. |

**Checkpoints propostos.** Capturar a carreira antes de inscrever, antes de comprometer uma atividade e entre rounds. Validar reentrada após interrupção antes/depois do commit e conflito entre abas. No fechamento do dia, uma chave por carreira/dia evita dupla recuperação; no confronto, série/partida/rodada e revisão evitam duplo resultado. O CAS atual de workspace e o replay idempotente de round são reaproveitáveis. Um recibo unificador dos domínios futuros ainda depende de projeto. Conferir a IA com os mesmos participantes, informação disponível, duas ordens de equipe, seed e compras; comparar sequência integral e streams de RNG em vez de somente o vencedor.

## Aceite e evidências

| ID | Resultado | Prova |
|---|---|---|
| T01 | PASS | Deploy confirmado por SHA e HTML. Worktree candidata local sobre o mesmo commit. Auditoria final da main limpa. |
| T02 | PASS nos comandos existentes | Baseline, candidata default e candidata em modo P00 passaram 301/301 testes no mesmo runner Node. Typecheck e build estática com base path passaram na baseline e no modo P00; check de assets, manifesto e worker passou em ambos (21 bundles JS). Lint independente: NOT RUN, não existe script lint. |
| T03 | PASS na amostra | Fixtures sintéticas da própria revisão, lados A/B, seeds 17/73, Finta para B. SHA-256 de resultado integral, eventos em ordem e estado RNG idênticos em cada par. Árvores Git `src`, `legacy` e `data` sem diferenças. |
| T04 | PASS | Carreira `p00-synthetic`, seed 7331, cinco atletas, treino do atributo 0, avanço ao evento, partida oficial de 17 rounds com plano próprio e política NPC real. Hash do workspace concluído nas duas árvores: `2de7ad86d6834b30bbe31dff2825db5faba6ec5028467230b56f5374e4b983d3`. Calendário, finanças, desenvolvimento e histórico comparados separadamente. |
| T05 | PASS | Após round 3, gravação revisão 1, leitura e igualdade integral, rejeição de escrita obsoleta e continuação até revisão 2. Reenvio idêntico do primeiro comando não duplica rodada. |
| T06 | PASS | Inscrição e alteração de preferência em Chromium, bancos e origens distintas. No host B foram plantados bancos estáveis com dados sintéticos para detectar acesso acidental. Reset experimental confirmou B vazio; cópias estáveis e versões mantidas. Hash lógico do sentinela antes/depois disponível no log de navegador. |
| T07 | PASS | Exportação/download e importação de save próprio pelas duas interfaces. Arquivo inválido, schema desconhecido e arquivo da outra linha rejeitados, sem mutação do registro ou revisão. Histórico concluído exportado e lido no teste de domínio. |
| T08 | PASS no Chromium; Android físico NOT RUN | Desktop e largura móvel 390×844. Inscrição, Central, Equipe → Agentes, preferências, arquivos e reset. Verificação de overflow horizontal e superfícies do navegador. Não havia dispositivo Android; este resultado não certifica o navegador nativo em hardware. |
| T09 | PASS no diff | Sem mudança de dependências, lockfile, workflows, manifesto, assets públicos ou conteúdo mecânico. Harness cria dados sintéticos e encerra o contexto do navegador. Sem push, PR, deploy ou release. Não foi solicitado scanner externo de dependências. |

Comandos bem-sucedidos retornaram 0. A instalação inicial da baseline falhou ao escrever cache npm no diretório pessoal; repetida no cache gravável de /tmp, funcionou com o mesmo lock. Uma primeira chamada de check-export omitiu PAGES_BASE_PATH e detectou divergência do manifesto: a repetição com o base path real passou. Nenhuma dessas correções exigiu mudar fontes. Os TAP completos, stdout de build/typecheck, hashes e saída de Chromium acompanham a entrega local.

## Reprodução

Requer Node 24, npm e dois diretórios de trabalho. Abaixo, BASE e CAND apontam para as respectivas worktrees. Use shell novo, com NEXT_PUBLIC_TTT_ENV ausente para a baseline. Os servidores de validação devem ouvir somente em loopback; o teste de navegador usa portas fixas e contexto descartável.

```sh
BASE=/workspace/ttt-auditoria
CAND=/workspace/ttt-p00
cd "$BASE"
npm ci --cache /tmp/ttt-npm --no-audit --no-fund
npm test
npm run typecheck
PAGES_BASE_PATH=/esports-manager npm run build
PAGES_BASE_PATH=/esports-manager node scripts/check-export.ts
cd "$CAND"
npm ci --cache /tmp/ttt-npm --no-audit --no-fund
npm test
NEXT_PUBLIC_TTT_ENV=p00 npm test
NEXT_PUBLIC_TTT_ENV=p00 npm run typecheck
NEXT_PUBLIC_TTT_ENV=p00 PAGES_BASE_PATH=/esports-manager npm run build
PAGES_BASE_PATH=/esports-manager node scripts/check-export.ts
node validation/p00/regression.mjs "$BASE" > /tmp/ttt-stable.txt
NEXT_PUBLIC_TTT_ENV=p00 node validation/p00/regression.mjs "$CAND" > /tmp/ttt-lab.txt
cmp /tmp/ttt-stable.txt /tmp/ttt-lab.txt
cmp validation/p00/reference.txt /tmp/ttt-stable.txt
```

Servir cada `out` em `/esports-manager/`. Exemplo para diretórios temporários novos:

```sh
A=$(mktemp -d)
B=$(mktemp -d)
ln -s "$BASE/out" "$A/esports-manager"
ln -s "$CAND/out" "$B/esports-manager"
python -m http.server 8731 --bind 127.0.0.1 --directory "$A" &
PID_A=$!
python -m http.server 8732 --bind 127.0.0.1 --directory "$B" &
PID_B=$!
NEXUS_PLAYWRIGHT=/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs node validation/p00/browser.mjs
kill "$PID_A" "$PID_B"
```

Os caminhos de Playwright e Chromium podem ser fornecidos por `NEXUS_PLAYWRIGHT` e `NEXUS_CHROMIUM`. O teste de domínio fixa a hora de início exclusivamente no snapshot sintético para que metadados de relógio sejam comparáveis; o PRNG e a sequência de eventos continuam os reais.

## Arquivos da mudança

- `lib/local-environment.ts` seleciona os nomes e define a fronteira dos arquivos. `lib/progress-reset.ts` usa esses nomes nos dois bancos antes de qualquer abertura.
- `app/progress-reset.tsx` isola o canal entre abas. `app/beta.tsx` isola preferência, diagnóstico e transferência. `app/history-panel.tsx` identifica downloads e encapsula somente o histórico JSON.
- `test/progress-reset.test.ts` e `test/storage.test.ts` exercitam a mesma configuração ao preparar suas fixtures. `validation/p00/regression.mjs`, `reference.txt` e `browser.mjs` são provas executáveis e referência de comparação.
- Este relatório registra os contratos, limites, resultados e reprodução. Nenhum plano experimental foi incorporado ao motor.

## Reversão e decisões para o próximo pacote

A referência de retorno é o SHA público acima. Basta voltar a usar o checkout estável e o perfil estável. Para conservar a candidata fora desta máquina, aplicar o patch entregue sobre essa base ou guardar a branch/backup local. Somente após a revisão e a preservação das evidências, o responsável pode remover a worktree experimental e arquivar ou descartar sua branch. Não executar reset na main nem limpar o armazenamento global. Dados sintéticos podem ser retirados descartando exclusivamente o perfil de laboratório; backups de origem e arquivos reais não participam desse procedimento.

**P01 — Organization & Market.** Obter catálogo e direitos de uso, fechar distinção org/slot (incluindo NIGHTFALL), regras de vínculo e disponibilidade. Validar integridade primeiro com uma amostra sintética. Os 85 atletas propostos, mercado de 30 e 12 clubes não estão disponíveis como população homologada. Não preencher lacunas com clones do catálogo atual.

| Dependência futura | Decisão antes de implementar |
|---|---|
| P02 Competitive Journey | Calendário aprovado de 71 dias, 01/01 a 12/03/2027. Fechar formatos, desempates e exceção opcional; mapear dia interno e identidade das edições. |
| P03 Economy & Sponsorship | Capital de 10 mil e parâmetros econômicos candidatos requerem reconciliação com contratos, livro-caixa, salários, prêmios e decisões de Elo/CP e XP oficial. |
| P04 Daily Team Activity / P05 Training Core | Contrato comum de dia, disponibilidade bilateral, IA, operação e fechamento. Homologar H4, Ranked 25/45/65, XP residual, estamina e efeito competitivo antes de integrar. |
| P06 Visual Integration | Direção TTT Hybrid aprovada; pendentes especificação final de logo, assets e QA Figma. |
| P07 Strategy Rework | Especificação dedicada e regressões próprias; manter como trilha separada. |
| P08 Integration & QA | Closed beta até 15, controle efetivo de acesso e comunicação sobre o ciclo dos saves. Namespace e perfil descartável não constituem controle de acesso a um produto publicado. |

**Decisão solicitada ao Game Director e a Nox:** revisar a fundação e os contratos propostos. A execução termina no checkpoint P00.

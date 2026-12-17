# Beta 3.0 — Incremento 02: Montagem do Elenco (Mercado Fundador)

Autorizado pelo Game Director em 16/12/2026 (TTT-INC-02 v0.1, passos 0–5), somente na Beta 3.0 e no TTT LAB.

## Fluxo
Organização confirmada → Mercado fundador (02/01): 30 atletas livres → o manager escolhe exatamente 5 → revisão com comparação → confirmação → Central de Comando com o elenco titular.

## Decisões vigentes
- **Economia: modo livre.** Sem dinheiro, salário, folha ou orçamento. `lib/b3/economy.ts` reserva `economy.mode = 'free' | 'budget'`; `budget` fica para depois e hoje apenas recusa.
- **Catálogo candidato do Nox v0.1, não homologado** (`data/b3/catalog.json`, id `ttt-fj-catalogo-fundador-candidato-v0.1`): 85 atletas, OVR médio 54,86 (45–63), 58 identidades reaproveitadas da Beta 2.1.6 e 27 inéditas. Substituiu o catálogo provisório gerado pela engenharia (gerador removido). A interface o identifica como não homologado até a homologação após o playtest. Fonte: JSON do Nox (sha256 `bf5f3bfc…834cf`) + familiaridade do CSV do Nox. Torque (J17, OVR 80) ficou fora desta jornada, preservado como candidato a Tiers superiores. O catálogo oficial o substitui trocando o arquivo; `validateCatalog` impõe as invariantes e `CATALOG.id` diferente do salvo causa reset informado.
- **Familiaridade de agentes:** estrutura da Beta 2 preservada, a tripla ordenada `main`, `second`, `third` (sem nível numérico armazenado; os valores 85/65/45/10 continuam derivados em `lib/game.ts`). Validação: três agentes existentes e distintos. Os 58 reaproveitados mantêm exatamente a tripla original. É exibida na ficha; sem buff nem alteração no motor.
- Oito atributos e OVR pela função existente `overall()` (`src/career.ts`). Seis funções preferenciais (Entry, Second Entry, Support, Anchor, Lurker, Main OP); IGL é responsabilidade adicional. Motor e Role Mastery intocados.
- Perfil do atleta (Mecânico, Tático, Estratégico, Comunicador, Competitivo, Versátil, Híbrido): rótulo descritivo candidato (TE-03A), sem efeito no jogo.

## Invariantes (testadas nas duas alternativas NIGHTFALL)
85 atletas únicos · 60 vinculados + 25 livres · após substituir a NIGHTFALL da conferência 55 + 30 · após contratar cinco 60 + 25 · cinco por função entre os 30 · nenhuma composição imposta.

## Detalhar atleta (aprovado pelo Game Director em 17/12/2026, lab-0007)
Folha de detalhe por atleta: prévia automática gerada dos dados (campo editorial opcional do Nox no futuro), nomes completos dos oito atributos, índices de duelo e de liderança, importância de cada atributo (qualitativa, com percentual ao expandir), média dos 85 atletas e agentes familiares. As descrições vêm de `lib/b3/attribute-info.ts`, travado ao motor por `test/b3-scout.test.ts`. Sem buffs nem mudança no motor.

## Persistência
Save schema 8: `data.market = {catalog, selection[], roster|null}`. Cada escolha é gravada (fila serializada com compare-and-set). A contratação grava o elenco e zera a seleção numa única transação. Saves do schema 7 ou de outro catálogo viram reset informado.

## Verificação
`npx tsc --noEmit`, `npm test` (inclui `test/b3-athletes.test.ts`) e `PLAYWRIGHT_MODULE=playwright node validation/b3/browser.mjs` (390 px e 1366 px; mercado, filtros, ordenação, seleção, recarga, revisão, confirmação, persistência).

## Fora de escopo
Reservas/Academy, liberações sazonais, renovação/rescisão, treino/estamina/evolução, salários e economia definitivos, calendário, competições, IA contratando.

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

## Economia fundadora (18/12/2026, LAB)
Decisões da Direção: capital 40.000 cr, fórmula salarial M2 (`clamp(round50(3150 + 15,5·(12·(OVR−54) + 5·(pot−80))), 2000, 5000)`), sem teto salarial, sem taxas ou luvas, salários fixos no contrato, catálogo v0.2 corrigido (`ttt-fj-catalogo-fundador-candidato-v0.2`, não homologado). Contratos do jogador de 02/01 a 12/03/2027, pagos em 31/01 (30/31), 28/02 (integral) e 12/03 (12/31): compromisso 73/31. IAs contam desde 01/01 (74/31).
- `lib/b3/economy.ts`: configuração única (`ECONOMY`), salário, contratos, projeção e perfis A–D (≥100 / 90–<100 / 85–<90 / <85% do capital, comparação inteira). Arredondamento monetário único: meio para cima em aritmética inteira; as parcelas somam exatamente o custo do contrato.
- `lib/b3/finance.ts`: estado financeiro (saldo, contratos, extrato), pagamentos idempotentes por data, `canCommit` (Modelo B). Padrão (Direção, 18/12): compromissos voluntários dependem do caixa efetivo, sem reservar salários futuros; o déficit projetado só gera alertas. A configuração alternativa `restriction:'available'` (caixa menos pagamentos a vencer) permanece disponível para testes. O calendário jogável ainda não processa pagamentos; a lógica é testada isoladamente.
- Save schema 9 (`finance`). Carreiras de schemas anteriores são reiniciadas com aviso (cópia preservada no navegador).
- Déficit projetado não bloqueia o elenco. Perfis são informativos. Sem falência, demissão automática ou perda compulsória.

## Central de Comando Umbra (19/12/2026, lab-0010)
- Direção artística oficial Umbra substitui o Modelo C: tokens em `app/globals.css`, fontes Sora e Inter (OFL) hospedadas em `app/fonts`, Exo 2 e Orbitron removidas.
- `app/b3/central.tsx` + `central.css`: Central com 7 abas (Central, Elenco, Treinamento, Mercado, Staff, Finanças, Calendário), responsiva (390 px a desktop).
- Dados reais: organização, emblema, elenco, saldo, folha, perfil, classificação por OVR médio dos 6 clubes da conferência, folha salarial e pagamentos agendados.
- Sem sistema ainda (marcados "Em desenvolvimento"/"Em breve"): partidas, competição oficial, treinamento, avançar dia, notificações, Mercado e Staff.
- Mockups dizem "NEXUS"; a interface usa "TTT".

## INC-03 Treinamento, estrutura (19/12/2026, lab-0011)
- Hub com 6 modos (Ranked, Agentes, Scrim, Amistoso, Atributos, Descanso) em `app/b3/training.tsx` e regras em `lib/b3/training.ts`.
- Decisão do Game Director: só estrutura, sem efeito. Nada altera atributos, OVR, estamina ou finanças.
- Registram plano (só na sessão, sem salvar): Agentes, Atributos e Descanso. Ranked, Scrim e Amistoso dependem das partidas e ficam desativados.

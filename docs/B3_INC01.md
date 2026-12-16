# Beta 3.0 — Incremento 01: Criação da Organização

Escopo aprovado em 16/12/2026 (TTT-INC-01, Passos 0 a 5). Somente `beta-3.0` e TTT LAB.

- **Fluxo:** conferência e país (22 países: 12 North, 10 South, com bandeira em emoji; lista reduzida de 35 em 16/12/2026 e ampliável) → nome e TAG → Emblem Studio → revisão → confirmação.
- **Regras:** nome 3–40 caracteres; TAG 2–5 letras/números maiúsculos; duplicidade com as 12 organizações fundadoras bloqueada sem distinguir maiúsculas, minúsculas, acentos e espaços repetidos.
- **Persistência:** IndexedDB `ttt-p00.ttt-beta3` (LAB), schema 7, digest SHA-256, revisão com compare-and-set. Cada edição salva o rascunho; a confirmação grava organização e apaga o rascunho numa única transação.
- **Reset informado:** save de outra versão ou corrompido é preservado em `rejected` e substituído por carreira vazia, com aviso.
- **Não inicializado (não homologado):** caixa, Elo, reputação, salários, elenco e atletas.
- **Código removido:** `legacy/`, acervo, reset de progresso, interface da Beta 2, `validation/p00` e os testes que dependiam deles (calendar, tactical e trechos de compatibilidade com motores antigos). `lib/game.ts` e demais módulos de carreira permanecem sem uso na interface até os Incrementos 02–04; o motor `src/` está intacto.
- **Símbolos e molduras:** desenhos vetoriais provisórios.
- **Validação:** `npm test`, `npx tsc --noEmit`, `validation/b3/browser.mjs` (Chromium, 390 px e 1366 px).

# INC-04 Relógio e calendário (19/12/2026, lab-0012)

## Entrega
- `lib/b3/calendar.ts`: calendário mestre de 71 dias (01/01 a 12/03/2027) como dados. Séries oficiais obrigatórias: Challenger R1 a R5 (15, 18, 21, 24, 27/01) e Masters/Rivals R1 a R3 (07, 14, 21/02); semifinais (04/03) e finais (07/03) só para classificados. Pagamentos em 31/01, 28/02 e 12/03. Torneios opcionais marcados como experimentais.
- `lib/b3/clock.ts`: relógio de carreira (`day`, `resolved`), `advanceDay` puro e idempotente, caixa de entrada, `clockProblem` (integridade do save).
- Save schema 10: `clock` e `inbox`. Saves do schema 9 migram para o dia 1 com a mensagem de boas-vindas. Saves anteriores seguem como reset informado.
- Interface Umbra: "Avançar dia" funcional, caixa de entrada pelo sino, Calendar Hub real (28 dias por página, agenda do dia, próximos compromissos), cartão "Próxima partida" com o próximo compromisso oficial.
- O relógio para no primeiro dia de série oficial (15/01) até as partidas existirem (INC-05). Nenhum resultado é simulado ou inventado.

## Prova técnica do adaptador (sem alterar o motor)
`lib/b3/engine-adapter.ts` liga o catálogo fundador v0.2 ao motor da Beta 2.
- Atleta → `Profile`: função `Second Entry` vira `Second`; os 8 atributos mantêm a ordem; um agente por atleta, sem repetir dentro do time (principal, depois segundo, depois terceiro), familiaridade 85/65/45.
- Medido: 132 mapas entre os 12 clubes terminaram em 13 ou mais rounds, sem empate e determinísticos; 237 ms por mapa (Node). Lado A venceu 54%. Favorito com 3 ou mais de OVR de vantagem venceu 84% (42 de 50).
- Não medido: Android físico.

## Pontos de extensão do motor identificados (para o overhaul estratégico)
1. `RoundCommand.plans` (um `TeamPlan` por lado por round) é a única entrada estratégica. O adaptador já recebe um provedor `plan(side, round)`, então qualquer sistema novo de estratégia pode ser plugado sem tocar o motor. Campos opcionais já existem (`attackInstruction`, `defenseInstruction`, `defenseAssignments`).
2. `SimulationOptions.script` aceita decisões por instante (`{at, actor, decision}`): base para comandos durante o round.
3. `SimulationOptions.teamwork` (modificador por time) e `initial` (posição e vida iniciais) são ganchos para identidade competitiva e preparação.
4. `Profile.morale` e `Profile.fatigue` são entradas do motor: ponto de ligação da energia (INC-08).
5. `clubPlan(id, seed, round)` é fixo para 7 clubes da Beta 2; os 12 clubes da Beta 3.0 precisarão de um provedor equivalente.

## Competições e rankings (consulta, lab-0013)
- Tela "Competições" (Central, cartão "Competição atual"): Challenger League (tabela das duas conferências), Masters e Rivals (formato, cruzamentos e datas), torneios opcionais, Ranked/Ascensão Nexus (21 classes e NP de entrada; sem NP antes do Placement) e ranking de atletas por OVR (60 atletas, filtro por função).
- Só dados reais: nenhum resultado, ponto, NP ou estatística de partida é exibido, porque eles ainda não existem.

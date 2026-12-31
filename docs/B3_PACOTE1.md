# Pacote 1 — First Journey (LAB)

Escopo: escalação automática, números dos atletas, Nexus News, Vestiário pós-partida e avanço até a próxima decisão. Motor, equilíbrio, economia, calendário e catálogo inalterados.

- **Escalação** (`pickAgents`): combinação de cinco agentes diferentes com a maior familiaridade total; empate fixo pela ordem do elenco. Os clubes fundadores mantêm a escalação com que o equilíbrio foi validado (N-T3-03 e N-T3-04 teriam 405 em vez de 385 pontos na regra nova). Cerca de 0,8% dos quintetos não têm cinco agentes conhecidos diferentes e continuam com erro claro, até decisão da Direção.
- **Números**: `players` opcional em cada mapa oficial (eliminações e mortes, coletadas por `onRound`). Save continua no schema 19: carreiras anteriores abrem normalmente; mapas antigos ficam sem números e nunca são reconstruídos.
- **Nexus News** (`lib/b3/news.ts`): nada é salvo; cada notícia é derivada dos resultados gravados, com ID estável. Scrim, caixa, salário, energia e estratégia não entram.
- **Vestiário** (`lib/b3/debrief.ts`): somente leitura.
- **Avanço** (`lib/b3/advance.ts`): os dois botões usam a mesma função de um dia; cada dia é gravado antes do seguinte. Para em partida oficial, convite, partida marcada, energia abaixo de 60, caixa negativo, folha de amanhã sem saldo e fim da jornada.

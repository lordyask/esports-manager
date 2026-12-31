# Pacote 1 — First Journey (LAB)

Escopo: escalação automática, números dos atletas, Nexus News, Vestiário pós-partida e avanço até a próxima decisão. Motor, economia, calendário e catálogo inalterados.

- **Escalação** (`pickAgents`): combinação de cinco agentes diferentes com a maior familiaridade total; empate fixo pela ordem do elenco. Os clubes fundadores mantêm a escalação com que o equilíbrio foi validado (N-T3-03 e N-T3-04 teriam 405 em vez de 385 pontos na regra nova). Cerca de 0,8% dos quintetos não têm cinco agentes conhecidos diferentes: um atleta joga com agente desconhecido (familiaridade 10), com aviso no mercado (aprovado pela Direção em 31/12).
- **Números**: `players` opcional em cada mapa oficial (eliminações e mortes, coletadas por `onRound`). Save continua no schema 19: carreiras anteriores abrem normalmente; mapas antigos ficam sem números e nunca são reconstruídos.
- **Nexus News** (`lib/b3/news.ts`): nada é salvo; cada notícia é derivada dos resultados gravados, com ID estável. Scrim, caixa, salário, energia e estratégia não entram.
- **Vestiário** (`lib/b3/debrief.ts`): somente leitura.
- **Avanço** (`lib/b3/advance.ts`): os dois botões usam a mesma função de um dia; cada dia é gravado antes do seguinte. Para em partida oficial, convite, partida marcada, energia abaixo de 60, caixa negativo, folha de amanhã sem saldo e fim da jornada.
- **Convites**: opção do manager para recusar Scrims e Amistosos durante o avanço rápido (desligada por padrão).
- **Repertório `provisional-2`**: cada clube varia as estratégias round a round, com 25% dos rounds no seu estilo. O anterior repetia um par fixo na temporada, e alguns pares ganham de 15% a 81% dos ataques. Medido em cerca de 590 mapas entre os 12 clubes (antes → depois): goleadas (perdedor com até 4 rounds) 33% → 16%; favorito com 3+ de OVR vence 68% → 76%; ataque 54% → 52%. Partidas iniciadas e resultados gravados mantêm o repertório anterior.
- **Desempenho**: as séries do dia rodam em até 4 processos em segundo plano (`round.ts`, `round-worker.ts`), com o mesmo resultado de uma após a outra. Rodada de 6 séries: 4,9 s → 3,0 s em 4 núcleos, sem travar a tela.
- **A observar**: Pulso e Ímpeto têm menos eliminações por morte (0,78 e 0,75). Falta separar o efeito do agente do efeito dos atletas que os usam.

# Motor r2 (`b3-motor-r2`) — Doca V2

Ramo `b3/motor-r2`. Publicado no teste fechado em 01/01/2027. Economia, calendário e catálogo não mudaram. Regras em `src/motor-r2.ts`; só valem para partidas que carregam `b3-motor-r2`. Partidas e resultados antigos repetem exatamente como eram; um mapa oficial em andamento recomeça com aviso, e um amistoso já iniciado termina na regra antiga.

## O que mudou
1. **Movimento:** a defesa lembra o ponto sob pressão (reação de 1,8 a 3,2 s, memória de 10 a 18 s, conforme a liderança) e não volta a cada segundo.
2. **Funções:** a função, e não mais o agente, decide a posição. Entry na entrada; Second na troca (4 s após a queda); Support com habilidades mais rápidas e longas e bônus a quem está ao lado; Anchor parado no ponto; Lurker longe do grupo; Main OP parado com a precisão. Função repetida rende metade, depois nada, e tira entrosamento. Fora da função rende metade.
3. **IGL:** liderança = Leitura 35%, Comunicação 30%, Disciplina 20%, Controle emocional 15%. Afeta duelo, velocidade de decisão, rotação da defesa e, uma vez por round, a troca de um ponto lotado. Fora do Controle, a ordem do manager prevalece na maioria dos rounds.
4. **Atributos:** Utilitários, Comunicação, Disciplina e Controle emocional passam a contar em situações próprias do duelo.
5. **Agentes:** ajustes de tempo e valor em Zaya, Bruma, Prisma e Estalo; Interferência alcança o setor vizinho. Nomes, tipos e custos iguais.
6. **Planos:** a Finta só pressiona o corredor falso; Controle leva três pelo meio; Retomada e Pressão avançada reagem antes.
7. **Rival que se adapta (`adaptive-3`):** com o mesmo plano em 3 dos últimos 4 rounds daquele lado, responde em 60% das vezes com o plano que o vence; ponto repetido é reforçado em 35%. Só lê rounds já jogados no mapa. A tela avisa o manager.

## Antes → depois
Margens de 95%. Rounds isolados com compra igual, salvo onde se fala em mapas.

| Medida | Antes | Depois |
|---|---|---|
| Meias-voltas da defesa por round | 3,72 | 0,33 |
| Ataque vence | 52,1% | 51,1% |
| Agente mais fraco / mais forte (pontos de round) | −7,0 / +3,0 | −1,3 / +1,2 (±1,0) |
| 2 Supports contra nenhum | 49,5% | 57,1% (±1,7) |
| 5 Entry contra 5 funções distintas | 48,6% | 39,9% (±3,4) |
| 5 Lurker | 48,7% | 37,5% (±2,9) |
| 5 Main OP | 37,9% | 26,0% (±3,3) |
| Falta uma função (coberta por Main OP) | — | 46% a 50% |
| Sem IGL / IGL 65 / IGL 95 | 58,1 / 58,1 / 59,6% (só no Controle) | 46,3 / 50 / 57,1% (todos os planos) |
| +20 em Mira | 72,4% | 60,8% |
| +20 nos quatro atributos mentais/utilitários | 50,7% a 52,4% | 54,0% a 54,6% |
| Plano fixo Dividida + Contenção, pontos alternados (mapas) | 80% | 47% (±10) |
| Execução rápida + Contenção, sempre no ponto A (mapas) | — | 20% (±8) |
| Favorito com 3+ de OVR vence o mapa | 71% | 74% |
| Goleadas (perdedor com até 4) | 21% | 25% |

Ataque × defesa (vitória do ataque, 15 mil rounds):

| | Contenção | Avançada | Retomada | Leitura | Média |
|---|---|---|---|---|---|
| Rápida | 47 | 54 | 42 | 50 | 48 |
| Controle | 48 | 49 | 73 | 38 | 52 |
| Dividida | 61 | 51 | 39 | 60 | 53 |
| Finta | 45 | 35 | 40 | 48 | 42 |

## Pontos em aberto
- A Finta ainda é o ataque mais fraco (42%).
- As goleadas subiram de 21% para 25%.
- As notas de composição na escalação são informativas; nenhuma bloqueia a partida.

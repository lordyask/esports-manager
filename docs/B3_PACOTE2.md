# Pacote 2 — First Journey (LAB)

INC-06: série oficial comandada pelo manager, com resumo de cada round. Motor, economia, calendário, catálogo e repertório dos rivais inalterados.

- **Regras iguais às da simulação** (`lib/b3/official.ts`): mesmas sementes, lados, energia por mapa e XP. Com os planos padrão, um clube listado primeiro no confronto obtém exatamente a série automática (teste).
- **Clube listado em segundo**: o motor só recebe ordem de compra da equipe A. O mapa roda espelhado e o registro volta à ordem do confronto.
- **Salvamento** (`lib/b3/live.ts`): campo opcional `live`, schema 19 mantido. Guarda só as ordens de cada round, gravadas antes de o round aparecer; recarregar reconstrói o mapa e não sorteia de novo. Um registro inválido é ignorado e nunca invalida a carreira. Se as regras mudarem numa atualização, só o mapa em andamento recomeça.
- **Conclusão**: a série do manager e as outras do dia entram numa única gravação (`settleOfficial` com `own`).
- **Sair do comando**: dá para simular o restante do mapa ou da série. `manual` em cada mapa conta os rounds comandados; o Vestiário informa se a série foi comandada, em parte ou simulada. Estratégias não vão ao Nexus News.
- **Resumo do round** (`roundStory`): placar, plano, como terminou e um fato registrado nos eventos. Não atribui causa. Não aparece em rounds simulados.
- **Demonstração**: fora do dia oficial a partida continua sem efeito na carreira.

## Equilíbrio observado, sem alteração

Mapas entre clubes fundadores, com o manager repetindo um plano contra o repertório atual (56 mapas por linha): plano padrão 50%; Pressão Dividida com a defesa equilibrada 80%; o mesmo com economia Forte em todos os rounds 89%. Repetir um plano bom vale mais do que variar, porque o rival não reage ao que já viu.

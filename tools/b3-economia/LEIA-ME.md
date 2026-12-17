# TTT First Journey - pesquisa economica do mercado fundador

Ferramenta de PESQUISA. Nao altera o jogo, o motor, o OVR nem o catalogo. Python 3.9+ e numpy; sem rede.

    python3 ttt_economia.py --selftest
    python3 ttt_economia.py --catalog catalogo-candidato-v0.1.json --config config.json --out saida
    python3 ttt_economia.py --config config.json --model exemplo-ovr-e-potencial --out saida

Arquivos: `ttt_economia.py` (script), `config.json` (valores editaveis), `catalogo-candidato-v0.1.json` (catalogo do Nox
com agentes), `exemplo-saida/` (resultado de referencia, rodada de 17/12/2026). Roda em ~4 s.

Salario por atleta: `mode` = `formula` (parametros no config), `table` (CSV `id;salary` ou JSON `{id: salario}`) ou `catalog`
(campo `salary` em cada atleta do catalogo). Catalogo v0.2: passe `--catalog`. Detalhes no anexo TTT-INC-02-ECO-ANX.

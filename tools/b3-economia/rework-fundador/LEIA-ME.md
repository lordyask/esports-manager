# Rework Economico Fundador - pesquisa (nao integrada ao jogo)

Ferramenta: `../ttt_perfis.py` (Python 3 + numpy, sem rede). Autoteste: `python3 ../ttt_perfis.py --selftest`.
Execucao: `python3 ../ttt_perfis.py --out <pasta>` (catalogo padrao: `../comparacao-modelos/catalogo-v0.2-com-agentes.json`).

Arquivos:
- `salarios-fundador-v0.2.csv` - 85 atletas, formula candidata M2 (3150 + 15,5 x escore 12/5, passo 50, 2.000-5.000)
- `config-economia-fundadora.json` - parametros (capital, faixas, perfis, calendario HIPOTETICO de pagamento)
- `exemplos-quintetos.csv` - quintetos reais por perfil; colunas HIPOTESE separadas das despesas definidas
- `resultados-comparacao.json` - saida completa M1-M4

Nada aqui altera o jogo, o LAB, a LIVE, a main, workflows ou configuracoes do repositorio.

# Imposto de Importação no OpenNCM

[Pesquisar a TEC](https://openncm.pedrobrasil.com.br/ii) · [Testar a API](https://openncm.pedrobrasil.com.br/api?codigo=87034000) · [Consultar o catálogo](https://openncm.pedrobrasil.com.br/v1/tributos/ii.json)

## O que está incluído

A fonte é a [planilha de tarifas vigentes da Camex/MDIC](https://www.gov.br/mdic/pt-br/assuntos/camex/se-camex/strat/tarifas/vigentes/tarifas-vigentes) que consolida os anexos da [Resolução Gecex 272/2021](https://www.gov.br/mdic/pt-br/assuntos/camex/resolucoes/gecex/resolucoes-compiladas/resolucao-gecex-no-272-de-19-de-novembro-de-2021-compilada). A publicação de 10/12/2026 contém 10.516 NCMs e 2.149 linhas de exceção, incluindo prazos futuros e encerrados. O Anexo VII foi revogado. O histórico local começa nesta edição.

| Anexo | Leitura na API |
|---|---|
| I | `tec_percentual` em pontos percentuais e `categoria` BK ou BIT quando indicada |
| II | `anexo_ii` com alíquota brasileira listada, fundamento e atos. A alíquota pode coincidir com a TEC |
| III | `tabelas_aeronauticas` por prefixo de seis dígitos. A ressalva de 8517.14.31 vale apenas na tabela 1 |
| IV, V, VI | Desabastecimento, LETEC e LEBITBK |
| VIII, IX | Concessões OMC e elevações por desequilíbrios comerciais |
| X, XI | Automotivos ACE-14 e LETEC+ |

## Consultas

Tanto a [ficha](https://openncm.pedrobrasil.com.br/v1/ncm/11090000) como a [busca](https://openncm.pedrobrasil.com.br/v1/ncm?search=11090000&limit=1) incluem `tributos.ii`. A data `atualizacao` identifica a planilha. A data `referencia` do Classif seleciona as linhas de `excecoes` por início e fim inclusivos. `excecoes_futuras` guarda as próximas. A falta de término indica que a tabela não informa prazo final. Uma linha sem percentual disponível não significa alíquota zero. Ex é uma cadeia de três dígitos quando presente. Cota e unidade são textos. Consulte a observação para cotas compartilhadas.

O campo `ultima` do catálogo identifica o arquivo completo em `/v1/tributos/ii/{versao}.json`. Cada edição preserva a URL e o SHA-256 da planilha, notas em `anexos` e regras em `itens`, inclusive as encerradas ainda publicadas pelo MDIC. A exportação geral `/v1/ncm.json` continua exclusiva do Classif.

A consulta é informativa. A NCM sozinha não determina a tarifa final. Confira a descrição, o Ex, a origem, os acordos, a disponibilidade e alocação de cotas e os atos no Diário Oficial. Consulte também regimes publicados separadamente, como [Ex-tarifários de BK e BIT](https://www.gov.br/mdic/pt-br/assuntos/sdic/ex-tarifario/estatisticas/ex-tarifarios-vigentes). A consolidação pode ter defasagem frente aos atos legais.

## Operação

O [monitor diário](https://github.com/phblbrasil/OpenNCM/actions/workflows/tec.yml) está agendado para 11h23 UTC (08h23 de Brasília). Ele relê a página do MDIC, valida a planilha e compara o conteúdo com a edição publicada. Alterações geram proposta e diferenças no artefato II, disponível por 14 dias. A execução para até a revisão. Confira também as mudanças de formato, notas e códigos sem Classif. Para aprovar, execute o workflow em main com o hash da proposta em `versao`. O processo coleta novamente, exige o mesmo hash, testa, publica e compara os arquivos em produção. A rotina de NCM considera as alterações e viradas de prazo no IndexNow.

Para reproduzir em ambiente virtual com Python 3.12 e curl, use `python -m pip install -r poc/requirements-is.txt`, `python poc/test_tec.py` e `python poc/tec.py`. Com Node 22+, execute `npm ci --ignore-scripts`, `node build.mjs` e `node --test poc/test_tributos.mjs`.

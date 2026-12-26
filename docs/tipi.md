# IPI no OpenNCM

A página [TIPI](https://openncm.pedrobrasil.com.br/tipi) e as fichas de NCM mostram a linha básica e os Ex da edição publicada. Consulte a [Receita Federal](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/legislacao/tipi-tabela-de-incidencia-do-imposto-sobre-produtos-industrializados) e o [Decreto 11.158/2022](https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/decreto/d11158.htm) com as alterações aplicáveis. Notas, destinação, requisitos técnicos e data da operação podem mudar o tratamento. O projeto não determina o imposto devido nem interpreta automaticamente notas complementares, benefícios ou regras de transição. Por exemplo, confira a NC 84-3 antes de aplicar a linha de 8418.10.00 da edição de novembro de 2026.

## Contrato

- `GET /v1/ncm/22011000` retorna `tributos.ipi`. Em `GET /v1/ncm?chapter=22&limit=5`, cada item tem o mesmo objeto. Outros tributos poderão ser adicionados lado a lado.
- `situacao=aliquota` usa `aliquota_percentual` em pontos percentuais, inclusive 0. `nao_tributado` representa NT. `sem_correspondencia` indica ausência de linha. Estes últimos usam null.
- `excecoes` é uma lista de objetos com identificador textual `ex`, descrição, situação e percentual. Compare a descrição antes de escolher uma hipótese. Não aplique automaticamente o primeiro Ex.
- `GET /v1/tributos/ipi.json` contém `ultima` e `versoes`, inclusive fonte, hash do DOCX e data de publicação no OpenNCM. `GET /v1/tributos/ipi/{versao}.json` contém a edição completa. Acesse `itens["22011000"]` mantendo zeros iniciais. `GET /v1/ncm.json` continua só com os dados do Classif.
- O histórico começa na edição de novembro de 2026. Uma versão identifica a publicação documental, sem pressupor vigência para uma data específica. A data do Classif é independente. O catálogo usa a edição aprovada mais recentemente. Verifique atos posteriores, em especial para operações em 2027.

## Operação diária

[Monitorar TIPI](https://github.com/phblbrasil/OpenNCM/actions/workflows/tipi.yml) roda às 09h47 UTC, 06h47 em Brasília. A coleta é independente da atualização do Classif. Busca o DOCX mesmo se o link não mudou, lê somente as tabelas NCM, distingue quadros auxiliares e rejeita perda de cobertura, duplicidades, Ex órfão ou tratamento desconhecido. A versão é SHA-256 do conteúdo estruturado com metadados e hash da fonte, antes de adicionar o identificador. Não editar arquivos já publicados.

1. Sem mudanças, a rotina confere o catálogo e o arquivo completo em produção. Em uma nova edição, interrompe a publicação e sinaliza a pendência no Actions. O artefato TIPI mantém os JSONs candidatos e as diferenças por 14 dias. Em erro de coleta, conferir os logs e reexecutar após corrigir a causa.
2. Conferir origem, notas complementares e textos alterados contra DOCX, PDF e atos oficiais. Conferir também divergências com a NCM e a data de efeitos. A comparação de linhas não detecta sozinha todas as mudanças legais. Não promover uma edição futura antecipadamente.
3. Após revisão, executar o mesmo workflow na main com o identificador de 64 caracteres do arquivo candidato no campo `versao`, diferente de `sha256_fonte`. A rotina baixa a fonte outra vez e exige correspondência exata. Testa, publica a nova versão e confere a Vercel. A próxima rotina de NCM notifica o IndexNow sobre as alterações.
4. Se for necessário voltar a uma edição, manter os arquivos e mudar o ponteiro `ultima` e a ordem do catálogo por revisão no Git. Conferir produção e investigar a causa antes de reativar a edição afetada.

Para validar localmente, execute `python poc/test_tipi.py`, `python poc/tipi.py`, `npm ci --ignore-scripts`, `node build.mjs` e `node --test poc/test_tributos.mjs`. Use Python 3.11+ com dados de fuso horário de Brasília e Node 22+.

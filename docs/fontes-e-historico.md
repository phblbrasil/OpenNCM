# Fontes oficiais e histórico

Pesquisa realizada em 25 de dezembro de 2026. Escopo exclusivamente brasileiro.

## 1. Classif da Receita Federal

**Fonte principal para a tabela vigente.** A [página oficial de download](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/classificacao-fiscal-de-mercadorias/download-ncm-nomenclatura-comum-do-mercosul) disponibiliza um endpoint público, documentado também na [release Guaíba](https://docs.portalunico.siscomex.gov.br/rn/r36-guaiba/):

https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json

O [guia oficial de integração do Siscomex](https://www.gov.br/siscomex/pt-br/sistemas-de-comercio-exterior/integre-seu-sistema) informa que a tabela é gerada diariamente à meia-noite. A Receita oferece também versões XLSX com descrição simples e hierárquica.

### Evidência do teste

Duas requisições GET sem credenciais tiveram resposta HTTP 200. O arquivo retornado foi Tabela_NCM_Vigente_20261225.json, com data de referência de 25/12/2026 e indicação da Resolução Gecex nº 948/2026 no campo Ato.

| Dígitos do código | Registros |
| --- | ---: |
| 2 | 96 |
| 4 | 957 |
| 5 | 1.024 |
| 6 | 1.661 |
| 7 | 903 |
| 8 | 10.516 |
| Total | 15.157 |

Nenhum código formatado apareceu repetido na amostra. Os registros incluem nós intermediários de classificação; os subitens pesquisáveis para uso como NCM possuem oito dígitos. Todos os registros apresentaram Data_Fim no formato de sentinel 31/12/9999.

Campos observados na raiz: Data_Ultima_Atualizacao_NCM, Ato e Nomenclaturas. Para cada registro: Codigo, Descricao, Data_Inicio, Data_Fim, Tipo_Ato_Ini, Numero_Ato_Ini, Ano_Ato_Ini.

A data de referência do arquivo e a data real de vigência de cada código devem ser mantidas separadamente. Um campo de referência diário pode mudar mesmo quando a nomenclatura está idêntica.

## 2. Recuperação histórica

A [página oficial de histórico](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/classificacao-fiscal-de-mercadorias/historico-ncm-nomenclatura-comum-do-mercosul) informa que o Classif permite pesquisar desde 01/01/1996 por ato legal, código ou descrição. O [histórico no Classif](https://portalunico.siscomex.gov.br/classif/#/nomenclatura/avancada?perfil=publico) também contempla datas futuras. O endpoint JSON vigente fornece somente a tabela atual.

Não foi localizado, na documentação consultada, um endpoint público documentado para exportação integral desse histórico de nomenclatura. O acesso em lote permanece uma hipótese a validar.

### Fontes complementares

| Fonte | Utilidade | Limitações |
| --- | --- | --- |
| [Rastreador NCM da SE-Camex](https://rastreador-ncm.dth.mdic.gov.br/) | Planilhas de correlação entre revisões, incluindo desdobramentos e agrupamentos de códigos | Correlação não determina vigência exata nem substitui atos oficiais |
| [Portal Nacional da NF-e](https://www.nfe.fazenda.gov.br/portaL/listaConteudo.aspx?AspxAutoDetectCookieSupport=1&tipoConteudo=%2FNJarYc9nus%3D) | Tabelas históricas de NCM e unidades tributárias, com datas de vigência e informes técnicos | Regras de aceitação de NF-e podem ter datas próprias; cobertura deve ser levantada |
| [Resolução Gecex 272/2021 compilada](https://www.gov.br/mdic/pt-br/assuntos/camex/resolucoes/gecex/resolucoes-compiladas/resolucao-gecex-no-272-de-19-de-novembro-de-2021-compilada) | NCM/TEC e atos modificadores; base de conferência da revisão SH-2022 | Compilação corrente requer versões dos atos para reconstrução histórica |
| [Dados Abertos Comex Stat](https://www.gov.br/mdic/pt-br/assuntos/comercio-exterior/estatisticas/base-de-dados-bruta) | Tabelas de códigos e descrições para conferência estatística | Ocorrência em operações não comprova vigência |
| [API em lote do TTCE](https://docs.portalunico.siscomex.gov.br/pages/exemplos/ttce/documentacao-adicional-api-consulta-lote/) | Consultas por capítulo e data, inclusive passada ou futura, com hashes | Foco em tratamento tributário; autenticação, presença de descrições e cobertura histórica a validar |
| [API de dados abertos da calculadora de tributos](https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/api/swagger-ui/index.html) | Documentação indica consulta de NCM por data | Teste do api-docs retornou HTML; contrato, cobertura e acesso precisam ser confirmados |

### Estratégia proposta

1. Solicitar ou localizar uma exportação oficial integral do histórico do Classif junto à Receita/CECLAM, incluindo códigos extintos, textos e atos, com datas de início e fim.
2. Investigar a API oficial de consulta NCM por data e testar uma amostra de capítulos e datas nas revisões de 1996, 2002, 2007, 2012, 2017 e 2022, conforme disponibilidade.
3. Se a exportação integral não estiver disponível, inventariar arquivos da NF-e, bases de correlação e atos Gecex/Camex, reconstruindo intervalos com evidência explícita. Identificar lacunas por período e código.
4. Validar amostras de alterações contra consultas do Classif e publicação do ato no Diário Oficial da União.
5. Manter uma cobertura histórica verificável. Disponibilizar dados parciais com indicação de cobertura e lacunas.
6. Guardar capturas da tabela vigente desde a primeira aquisição para formar um histórico independente de observações.

A vigência de um registro, a publicação de seu ato legal e a observação pelo OpenNCM são datas distintas. Um código de oito dígitos pode ser reutilizado com outro significado. Cada descrição e intervalo precisam de uma versão própria.

O projeto deverá documentar a origem de cada campo, a precisão temporal e as condições de reutilização e atribuição das fontes antes da redistribuição.

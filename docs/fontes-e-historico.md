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

## 3. Como obter a série desde 1996

A Receita confirma que o Classif reúne os textos legais desde 1996. A seção 7 do manual documenta filtros combináveis por ato, período, código e descrição. O resultado inclui vigências e dados de publicação. O exemplo da posição 84.71 distingue 01/01/1996 a 12/11/1997 e 13/11/1997 a 31/12/2001 com a mesma descrição. Deduplicar por código e texto apagaria uma transição. [Comunicado da Receita](https://www.gov.br/siscomex/pt-br/noticias/noticias-siscomex-exportacao/comunicados/exportacao-no-2018-092) · [Manual do Classif, seção 7](https://www.gov.br/siscomex/pt-br/arquivos-e-imagens/2021/07/ClassifManualdoUsuariov5.0.pdf#page=27)

O download vigente exclui códigos passados e futuros. O serviço TTCE fornece tratamentos tributários por data. Na nova tentativa com Accept application/json, a rota api-docs da calculadora devolveu HTML do Portal RTC. Isso deixa a cobertura da calculadora em aberto. O Comex Stat usa NBM nas estatísticas de 1996, o que impede usá-las para enumerar as NCM daquele ano. [Download do Classif](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/classificacao-fiscal-de-mercadorias/download-ncm-nomenclatura-comum-do-mercosul) · [Estatísticas brasileiras](https://www.gov.br/pt-br/servicos/consultar-estatisticas-oficiais-do-comercio-exterior-de-bens-brasileiro)

### Minuta para o SIC da Receita Federal

O canal indicado é o [Serviço de Informação ao Cidadão da Receita](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/servico-de-informacao-ao-cidadao), pelo [Fala.BR](https://falabr.cgu.gov.br/). Minuta para envio pelo interessado.

> Solicito acesso à base histórica da Nomenclatura Comum do Mercosul aplicada no Brasil, mantida no Classif, desde 01/01/1996 até a data de extração. Solicito cópia dos registros existentes em formato eletrônico estruturado disponível, incluindo códigos extintos e reutilizados, todos os níveis hierárquicos, textos originais em português por período, datas de início e fim, identificadores dos atos de criação, alteração e extinção e respectivas datas de publicação, conforme disponíveis.
>
> Se houver arquivos por período ou serviço de consulta em lote, solicito os endereços e a documentação de acesso. Solicito também o dicionário de dados, a indicação de lacunas conhecidas e as orientações existentes sobre reutilização, redistribuição e atribuição da fonte. Havendo limitações para parte dos campos, solicito acesso aos demais registros disponíveis.

### Critérios para aceitar uma entrega

1. Inventariar períodos e totais por capítulo e nível. Solicitar os totais de controle da fonte quando disponíveis. Verificar registros ativos no primeiro dia e cruzar a última data comum com o JSON vigente.
2. Conferir os dois lados de cada transição. Reproduzir o caso 84.71 e o desdobramento de 2707.50.00 em 2707.50.10 e 2707.50.90 em janeiro de 2019, conferindo o ato aplicável. [NT 2016.003 v1.50, página 4](https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?AspxAutoDetectCookieSupport=1&conteudo=nklBdgK4s1E%3D#page=4)
3. Verificar intervalos sobrepostos, hiatos, reutilizações, mudanças de redação e alterações apenas de ato. Comparar amostras no histórico do Classif por capítulo e revisão.
4. Se a entrega for parcial, reconstruir a partir de uma tabela integral datada e aplicar cada ato modificador em ordem de vigência. Registrar retificações e períodos sem comprovação. Sem base inicial e sequência comprovada de atos, classificar o trecho como parcial. Uma busca sem resultado nesses trechos deve indicar cobertura desconhecida.

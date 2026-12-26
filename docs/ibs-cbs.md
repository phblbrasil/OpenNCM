# IBS e CBS no OpenNCM

[Portal](https://openncm.pedrobrasil.com.br/ibs-cbs) · [API interativa](https://openncm.pedrobrasil.com.br/api?codigo=10062010) · [Catálogo](https://openncm.pedrobrasil.com.br/v1/tributos/ibs-cbs.json)

## Origem e escopo

O importador lê o conjunto de dados que alimenta a [tabela pública da SVRS](https://dfe-portal.svrs.rs.gov.br/Cff/ClassificacaoTributaria). A leitura do JSON dispensa execução de scripts e não utiliza certificado digital. O [serviço autenticado](https://dfe-portal.svrs.rs.gov.br/Cff/Noticias/2981) é uma interface distinta. Uma alteração no formato da página pode interromper a coleta.

A primeira edição, de 26/12/2026, registra 18 CST, 173 cClassTrib e 4.174 vínculos de tipo NCM. O arquivo mantém as classificações de outros documentos para pesquisa e exclui os vínculos de serviços NBS. Os códigos 02071400, 07129010, 28273998, 30024993 e 90219089 estavam ausentes do Classif nessa data. Permanecem na edição da fonte sem criação de fichas ou substituição por códigos próximos.

## Consultas

- `GET /v1/tributos/ibs-cbs.json` lista as versões em ordem de publicação. Use o valor de `ultima` em `GET /v1/tributos/ibs-cbs/{versao}.json` para baixar a edição normalizada. A data de publicação no OpenNCM é independente da vigência.
- O arquivo contém os mapas `cst["200"]`, `classificacoes["200003"]` e `itens["09012100"]`. Preserve os códigos como texto. Cada vínculo aponta para uma classe, que por sua vez aponta para um CST. O identificador do anexo é técnico. Confira a indicação jurídica na descrição e no link da classe.
- `GET /v1/ncm/09012100` e `GET /v1/ncm?chapter=09&limit=5` incluem `tributos.ibs_cbs`. A referência é a data da tabela Classif. O recorte seleciona classes habilitadas para NF-e, cruzando a vigência de CST, classe e vínculo por dia civil, com início e fim inclusivos e fim nulo em aberto. A base integral do Classif em `/v1/ncm.json` permanece inalterada.
- Cada grupo em `classificacoes` corresponde ao par cClassTrib e permissão. Os registros em `vinculos` preservam condições, exceções, descrições, observações e datas. Um mesmo identificador de produto da SVRS pode aparecer em mais de uma classe.
- `condicional` indica pelo menos uma permissão sujeita à análise. `somente_vedacoes` limita a vedação aos vínculos exibidos. `sem_vinculo_explicito` significa que a seleção não encontrou um vínculo. Nenhum desses estados decide a tributação de uma operação.
- Os percentuais são de redução da classe. Não são alíquotas efetivas, nem autorização para somar benefícios. Grupos vedados omitem as reduções. Consulte a [LC 214/2025 compilada](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm), requisitos da operação e atos posteriores. A tabela técnica não substitui revisão fiscal.

## Automação

[Monitorar SVRS](https://github.com/phblbrasil/OpenNCM/actions/workflows/svrs.yml) inicia diariamente às 10h17 UTC, 07h17 de Brasília. O identificador é o SHA-256 do JSON normalizado, sem o próprio campo de versão, com chaves ordenadas. Mudanças apenas de layout ou de ordenação das linhas não devem criar versões.

1. A rotina valida estrutura, datas, códigos, origem dos links, volume e integridade do histórico. Se a versão permanecer igual, confere o catálogo e o arquivo publicado na Vercel.
2. Ao encontrar mudança semântica, a execução sinaliza revisão pendente e disponibiliza o artefato SVRS por 14 dias. Confira o arquivo de diferenças por CST, classe, NCM e a lista sem correspondência. Verifique vigência e fundamento com as fontes oficiais. Em erro da fonte ou de validação, a última publicação é preservada.
3. Depois da revisão, execute o workflow na main com o hash da candidata em `versao`. A coleta é refeita. Divergência de hash impede publicação. A rotina testa, grava uma edição imutável, atualiza o catálogo e confirma a produção. A rotina diária de NCM compara as fichas com a versão confirmada no IndexNow, incluindo mudanças de vigência.
4. Para reverter, corrija por revisão no Git o ponteiro e a ordem das versões, mantendo os arquivos. Investigue a causa antes de promover outra versão.

Validação local com Python 3.11+ e Node 22+ — `python poc/test_svrs.py`, `python poc/svrs.py`, `npm ci --ignore-scripts`, `node build.mjs` e `node --test poc/test_tributos.mjs`.

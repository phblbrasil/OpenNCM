# Imposto Seletivo no OpenNCM

[Consultar produtos e classes](https://openncm.pedrobrasil.com.br/is) · [Testar a API](https://openncm.pedrobrasil.com.br/api?codigo=22021000) · [Catálogo de edições](https://openncm.pedrobrasil.com.br/v1/tributos/is.json)

## Fontes e limites

- O [Portal Nacional da NF-e](https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=%2FNJarYc9nus%3D) fornece os arquivos NCMIS e cClassTribIS, incluindo a aba CSTIS. Na primeira edição as duas planilhas são de 18/12/2026, conforme o Informe Técnico 2026.004. As 149 linhas cobrem 117 NCMs do Classif e incluem 32 linhas de Ex. A tabela de classes contém 5 CSTIS e 39 cClassTribIS, dos quais 32 habilitados para NF-e.
- A [LC 214/2025](https://www2.camara.leg.br/legin/fed/leicom/2025/leicomplementar-214-16-janeiro-2025-796905-normaatualizada-pl.html) disciplina o IS no art. 409 e seguintes. Conferir também o Anexo XVII e os requisitos do produto e da operação, como embalagem primária, motorização e destinação. A presença de uma NCM na tabela técnica não basta para determinar a incidência.
- O [capítulo IV da Lei 15.588/2026](https://www2.camara.leg.br/legin/fed/lei/2026/lei-15588-15-dezembro-2026-800522-publicacaooriginal-182546-pl.html) tem efeitos a partir de 02/02/2027, conforme art. 40, III. Os arts. 19 a 22 incluem fórmulas, ajustes, não incidência e medidas transitórias. Não antecipar percentuais nem prorrogar regras com prazo final. Verificar alterações legais posteriores.
- O importador acompanha os arquivos e registra hashes de trechos das páginas da Câmara, incluindo os arts. 409 a 438 e Anexo XVII da LC e o capítulo IV e art. 40 da lei ordinária, na publicação original desta última. Esse monitoramento é parcial. Antes de aprovar uma edição, confrontar com atos supervenientes, regulamentos e anexos de cálculo. Não há cálculo do imposto devido.
- Na primeira edição, a célula de regra de redução de 200013 traz uma data. O dado fica nulo com alerta, sem inferir percentuais de outras classes.

## Contrato

1. Consulte `GET /v1/tributos/is.json`. Use o identificador `ultima` para obter `GET /v1/tributos/is/{versao}.json`. O histórico começa com a primeira importação. Os arquivos versionados contêm as fontes, publicações, hashes dos arquivos, classificações por código e linhas por NCM. Use strings para NCM, Ex e códigos de classe.
2. Em `GET /v1/ncm/22021000` ou `GET /v1/ncm?chapter=22&limit=5`, leia `tributos.is`. A referência é a data civil do Classif. Início e fim são inclusivos. Fim nulo significa ausência de encerramento informado.
3. `situacao` pode ser `vigente`, `futura`, `encerrada` ou `sem_linha`. As linhas vigentes ficam em `linhas`, as posteriores em `linhas_futuras`. Uma linha com `ex` nulo é a básica. A comparação com a descrição do Ex é necessária. Registro ausente ou percentual nulo não equivale a zero.
4. `pIS` está em pontos percentuais. `regra_aliquota` descreve o caso de fórmula, por exemplo em 87032100. `adRemIS` é o valor específico na unidade `uTrib`, como em 24022000. `fator_importacao` não é uma alíquota. Indicadores e base de cálculo são preservados.
5. `classificacoes_nfe` contém as classes candidatas na referência. Na ausência de linha vigente com início futuro conhecido, `previa_nfe` reúne opções na primeira data futura. Exigimos linha do produto, CST e classe simultaneamente vigentes. A indicação “todos” pressupõe linha na NCMIS, “não se aplica” fica fora e os demais códigos usam prefixos. Uma escolha depende do fato gerador. O catálogo contém também classes para outros documentos.
6. Os códigos de IS são distintos dos de IBS/CBS. Não misturar os dois catálogos. A exportação geral `/v1/ncm.json` permanece exclusiva do Classif.

## Atualização

O [workflow diário](https://github.com/phblbrasil/OpenNCM/actions/workflows/is.yml) está programado para 10h47 UTC, 07h47 de Brasília. Ele localiza as publicações mais recentes, baixa as duas planilhas, valida formato, cobertura, duplicidades e datas, confere as referências legais monitoradas e compara a edição com o catálogo. Uma falha preserva a versão anterior.

Quando há mudança, o workflow interrompe a publicação e mantém os arquivos de proposta e diferenças por 14 dias no artefato IS. Examine as planilhas e o texto legal, a vigência, os fatores, os valores, as exceções e os códigos ausentes no Classif. Após revisão, execute o workflow na main com o hash da candidata em `versao`. A coleta é repetida e a versão só é publicada se o hash coincidir. O fluxo verifica a Vercel. A rotina diária de NCM avisa o IndexNow após conferir os arquivos em produção.

Para conferir localmente use Python 3.11+, curl, dados de fuso de Brasília e Node 22+. Em ambiente virtual execute `python -m pip install -r poc/requirements-is.txt`, `python poc/test_seletivo.py` e `python poc/seletivo.py`. Depois execute `npm ci --ignore-scripts`, `node build.mjs` e `node --test poc/test_tributos.mjs`.

# OpenNCM

Projeto comunitário de dados abertos da Nomenclatura Comum do Mercosul (NCM) vigente no Brasil.

O objetivo é disponibilizar uma API pública de consulta, um portal em português e arquivos versionados para download, com referências às fontes oficiais brasileiras.

## Escopo inicial

- Consulta por código, descrição e hierarquia.
- Tabela vigente e histórico de vigência por código, conforme a cobertura das fontes.
- Exportações JSON e CSV.
- Proveniência dos dados, atos legais e registro de atualizações.
- Código aberto e possibilidade de instalação própria.

## Situação

### API pública

Os [Ex-tarifários de BK e BIT](https://openncm.pedrobrasil.com.br/ex-tarifarios) aparecem em `tributos.ii.ex_tarifarios` com link para as descrições técnicas por NCM. Consulte [fontes, contrato e alertas](docs/ex.md).

O [Imposto de Importação](https://openncm.pedrobrasil.com.br/ii) reúne TEC, tarifas brasileiras e exceções por NCM em `tributos.ii`. Consulte [fontes, limites e versionamento](docs/ii.md).

O [Imposto Seletivo](https://openncm.pedrobrasil.com.br/is) está disponível nas fichas e na busca paginada em `tributos.is`, com linhas de NCM e Ex da TIPI, percentuais, regras, valores específicos e classes de NF-e. Confira [as fontes, a vigência e o contrato](docs/is.md).

Consulte [IBS e CBS](https://openncm.pedrobrasil.com.br/ibs-cbs) por CST, cClassTrib ou descrição. Nas fichas e na busca paginada, `tributos.ibs_cbs` reúne as condições e vedações explícitas dos anexos da SVRS para NF-e. Veja o [contrato e o histórico de versões](docs/ibs-cbs.md).

A [TIPI](https://openncm.pedrobrasil.com.br/tipi) inclui a linha básica do IPI e as exceções por descrição. A consulta por código e a busca paginada retornam `tributos.ipi`. Veja [versões, limites de uso e revisão diária](docs/tipi.md).

Use [a documentação interativa](https://openncm.pedrobrasil.com.br/api?search=cafe+torrado&chapter=09&page=2&limit=1) para experimentar a busca gratuita. A rota `GET /v1/ncm` aceita `search` (descrição ou prefixo numérico), `chapter` (dois dígitos), `page` (a partir de 1) e `limit` (1 a 100, padrão 20). Cada página inclui a data de referência, o total e os itens por relevância textual ou por código nas listagens e consultas numéricas. A [busca por nome comercial e o autocomplete](docs/busca.md) usam o mesmo algoritmo no portal e na API. Consulte [fontes e versões](https://openncm.pedrobrasil.com.br/fontes). Confira se a referência continua igual ao percorrer várias páginas.

O build gera o [diretório de capítulos](https://openncm.pedrobrasil.com.br/capitulos), as páginas individuais e o [sitemap](https://openncm.pedrobrasil.com.br/sitemap.xml). A função de busca usa Node.js e compartilha a normalização com o navegador.

A [ficha individual](https://openncm.pedrobrasil.com.br/ncm/09012100) mostra o resumo dos tributos e até três códigos relacionados da mesma posição. Use [Comparar NCMs](https://openncm.pedrobrasil.com.br/comparar?a=09012100&b=09012200) para escolher dois códigos, destacar diferenças e compartilhar o par. A comparação consulta os arquivos públicos da mesma data. A indicação de registros distintos pode refletir condições diferentes mesmo quando os totais são iguais. Abra os links de cada coluna para conferir as regras da operação.

O [portal](https://openncm.pedrobrasil.com.br) consulta uma captura datada da tabela brasileira. A busca roda no navegador. A API pública oferece [consulta por código](https://openncm.pedrobrasil.com.br/v1/ncm/09012100) e [tabela em JSON](https://openncm.pedrobrasil.com.br/v1/ncm.json). O campo descricao reproduz o texto da fonte e descricao_completa reúne os níveis encontrados por prefixo. A cobertura histórica está em investigação.

Para gerar o site a partir de dados.json, execute `npm ci --ignore-scripts` e depois `node build.mjs` (Node 22+) em uma saída dist nova e sirva dist. A Vercel configura o caminho sem extensão para os arquivos JSON. Para atualizar a captura local, execute `python poc/atualizar.py` e depois `python poc/exportar.py`. Confira as diferenças em dados.json antes de publicar na main. A atualização diária em produção usa [GitHub Actions](.github/workflows/ncm.yml). Consulte a [política de segurança](SECURITY.md) para revisão e recuperação.

- [Pesquisa de fontes e histórico](docs/fontes-e-historico.md)
- [Plano de atualização e prova de conceito local](docs/atualizacao.md#prova-de-conceito-local)

A fonte primária é o [Classif da Receita Federal](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/classificacao-fiscal-de-mercadorias/classif). O OpenNCM é uma iniciativa independente.

## Licença

O código e a documentação originais do projeto são disponibilizados sob a [licença MIT](LICENSE). Os dados de terceiros mantêm sua proveniência e condições de uso. A redistribuição dos arquivos oficiais será avaliada no planejamento.

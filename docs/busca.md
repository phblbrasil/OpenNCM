# Busca de NCM no OpenNCM

O [portal](https://openncm.pedrobrasil.com.br/?q=geladeira) consulta o índice no navegador. A API utiliza o mesmo módulo de busca, [site/filtros.mjs](../site/filtros.mjs). As descrições oficiais vêm do Classif. O [dicionário comercial](../site/sinonimos.mjs) contém associações editoriais a códigos e famílias de códigos. Confira a composição, a finalidade e os critérios da descrição antes de selecionar uma NCM.

## Busca paginada

- [Nome comercial](https://openncm.pedrobrasil.com.br/v1/ncm?search=notebook&chapter=84&page=1&limit=2)
- [Termo com especificação técnica](https://openncm.pedrobrasil.com.br/v1/ncm?search=geladeira+de+compressao)
- [Prefixo com pontuação](https://openncm.pedrobrasil.com.br/v1/ncm?search=0901.2)
- [Grafia aproximada](https://openncm.pedrobrasil.com.br/v1/ncm?search=notebok)

A rota `GET /v1/ncm` aceita `search` ou `q` com até 100 caracteres, `chapter`, `page` e `limit`. A página inicial é 1 e o limite padrão é 20, com máximo de 100. A mudança de ordenação afeta as consultas de texto. Ao paginar, preserve a consulta e confira a referência da tabela.

1. Consultas numéricas mantêm zeros à esquerda e aceitam pontos e espaços. Uma consulta vazia lista os códigos em ordem crescente.
2. Nomes comerciais completos usam o grupo de candidatos definido no dicionário, limitado ao capítulo solicitado. A ordem das famílias representa uma prioridade de pesquisa. Uma especificação adicional pode restringir o grupo.
3. A busca textual ignora acentos, diferenças entre maiúsculas e minúsculas e hífens. Prioriza expressões completas e palavras da descrição específica. A última palavra pode ser um prefixo. Empates usam o código. Termos comerciais parciais podem aparecer antes de coincidências na hierarquia.
4. Sem resultados, a busca tenta corrigir uma edição em um nome comercial com ao menos cinco caracteres, sem números e com um só grupo candidato. O campo opcional `correspondencia` contém `termo` e `tipo` (`comercial` ou `correcao`). A descrição oficial permanece intacta.

## Autocomplete

Experimente [autocomplete=gela](https://openncm.pedrobrasil.com.br/api?autocomplete=gela) ou consulte [o JSON](https://openncm.pedrobrasil.com.br/v1/ncm?autocomplete=gela&chapter=84&limit=3).

`GET /v1/ncm?autocomplete=gela` aceita de 2 a 100 caracteres, capítulo opcional e limite de 1 a 10, com padrão 5. O uso conjunto com `page` ou `search` retorna HTTP 400. A resposta inclui `referencia` e `sugestoes` com código, descrição, contexto e correspondência opcional. Quando os primeiros resultados são comerciais, o autocomplete restringe a lista a esses candidatos. Use a busca paginada para consultar todos os resultados e tributos.

No portal, use as setas para escolher, Enter para abrir uma ficha selecionada e Escape para fechar. Enter sem seleção apresenta a tabela de resultados.

## Manutenção

Para acrescentar um sinônimo, confirme as famílias na [tabela oficial](https://openncm.pedrobrasil.com.br/fontes), registre variações comerciais e acrescente exemplos positivos e negativos em `poc/test_busca.mjs`. Execute `npm ci --ignore-scripts`, `node build.mjs` e `node --test poc/test_busca.mjs poc/test_tributos.mjs`. A verificação de prefixos detecta famílias ausentes. Uma revisão humana continua necessária quando a descrição oficial muda.

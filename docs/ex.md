# Ex-tarifários de BK e BIT

[Portal](https://openncm.pedrobrasil.com.br/ex-tarifarios) · [Exemplo na API](https://openncm.pedrobrasil.com.br/api?ex=74101112) · [Catálogo](https://openncm.pedrobrasil.com.br/v1/tributos/ex-tarifarios.json)

## Fontes e alcance

A [SDIC/MDIC](https://www.gov.br/mdic/pt-br/assuntos/sdic/ex-tarifario/estatisticas/ex-tarifarios-vigentes) publica o painel de vigentes. O coletor verifica o identificador público do relatório e segue o link “Acessar Base Completa”. O campo `arquivo_modificado_em` vem dos metadados do XLSX. A data de publicação no OpenNCM consta do catálogo. As datas de cada Ex são independentes.

As [Resoluções Gecex 780 e 781 de 2025](https://www.gov.br/mdic/pt-br/assuntos/sdic/ex-tarifario/legislacao/legislacao-ex-tarifario) tratam de BK e BIT, respectivamente. O valor de 0% depende do enquadramento integral do bem, prazo, condições e atos posteriores. Verifique o Diário Oficial. O painel pode ter defasagem. O recorte exclui regimes próprios de autopropulsados. A LEBITBK do Anexo VI da TEC é consultada separadamente.

A primeira edição parte do arquivo modificado em 08/12/2026, com 8.582 registros de BK e 895 de BIT em 836 códigos. O histórico começa nesta edição. A aba de revogações serve para conferência. Ela não constitui um histórico completo de alíquotas.

## API

- `/v1/ncm/{codigo}` e `/v1/ncm?search=74101112` retornam o resumo em `tributos.ii.ex_tarifarios`. A URL relativa leva aos textos técnicos. Um valor nulo indica ausência na edição.
- `/v1/tributos/ex-tarifarios/{codigo}.json` lista `vigentes` e `futuros` segundo a referência do Classif, com datas inclusivas. O caminho usa oito dígitos e retorna 404 para códigos fora da edição.
- `/v1/tributos/ex-tarifarios/{versao}.json` preserva o mapa de registros da edição, a URL da fonte e o SHA-256 da planilha. Use a chave `ultima` do catálogo. O campo `ex` é texto com três dígitos.
- Os pares NCM e Ex podem se repetir. Leia todos os atos e descrições. Sobreposições e interrupções internas ao período com a mesma chave geram `alerta` e `aliquota_condicional_percentual` nula. Uma coincidência na aba de revogações pode pertencer a ato distinto. A lista de vigentes representa o período da planilha, sem atestar o direito ao benefício.

## Atualização

O [workflow](https://github.com/phblbrasil/OpenNCM/actions/workflows/ex.yml) verifica diariamente às 11h53 UTC (08h53 de Brasília). Se o conteúdo mudar, uma proposta e as diferenças ficam disponíveis por 14 dias. Confira a planilha, as duas abas, os atos, alertas e correspondências com o Classif. Execute o workflow em main com o hash revisado em `versao`. A nova coleta deve coincidir antes da publicação. Falhas preservam a versão anterior. A rotina NCM confere o catálogo e o arquivo publicado e notifica o IndexNow.

Para reproduzir com Python 3.12 e curl, instale `poc/requirements-is.txt` em ambiente virtual. Execute `python poc/test_ex.py`, `python poc/ex.py`, `npm ci --ignore-scripts`, `node build.mjs` e `node --test poc/test_tributos.mjs`.

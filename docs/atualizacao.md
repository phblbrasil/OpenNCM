# Plano de atualização dos dados

Proposta para validar antes de escolher arquitetura, banco de dados e tecnologias do portal.

## Processo diário

1. Agendar uma execução após a geração diária do JSON oficial (proposta: 03h de Brasília).
2. Fazer uma única consulta ao endpoint público do Classif, com timeout e tentativas limitadas em caso de falha transitória.
3. Armazenar a resposta original de forma recuperável, junto com URL, horário de coleta, data de referência, ato indicado e SHA-256.
4. Validar estrutura, tipos, codificação, comprimentos de código, unicidade, coerência de datas, hierarquia e quantidade por nível. Tratar datas e códigos como strings no arquivo original.
5. Normalizar os dados de forma determinística. Criar outro hash a partir dos registros ordenados, ignorando metadados de geração diária para detectar mudança real.
6. Comparar com a última versão aprovada e classificar inclusões, retiradas, mudanças de descrição, vigência ou ato legal.
7. Publicar dados e metadados versionados e um resumo de diferenças quando houver alteração válida.
8. Registrar a última verificação bem-sucedida mesmo em dias sem alterações. Em falha ou diferença suspeita, preservar a última versão válida e alertar os mantenedores.

A execução deve ser idempotente, permitindo nova tentativa da mesma coleta sem criar versões duplicadas. Alterações de grande magnitude ou falhas de validação exigem revisão antes da publicação automática.

## Modelo conceitual mínimo

| Conceito | Campos essenciais |
| --- | --- |
| Código | Código original, código sem pontuação, nível e referência hierárquica |
| Versão do código | Descrição, início/fim de vigência, ato inicial e ato final quando disponíveis |
| Evidência | Fonte, referência do arquivo, data de coleta, hash e grau de cobertura |
| Versão da base | Data de referência, hash semântico, totais e alterações |
| Correlação histórica | Código de origem, código de destino, revisão e fonte |

A ausência de um código em uma captura diária é evidência de retirada observada. O ato oficial deve confirmar a data de extinção; se houver lacuna de coleta, conservar o intervalo de incerteza. O valor 31/12/9999 pode ser representado como vigência sem fim definido mantendo o valor original na evidência.

## Validação inicial

- Capturar duas versões válidas e confirmar que dados iguais geram o mesmo hash semântico.
- Simular inclusão, retirada, alteração de descrição, erro HTTP, arquivo truncado e mudança no contrato.
- Investigar a derivação de pais para os níveis de cinco e sete dígitos e descrições dependentes da hierarquia.
- Verificar zeros à esquerda e caracteres acentuados nos arquivos.
- Conferir códigos vigentes e extintos de diferentes capítulos e atos no Classif.
- Avaliar a cobertura histórica, inclusive códigos reutilizados e correlações entre revisões.

## Entregas e decisões

- [ ] Validar condições de redistribuição, atribuição e licença dos dados.
- [ ] Obter primeira captura com metadados completos e documentar a validação.
- [ ] Provar obtenção histórica em lote ou definir reconstrução por fontes oficiais.
- [ ] Definir cobertura inicial e como expor lacunas.
- [ ] Prototipar coleta, validação e geração de diferenças.
- [ ] Escolher como armazenar capturas imutáveis e versões publicadas.
- [ ] Escolher arquitetura da API e portal.
- [ ] Publicar arquivos de dados abertos, API e portal.

A execução diária poderá ser feita pelo GitHub Actions ou outro agendador. A decisão de implantação depende dos testes de carga, tamanho das versões e requisitos de disponibilidade.

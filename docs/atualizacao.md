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
- [x] Obter primeira captura com metadados completos e documentar a validação.
- [ ] Provar obtenção histórica em lote ou definir reconstrução por fontes oficiais.
- [ ] Definir cobertura inicial e como expor lacunas.
- [x] Prototipar coleta, validação e geração de diferenças.
- [ ] Escolher como armazenar capturas imutáveis e versões publicadas.
- [ ] Escolher arquitetura da API e portal.
- [ ] Publicar arquivos de dados abertos, API e portal.

A execução diária poderá ser feita pelo GitHub Actions ou outro agendador. A decisão de implantação depende dos testes de carga, tamanho das versões e requisitos de disponibilidade.

## Prova de conceito local

Requer Python 3.12 com biblioteca padrão. A coleta usa UTC−03 para a data de Brasília. Execute a partir da raiz do repositório.

~~~powershell
python poc/atualizar.py
python poc/teste.py -v
.\poc\agendar.ps1
~~~

O primeiro comando baixa o JSON vigente. O segundo reproduz cenários em memória a partir da captura local. O terceiro testa a execução pelo Agendador de Tarefas do Windows e remove a tarefa temporária ao terminar.

Para ativar a rotina diária opcional no Windows, execute o comando abaixo com o relógio local em horário de Brasília. A tarefa usa a sessão do usuário, às 03h locais, com execução posterior se o horário for perdido. O computador precisa estar disponível com o usuário conectado.

~~~powershell
.\poc\agendar.ps1 -Diario
~~~

Para desativar, use o comando abaixo.

~~~powershell
Unregister-ScheduledTask -TaskName OpenNCM-Diario
~~~

O arquivo local ignorado pelo Git em `.coletas/ncm.sqlite` guarda os bytes originais por SHA-256 em arquivos e o histórico de verificações em coletas. A coluna versao identifica o conteúdo dos registros, ordenado por código e campo. A coluna diferencas lista códigos incluídos, retirados e campos alterados. O teste usa SQLite como armazenamento experimental. A coleta falha com saída diferente de zero se a resposta for inválida. A tarefa diária permite verificar o resultado pelo Agendador.

### Resultado em 25/12/2026

Duas coletas reais às 17h42 e 17h43 UTC, a segunda pelo Agendador, produziram duas verificações, um arquivo e uma versão para 15.157 registros, incluindo 10.516 subitens. SHA-256 do arquivo original em ambas as execuções:

~~~text
1f8376b155d782a13cefc26dd069a1206f6e83506fb7b9d9b87299cfe5ea5000
~~~

Os quatro testes cobrem reordenação, mudança de cabeçalho, inclusão, retirada, descrição, ato, vigência, resposta 503, truncamento, duplicação, mudança de contrato e variação excessiva. As alterações foram simuladas. A execução real cobriu um único dia.

Limites experimentais para revisão manual incluem 96 capítulos, pelo menos 10 mil subitens, referência do dia e até 5% de alterações. A checagem de hierarquia cobre a existência do capítulo. Uma omissão menor pode passar por esses limites. Alertas externos, reconciliação de dias perdidos e validação de toda a árvore ficam para a avaliação seguinte.

## IndexNow em produção

O workflow compara os itens com a última versão confirmada na branch `indexnow-confirmado`, inicialmente a tabela já publicada em ef63e05. A branch é um marcador de dados, não deve receber PRs nem ser mesclada. Em outro repositório, inicialize-a na versão de referência antes de habilitar a rotina e troque o domínio e a chave pública.

Após validar a produção, a rotina envia inclusões, alterações e retiradas ao [IndexNow](https://www.bing.com/indexnow/getstarted), incluindo listagens afetadas. Data de coleta e hash isolados não geram avisos. O arquivo de chave é público por definição. Só são enviados URLs canônicos, domínio e informações da chave. Nenhum XML de cliente deve entrar nesse fluxo.

HTTP 200 ou 202 registra recebimento, sem garantia de indexação. Em falha, confira os logs e execute novamente o workflow em main. O marcador fica na versão anterior para a próxima comparação. Uma falha entre o aceite e o avanço do marcador pode repetir um aviso. A rotina compara também as versões da TIPI e envia as URLs em lotes de até 10 mil, avançando o marcador após todos os aceites. Rode `python poc/test_indexnow.py` para testar sem rede.

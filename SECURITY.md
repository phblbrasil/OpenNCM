# Segurança do OpenNCM

Comunique vulnerabilidades pelo [canal privado do GitHub](https://github.com/phblbrasil/OpenNCM/security/advisories/new). Inclua a URL ou versão afetada, impacto e uma reprodução mínima sem dados pessoais ou credenciais. A versão mantida é a publicada a partir de main.

## Publicação

O fluxo diário roda às 06h17 UTC (03h17 de Brasília). Ele compara a exportação com a tabela versionada, interrompe mudanças superiores a 5% ou regressões de data e verifica o JSON servido em produção. Falhas aparecem em [Actions](https://github.com/phblbrasil/OpenNCM/actions/workflows/ncm.yml). A entrega de notificações depende das preferências do GitHub.

Para investigar uma divergência, compare a referência e a lista de códigos com o Classif e os atos aplicáveis. Para uma mudança excepcional confirmada, revise o arquivo regenerado em uma pull request antes de incorporá-lo. Para corrigir uma publicação incorreta, reverta o commit de dados e confira o deploy. O agendamento pode ser desativado pelo GitHub após 60 dias sem atividade no repositório público.

A API estática oferece leitura pública. O SQLite local, os arquivos de coleta e as credenciais ficam fora do diretório publicado.

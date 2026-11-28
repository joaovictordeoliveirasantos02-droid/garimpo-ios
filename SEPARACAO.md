# Separação do Garimpo: frontend público + motor privado

Estado em 28/11/2026: **ETAPA 1 CONCLUÍDA; ETAPA 2 DEPENDE DO REPOSITÓRIO PRIVADO**.

## 1. Etapa já aplicada neste repositório público

- O GitHub Pages gera um diretório `_site` contendo **somente** `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.webmanifest` e `icon.svg`. Nenhum script de monitoramento é incluído no site publicado.
- O frontend lê os seis arquivos JSON de `public-data/`, sem acessar diretamente `monitor/`.
- `public-data/export_public.py` transforma os dados internos em uma lista explícita de campos públicos. Por padrão, descarta campos desconhecidos, parâmetros de URLs, dados de sessão, cookies, credenciais e erros livres.
- Os workflows de monitoramento atuais continuam temporariamente neste repositório público para **não interromper a pesquisa** até a conclusão da migração.

## 2. Etapa pendente: criar um repositório privado NOVO

Nome proposto: **garimpo-engine** (visibilidade **Private**, vazio, sem README inicial). A integração ChatGPT-GitHub precisa de acesso a esse repositório. A ferramenta disponível nesta conversa consegue ler/criar/editar arquivos em repositórios acessíveis, mas **não tem a função para criar um repositório inteiro**.

Atenção: não faça fork ou mudança de visibilidade do `garimpo-ios`. Ele deve permanecer público para continuar hospedando gratuitamente o aplicativo.

### Arquivos a migrar para o motor privado

- `monitor/*.py`, `monitor/catalog.json` e estados da rotina.
- `cart-tests/*.mjs`, `cart-tests/demo-cart.html`.
- Workflows `.github/workflows/{monitor,free-search,apify,auto-cart,cart-test,coupon-check}.yml`.
- `public-data/export_public.py` e tarefas de publicação para gerar snapshots no privado.

Não transferir as credenciais ao código nem fazer commit de arquivos `.env` ou `storageState` do Playwright. Sessões autenticadas e segredos das lojas devem existir somente no repositório privado, protegidos como Actions Secrets e nunca ser copiados para `public-data/`.

### Publicação segura privado → público

O motor privado precisa de um **fine-grained personal access token** do GitHub com permissão `Contents: Read and write` **apenas no repositório público `garimpo-ios`**. Guardar esse valor como segredo `GARIMPO_PUBLIC_TOKEN` no repositório `garimpo-engine`.

Depois de cada consulta, a rotina privada:
1. sanitiza os resultados usando uma lista explícita de campos permitidos;
2. atualiza **somente** `public-data/*.json` no repositório público;
3. não publica screenshots de contas, cookies, sessões, headers, dados bancários, e-mails, endereços ou senhas;
4. não acessa fluxos de pagamento e não conclui pedidos.

O `GITHUB_TOKEN` padrão do Actions do repositório privado **não tem permissão automática** para escrever noutro repositório. Um token dedicado ou GitHub App autorizado é necessário.

### Finalização depois de testar o motor privado

- Conferir que o aplicativo lê as últimas ofertas da pasta `public-data/`.
- Conferir que a execução privada atualiza esses arquivos com sucesso.
- Desligar e remover os workflows públicos de pesquisa, cupons e Playwright.
- Remover os scripts `monitor/` e `cart-tests/` do branch público.
- Manter no público somente frontend, snapshots de preços/cupons sem dados pessoais e Pages.

**Importante:** apagar scripts de um repositório público **não apaga o histórico público dos commits anteriores**. Nunca incluir segredos nesses commits, mesmo depois da migração.

## Segurança para testar lojas autenticadas

Não enviar senhas, tokens, códigos 2FA ou cookies na conversa, em Issues ou em arquivos públicos. Preferir login e autenticação suportados pelo próprio varejista. O Playwright pode inspecionar um carrinho autenticado **somente com autorização**, obedecendo bloqueios e sem compras. Algumas lojas não disponibilizam aplicação de cupom antes do login ou pagamento, o que deve ser registrado como `inconclusivo`, nunca `válido`.

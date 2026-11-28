# Garimpo iOS

> **Arquitetura:** o app fica neste repositório público. O motor foi copiado e testado no [garimpo-engine privado](https://github.com/joaovictordeoliveirasantos02-droid/garimpo-engine). A ponte automática de resultados ainda aguarda `GARIMPO_PUBLIC_TOKEN`; até lá, os monitores públicos existentes continuam funcionando para não interromper o app. Nenhuma credencial de loja deve ser colocada aqui.


Aplicativo web instalável (PWA) para organizar produtos, preços-alvo e consultar ofertas de lojas compatíveis.

## Publicar no iPhone

O GitHub Pages já foi configurado. Para abrir a versão publicada, acesse: https://joaovictordeoliveirasantos02-droid.github.io/garimpo-ios/
No Safari do iPhone: Compartilhar > Adicionar à Tela de Início.

## Monitorar preços automaticamente

1. A lista inicial tem buscas por nome. É possível adicionar produtos pelo botão **🔎 Buscar pelo nome**, abrindo uma solicitação no GitHub.
2. A leitura do Google Shopping via Apify é opcional e depende de uma credencial.
3. A rotina em **Actions > Garimpo - Monitor automático** tenta consultar as lojas autorizadas **a cada 30 minutos** (os horários podem atrasar). Para a primeira execução, clique em **Run workflow**.
4. O app lê os preços de **monitor/latest.json**. Quando uma loja bloquear o acesso, o painel mostra erro, e o preço anterior não é tratado como verificação atual.
5. Para parar de acompanhar um produto, feche a Issue correspondente. Apagar o produto localmente não para o monitoramento em nuvem.

**Limitações:** não há garantia de consulta em todas as lojas, sobretudo sites com login, CAPTCHA, JavaScript dinâmico e proteção antibot. Os preços detectados não são garantia de estoque, frete nem cupom. Os dados de acompanhamento (produto, meta e link) são públicos nas Issues deste repositório. O monitor é um script Python que roda nos servidores do GitHub, sem instalação no celular ou computador. A rotina agendada pode ser desativada automaticamente após 60 dias sem atividade no repositório público.

## Alertas Telegram opcionais

Para ativar, crie um bot via BotFather e um chat, depois cadastre **Settings > Secrets and variables > Actions > New repository secret**:

- `TELEGRAM_BOT_TOKEN` (token do bot)
- `TELEGRAM_CHAT_ID` (destinatário)

Nunca coloque esses valores no código, nas Issues ou na conversa. A rotina dispara mensagem quando um preço detectado cruza a meta, ou cai mais enquanto já está abaixo dela. Se os segredos não existirem, o monitoramento ainda atualiza o painel quando obtiver preços.

## Arquitetura

- `index.html`, `styles.css`, `app.js`, `sw.js`: aplicativo PWA.
- `monitor/check_prices.py`: rotina de consulta baseada em metadados e dados estruturados de páginas públicas.
- `monitor/latest.json`: estado das últimas consultas.
- `.github/workflows/monitor.yml`: agendamento.
- `.github/workflows/pages.yml`: publicação do aplicativo.

**Privacidade:** a lista pessoal no dispositivo fica no armazenamento do navegador. O monitoramento por Issues é público e não sincroniza automaticamente a lista local entre dispositivos.

## Busca automática por nome (v1.1)

O GitHub Actions executa `monitor/search_by_name.py` junto com o monitor de links. Ele acompanha a lista inicial em `monitor/catalog.json` e também solicitações abertas pelo botão **🔎 Buscar pelo nome** do app (Issues `[Garimpo] Buscar ...`). O usuário não precisa informar links de anúncios: a busca tenta descobrir produtos e preços por conta própria. Cada ciclo examina até 3 buscas, em rodízio.

Fontes: opcionalmente API de Google Shopping via Serper (`SERPER_API_KEY`, cadastrado em Secrets and variables > Actions); sem essa chave, o script tenta RSS público de buscador e metadados estruturados de lojas permitidas. O fallback é experimental e pode encontrar **zero ofertas**, mesmo para produtos existentes. Não confundir resultados antigos com preços atuais. O aplicativo mostra a data da última oferta verificada. Informações de loja, preço e anúncio exigem validação antes da compra. **Não há garantia de cobertura nacional ou de todos os preços.**

O aplicativo importa os resultados de `monitor/search_results.json`. Para interromper uma busca individual adicionada por Issue, feche a Issue. Os produtos da lista inicial são mantidos em `monitor/catalog.json`.

## Cupons de grandes marcas (v1.2)

- `monitor/coupons.py` consulta páginas oficiais de KaBuM!, Pichau, Nike, Netshoes, Mercado Livre e outras fontes configuradas.
- A rotina roda pelo GitHub Actions junto com os preços, seguindo o agendamento de 30 minutos, sujeito a atrasos e restrições dos sites.
- `monitor/coupons.json` armazena códigos identificados, data em que apareceram, página de origem, possíveis restrições, prazo explícito quando encontrado e produtos potencialmente compatíveis.
- O app mostra a aba **Cupons**, com códigos e links para a fonte oficial. Produtos da lista de busca são avaliados por loja/categoria, mas essa compatibilidade **não é garantia de elegibilidade**.
- Os rótulos `publicado_na_fonte_oficial`, `nao_localizado_na_ultima_consulta`, `consulta_falhou` e `validade_informada_encerrada` **não significam** validação no checkout.
- Para garantir que o cupom ainda funciona, é preciso aplicar o código ao anúncio exato no carrinho, respeitando cliente, valor mínimo, vendedor, região, estoque de cupons e exclusões. O app **não automatiza login nem checkout**.
- Para alertas sobre códigos novos compatíveis, configure os segredos de Telegram como descrito acima. A publicação da fonte, sozinha, não prova resgate disponível.
- Fontes que bloquearem robôs serão registradas como falha, jamais como cupom expirado.

A validação real do resgate pelo carrinho dependerá de API oficial ou sessão autenticada autorizada pela loja; não foi implementada.

## Teste experimental de cupom em carrinho (v1.3)

- Acesse **Actions > Garimpo - Teste de carrinho experimental > Run workflow**.
- Para **teste de demonstração**, deixe o campo `product_url` vazio e `coupon_code` em `TESTE20`. Esse é um carrinho local simulado, que demonstra exclusivamente se o script sabe detectar a redução do valor total.
- Para **teste de loja real**, informe a URL HTTPS de um produto de loja permitida e um código divulgado publicamente. O teste abre Chromium, tenta adicionar ao carrinho, preenche o código e verifica os valores exibidos. Não acessa login, não insere dados pessoais e não finaliza compras.
- Depois da execução, baixe o artefato `garimpo-cart-check` para ver `cart-result.json` e screenshot. Os testes são experimentais e o estado `unsupported` significa que o carrinho não foi reconhecido ou o site bloqueou a automação.
- `applied_in_cart` requer diferença positiva no total antes e depois da aplicação. Ainda não prova saldo do cupom até a confirmação do pedido.
- Nunca insira dados bancários, senhas nem cupons pessoais nos inputs do workflow; em repositório público, entradas e registros podem ficar visíveis. Não há bypass de CAPTCHA ou controles do site.
- A rotina de carrinho **não** foi integrada ao monitoramento contínuo. A validação de cupons em massa exigiria fontes melhores, estratégia por loja e limites de frequência.

## Apify e Playwright conectados (v1.4, 28/11/2026)

### Fonte opcional Apify
- `monitor/apify_search.py` integra o Actor `scrapewise/google-shopping`, com buscas de produtos brasileiros pelo nome.
- `.github/workflows/apify.yml` roda **uma vez por dia às 12:12 UTC**, ou manualmente, e executa testes de normalização.
- **Sem `APIFY_TOKEN` no GitHub Actions Secrets a integração é desativada e NÃO cobra nem pesquisa nada.** Não inserir token no repositório ou em Issues. Ainda não há credencial nessa conta; o teste sem token passou no Actions.
- Se configurada a chave, cada execução processa até **dois produtos**, com até quatro anúncios por busca e limite de **US$ 0,10 por execução** no pedido à API. O Apify pode cobrar por uso, conforme o Actor. Não há previsão de preços reais sem chamadas aprovadas à API.
- O sistema valida moeda BRL, título correspondente, URL HTTPS e valores numéricos e registra `monitor/apify_status.json`. Testes com dados simulados estão em `monitor/test_apify.py`.
- Uma listagem do Google Shopping não confirma disponibilidade, frete, procedência ou preço final do carrinho.

### Verificador automático de carrinhos
- `.github/workflows/auto-cart.yml` é agendado **uma vez por dia às 14:42 UTC** e também pode rodar manualmente.
- `cart-tests/candidate-core.mjs` só permite candidatos que combinam **código visível em fonte oficial (últimas 24h)**, produto compatível e **anúncio de link direto da MESMA loja (últimas 48h)**.
- Limite de **um teste por execução**, sem login, dados pessoais ou pagamento. Não tenta contornar CAPTCHAs nem burlas de bloqueio.
- Playwright tenta adicionar ao carrinho, aplicar o código e compara o total antes/depois. Estado `applied_in_cart` indica redução observada naquela sessão, não garantia até o pagamento.
- Sem candidato, o workflow registra o motivo e não instala nem abre o navegador. Os testes unitários e um carrinho simulado com código aceito/rejeitado são independentes das lojas.
- Estado público mais recente: `monitor/cart_checks.json`. Evidências efêmeras ficam nos artefatos do GitHub Actions.
- Não são feitos testes indiscriminados de todos os códigos nos varejistas: bloquear tráfego abusivo e depender de login são limites reais.

### Dados atualizados sem republicar o aplicativo
O PWA consulta os JSON do branch `main` via `raw.githubusercontent.com`, enquanto o GitHub Pages publica somente mudanças da interface. Se o GitHub atrasar no cache do conteúdo, pode haver atraso entre execução e atualização do painel.

### Privacidade e limites
A chave Apify e o token Telegram **somente** devem existir em GitHub Actions Secrets; nenhuma credencial é armazenada no PWA. O repositório é público: nomes de produtos monitorados, resultados de pesquisas e cupons divulgados no JSON podem ser vistos por terceiros. Custos do Apify são de responsabilidade da conta que autorizar a chave.

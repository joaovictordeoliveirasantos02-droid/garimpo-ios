# Garimpo iOS

Aplicativo web instalável (PWA) para organizar produtos, preços-alvo e consultar ofertas de lojas compatíveis.

## Publicar no iPhone

1. Abra **Settings > Pages** no repositório GitHub.
2. Em **Build and deployment > Source**, selecione **GitHub Actions**.
3. Abra **Actions > Garimpo - Publicar iOS** e clique em **Run workflow** (ou faça um novo commit).
4. Quando o fluxo concluir com sucesso, acesse: https://joaovictordeoliveirasantos02-droid.github.io/garimpo-ios/
5. No Safari do iPhone, Compartilhar > Adicionar à Tela de Início.

## Monitorar preços automaticamente

1. No aplicativo, cadastre um produto com **preço-alvo** e **link HTTPS** da loja.
2. Toque em **☁ Monitorar**; o app abre uma nova Issue pré-preenchida no GitHub. Confirme **Submit new issue** na sua conta.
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

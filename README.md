# Garimpo iOS 📱

Aplicativo web instalável no iPhone (PWA) para acompanhar ofertas de produtos brasileiros, preço-alvo e cupons identificados.

**Abrir o app:** https://joaovictordeoliveirasantos02-droid.github.io/garimpo-ios/

No Safari do iPhone, use **Compartilhar → Adicionar à Tela de Início**.

## Arquitetura

| Repositório | Visibilidade | Responsabilidade |
| --- | --- | --- |
| [garimpo-ios](https://github.com/joaovictordeoliveirasantos02-droid/garimpo-ios) | Público | Interface estática, GitHub Pages e somente resultados sanitizados |
| [garimpo-engine](https://github.com/joaovictordeoliveirasantos02-droid/garimpo-engine) | **Privado** | Playwright, Apify, pesquisa de anúncios, cupons, testes de carrinho, agendamentos e credenciais em Actions Secrets |

O backend privado executa as rotinas; `bridge/publish.py` envia ao frontend somente seis arquivos `public-data/*.json`, projetados pelo exportador que aceita campos específicos. A ponte foi validada em **28/11/2026**, com atualização bem-sucedida dos seis snapshots. A sincronização periódica depende dos agendamentos e das fontes da loja, e pode atrasar.

**Atenção:** o repositório público teve código de backend em commits antigos. A remoção do branch `main` não apaga o histórico. Nunca coloque tokens, cookies ou senhas em Issues, commits, relatórios ou no código deste projeto.

## Dados e privacidade

- Este repo contém somente `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.webmanifest`, `icon.svg`, os snapshots JSON em `public-data/`, esta documentação e o workflow de publicação Pages.
- Os preços e cupons são observações e **não são garantia** de estoque, frete ou elegibilidade no carrinho.
- O cadastro local do aplicativo usa o armazenamento do navegador. Usuários devem exportar backup se desejarem manter uma cópia.
- Para incluir buscas na nuvem, o aplicativo abre uma Issue pública do GitHub. **Não divulgue dados pessoais ou credenciais** nessa Issue.
- Testes de carrinho são exploratórios, não finalizam compras e não acessam contas automaticamente sem autenticação autorizada.

## Operação

- O Pages publica somente arquivos do app por `.github/workflows/pages.yml`; não publica scripts privados.
- O aplicativo carrega os dados públicos por `https://raw.githubusercontent.com/joaovictordeoliveirasantos02-droid/garimpo-ios/main/public-data/`.
- A equipe de desenvolvimento pode conferir execuções no repositório privado, na aba Actions.
- Erros, bloqueios e resultados antigos são distintos de descontos confirmados.

**Não deixe este repo privado** se depender do GitHub Pages gratuito.

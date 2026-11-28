# Separação concluída no branch principal

**Data:** 28/11/2026.

O frontend permaneceu no repositório público `garimpo-ios`. Todo o código operacional de monitoramento, testes Playwright, integração Apify e rotinas de cupons foi copiado e testado no `garimpo-engine` privado. Os scripts e workflows antigos foram retirados do branch `main` público.

## Validações

- Motor privado: testes automatizados e execução real de busca aprovados.
- Ponte privado → público: `GARIMPO_PUBLIC_TOKEN` confirmado, os **seis** snapshots sanitizados publicados no repositório público.
- Aplicativo: GitHub Pages publica somente os seis recursos estáticos do PWA; os dados são lidos em `public-data/`.
- Credenciais: somente segredos do GitHub Actions privado; jamais repositório público ou conversa.

## Responsabilidades

- **Público:** `app.js`, HTML/CSS, manifesto, service worker, documentação, `.github/workflows/pages.yml` e snapshots `public-data/*.json`.
- **Privado:** `monitor/`, `cart-tests/`, workflows da engine, `bridge/publish.py`, `public-data/export_public.py` e segredos de serviços.

## Restrições importantes

1. Remover arquivos da árvore atual do Git não elimina os conteúdos dos **commits históricos** que já foram públicos.
2. O token do motor privado só deve autorizar `Contents: Read and write` no repositório público `garimpo-ios`, sem permissões amplas.
3. Produtos adicionados via Issues têm nomes públicos.
4. A rotina de cupons ainda depende das fontes e pode registrar resultados inconclusivos. Login e checkout de lojas são fluxos separados, protegidos e sujeitos a limitações.

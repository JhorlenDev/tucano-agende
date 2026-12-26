# ADR 0002 — Frontend, página pública e produção

Data: 26/12/2026 · Status: aceito

## 1. Mesma origem para a API
O frontend chama `/api` na própria origem. Em dev, os rewrites do Next encaminham para o Django; em produção, o Nginx faz o roteamento. Isso permite cookies HttpOnly com `SameSite=Lax` e CSRF double-submit sem abrir CORS.
Também foi preciso ativar `skipTrailingSlashRedirect` e criar uma regra de rewrite com barra final, porque a API usa barra final e o Next a removia, o que quebrava POSTs.

## 2. Botões que são links
Os componentes shadcn usam Base UI. Um `Button` com `render={<a/>}` ou `render={<Link/>}` é renderizado via `useRender`, sem o primitivo de botão. Assim o elemento mantém o papel de link (sem `role="button"`) e não gera avisos de semântica.

## 3. Token de gestão do agendamento
O token é exibido uma única vez (na resposta da criação) e salvo no aparelho do cliente. Links com token usam o fragmento `#t=`, que não é enviado ao servidor. Sem token, a consulta exige código e celular, com rate limit e resposta 404 genérica (evita enumeração).

## 4. IP do cliente atrás de proxy
`TRUSTED_PROXY_COUNT` (no DRF, `NUM_PROXIES`) define quantos proxies são confiáveis. O throttling e a auditoria usam o endereço adicionado pelo último proxy confiável, nunca o primeiro item do `X-Forwarded-For`, que o cliente pode forjar. O Nginx de borda sobrescreve o `X-Forwarded-For` com `$remote_addr`.

## 5. Documentação da API em produção
`/api/schema/` e `/api/docs/` exigem usuário administrador em produção. Em dev continuam abertos.

## 6. Planos públicos
`GET /api/v1/plans/` lista os planos ativos para a página institucional, para que os preços não sejam duplicados no frontend. Não expõe dados de estabelecimentos.

## 7. Remoção de imagens
O DRF ignora strings vazias em PATCH parcial de campos de arquivo. O `ClearableImageField` trata `""` como "remover imagem" (logo, capa, foto, imagem do serviço).

# PROGRESS — Tucano Agende

Acompanhamento real do desenvolvimento. Nada aqui é marcado como pronto sem teste executado.

## Fase 1 — Fundação
- [x] Monorepo, `.env.example`, `.gitignore`, Docker Compose (dev) com PostgreSQL 17, Redis 7, backend, worker, beat, frontend
- [x] Django 5.2 LTS + DRF + SimpleJWT (rotação + blacklist) + drf-spectacular (Swagger em `/api/docs/`)
- [x] Autenticação web por cookie HttpOnly + CSRF; Bearer para apps (`/auth/token/`)
- [x] Multi-tenancy lógico: `TenantModel`, `TenantScopedViewSet`, `TenantRelatedField`, resolução de tenant pelo vínculo
- [x] Papéis (proprietário, profissional, recepcionista) + permissões finas por vínculo
- [x] Erros padronizados `{"error": {code, message, details}}`, paginação, filtros, busca, ordenação, rate limiting

## Fase 2 — Cadastros
- [x] Onboarding em uma chamada (estabelecimento, horários, serviços, perfil profissional automático no modo solo, trial)
- [x] Profissionais (comissão %/fixa, inativação preservando histórico, limite por plano)
- [x] Serviços e categorias (duplicidade case-insensitive bloqueada, buffers, vínculo com profissionais)
- [x] Clientes (telefone normalizado único por tenant, estatísticas, histórico, anonimização LGPD)
- [x] Jornadas individuais, intervalos, folgas, férias, bloqueios, feriados

## Fase 3 — Agendamento
- [x] Motor de disponibilidade (`apps/scheduling/engine.py`)
- [x] API pública por slug (sem listagem de estabelecimentos), "qualquer profissional", token de gestão com hash
- [x] Cancelamento/remarcação pelo cliente com janela mínima configurável; arquivo `.ics`
- [x] Proteção contra corrida: revalidação atômica + `SELECT FOR UPDATE` + exclusion constraint `btree_gist`
- [x] Testes de concorrência (serviço e API em paralelo)

## Fase 4 — Operação (backend)
- [x] Máquina de estados, histórico imutável (`AppointmentEvent`), check-in, iniciar, finalizar, ausência (com tolerância), cancelar, remarcar
- [x] Dashboard do dia (`/reports/dashboard/`)

## Fase 5 — Gestão (backend)
- [x] Pagamentos divididos, parcial, estorno; status financeiro separado do atendimento
- [x] Despesas, resumo financeiro, fluxo de caixa, comissões, ganhos do profissional
- [x] 11 relatórios com exportação CSV e PDF

## Fase 6 — SaaS (backend)
- [x] Planos configuráveis (Individual/Profissional/Empresarial via data migration), limites e recursos
- [x] Trial, vencimento, tolerância, suspensão (modo somente leitura), reativação, mensalidades manuais
- [x] API do superadmin (dashboard, empresas, assinaturas, planos, mensalidades, auditoria, acesso de suporte com justificativa)
- [x] Notificações: provedores (simulação / WhatsApp Cloud oficial), idempotência, tentativas, lembretes via Celery Beat

## Fase 4–6 — Interface (frontend)
- [x] Autenticação (entrar, criar conta), onboarding em etapas com link exclusivo ao final
- [x] Painel responsivo (sidebar no desktop, navegação inferior no celular): início, agenda (dia/semana/lista/equipe), clientes e ficha, serviços, profissionais, disponibilidade, financeiro, relatórios, configurações (negócio, página pública, regras, notificações, equipe e permissões, exportação LGPD), assinatura, perfil
- [x] Operação na agenda: confirmar, chegada, iniciar, finalizar (com ajuste de serviços/desconto), pagamento dividido, remarcar, ausência, cancelar, bloqueios
- [x] Página pública `/agendar/[slug]`: serviços, profissional ou "qualquer um" (pula a etapa se houver só um), dia/horário, dados com consentimento, comprovante com código, `.ics`, compartilhar e WhatsApp
- [x] Gestão do agendamento pelo cliente (token no aparelho ou código + celular): consultar, cancelar, remarcar
- [x] Área do superadmin `/plataforma`: indicadores, empresas (ativar/desativar, plano/condições, suspender/reativar/cancelar, mensalidades, acesso de suporte com justificativa), mensalidades, planos, auditoria
- [x] Página institucional (sem vitrine), privacidade, termos, 404

## Fase 7 — Finalização
- [x] Docker de produção: Nginx + Next standalone + Gunicorn + Celery worker/beat; Postgres/Redis sem portas publicadas. **Validado localmente** (build, health checks, smoke HTTP e E2E de onboarding contra o build de produção)
- [x] Correções encontradas na validação: dependência `packaging` (worker/beat em prod), volume de mídia sem permissão no Docker de dev, URLs de mídia com host interno em dev, redirecionamento 308 de barra final no proxy de dev, IP do cliente forjável via `X-Forwarded-For` (throttling/auditoria), remoção de imagem ignorada pelo DRF
- [x] `/api/docs` restrito a administradores em produção; `manage.py check --deploy` sem alertas de segurança relevantes (só HSTS preload, opcional)
- [x] README com execução local, testes, produção e acessos de demonstração

## Seed
- [x] `python manage.py seed_demo [--reset]`: 3 estabelecimentos, usuários por perfil, agendas e pagamentos. Recusa rodar com `DEBUG=False`

## Testes (execução local em 26/12/2026)
- Backend: **129 testes Pytest passando** (venv e dentro do container); `ruff` limpo; `makemigrations --check` sem alterações
- Frontend: `tsc` sem erros; ESLint sem erros (21 avisos `set-state-in-effect`, padrão intencional de formulários, ver `eslint.config.mjs`); `next build` ok
- E2E Playwright: **13 testes passando** (8 no celular Pixel 7 e 5 no desktop), executados 2 vezes seguidas sem falhas:
  - agendamento público completo → painel: chegada, início, finalização e pagamento → histórico do cliente; consulta em outro aparelho exige celular
  - onboarding de novo negócio até a página pública funcionando
  - superadmin suspende (página pública bloqueia, painel fica somente leitura) e reativa; auditoria registra
  - isolamento entre empresas via API (inclusive com `X-Tenant` forjado)
  - todas as páginas do painel e da plataforma sem erros de console; permissões do profissional
  - upload, exibição e remoção de logotipo

## Pendências reais
- Integração WhatsApp exige credenciais da Meta e templates aprovados. O provedor está pronto e fica desativado sem credenciais; no modo simulação nada é enviado e o painel avisa.
- Gateway de pagamento recorrente não integrado: mensalidades são lançadas e baixadas manualmente pelo superadmin.
- Textos de privacidade e termos precisam de revisão jurídica antes do lançamento. O e-mail de contato vem de `NEXT_PUBLIC_SUPPORT_EMAIL` (não definido).
- HTTPS em produção depende de domínio e certificado (há um bloco de exemplo no Nginx).
- Avisos de lint `set-state-in-effect`: migrar formulários para remontagem via `key` (melhoria, não é bug).
- Remarcação pelo cliente: a disponibilidade pública não exclui o próprio horário atual (o horário atual aparece ocupado até a remarcação).

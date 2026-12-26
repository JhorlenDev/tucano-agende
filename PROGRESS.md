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

## Seed
- [x] `python manage.py seed_demo [--reset]` — 3 estabelecimentos, usuários por perfil, agendas, pagamentos

## Testes (backend)
- 124 testes Pytest passando (`backend/tests/`) — última execução local nesta data.

## Em andamento
- [ ] Frontend Next.js (Fases 1–6 de interface)
- [ ] Playwright E2E (mobile)
- [ ] Docker produção (Nginx + Gunicorn) validado

## Pendências reais
- Integração WhatsApp exige credenciais da Meta e templates aprovados (provedor pronto, desativado sem credenciais).
- Gateway de pagamento recorrente não integrado (mensalidades manuais pelo superadmin).

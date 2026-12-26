# Tucano Agende — Arquitetura

> Produto da **Tucano Dev** · *Seu tempo. Seu negócio.*

## Visão geral

```text
               ┌──────────────┐
  navegador ──►│    Nginx     │  (produção: TLS, proxy reverso, estáticos)
               └──┬────────┬──┘
                  │        │ /api, /admin, /static, /media
          /       ▼        ▼
          ┌──────────┐  ┌───────────────────┐   ┌────────────┐
          │ Next.js  │  │ Django + DRF      │──►│ PostgreSQL │
          │ (App     │  │ (Gunicorn)        │   └────────────┘
          │  Router) │  └───────┬───────────┘   ┌────────────┐
          └──────────┘          └──────────────►│   Redis    │
                         ┌──────────────────┐   └─────▲──────┘
                         │ Celery worker +  │─────────┘
                         │ Celery Beat      │
                         └──────────────────┘
```

* **Backend**: Django 5.2 LTS, DRF, SimpleJWT, drf-spectacular, Celery, PostgreSQL 17, Redis 7.
* **Frontend**: Next.js (App Router) + TypeScript, Tailwind CSS v4, componentes no padrão shadcn/ui,
  Lucide, TanStack Query, React Hook Form + Zod.
* **API**: REST versionada em `/api/v1/`, documentada em `/api/docs/` (Swagger) e `/api/schema/`.

## Multi-tenancy (banco único, isolamento lógico)

* Toda entidade de negócio herda `TenantModel` (FK obrigatória `tenant`, UUID como PK).
* O tenant **nunca** vem do frontend sem validação: é resolvido a partir do vínculo
  (`Membership`) do usuário autenticado. O cabeçalho opcional `X-Tenant` só escolhe entre
  vínculos que o usuário já possui; qualquer outro valor resulta em 403.
* Todas as views de painel herdam `TenantScopedViewSet`, que filtra `get_queryset()` pelo tenant
  resolvido e injeta o tenant no `perform_create()` — o campo `tenant` é somente leitura nos serializers.
* Serializers validam que objetos relacionados (serviço, profissional, cliente) pertencem ao mesmo tenant.
* Rotas públicas resolvem o tenant pelo `slug` e só expõem dados marcados como públicos.
* Tarefas Celery recebem IDs e recarregam o objeto já com o tenant; nada é inferido do payload.
* Arquivos enviados ficam em `media/tenants/<uuid>/...`.
* Testes em `backend/tests/test_tenant_isolation.py` provam que um tenant não lê nem altera dados de outro.

## Perfis

| Perfil | Onde | Como |
|---|---|---|
| Superadmin (Tucano Dev) | `/plataforma` e Django Admin | `User.is_platform_admin` |
| Proprietário | painel | `Membership.role = owner` |
| Profissional | painel | `Membership.role = professional` + `Professional.membership` |
| Recepcionista | painel | `Membership.role = receptionist` |
| Cliente | página pública | sem senha; código + token de gestão |

Permissões finas ficam em `Membership.permissions` (JSON) com padrões por papel
(ver `apps/tenants/permissions.py`).

## Motor de agendamento

`apps/scheduling/engine.py` calcula slots livres considerando: horário do estabelecimento, jornada
do profissional (com intervalos/almoço), folgas, férias, bloqueios, feriados, agendamentos ativos,
buffers dos serviços, antecedência mínima, limite máximo de dias e fuso horário do estabelecimento.

Proteção contra corrida em três camadas:

1. Revalidação da disponibilidade dentro de `transaction.atomic()`;
2. `SELECT ... FOR UPDATE` na linha do profissional (serializa reservas do mesmo profissional);
3. **Exclusion constraint** PostgreSQL (`btree_gist`) sobre `(professional_id, tstzrange(block_start, block_end))`
   para status ativos — garantia final no banco.

## Máquina de estados do atendimento

```text
pending ──► confirmed ──► waiting ──► in_progress ──► completed
   │            │  └──────────────────────▲
   │            ├──► no_show        (start direto)
   └────────────┴──► cancelled
```

Status financeiro é independente: `pending → partial → paid`, `refunded`.
Toda transição gera `AppointmentEvent` (quem, quando, de/para, motivo, dados anteriores).

## Notificações

Camada de provedores (`apps/notifications/providers/`): `simulation` (desenvolvimento, grava em log
e marca claramente como SIMULAÇÃO) e `whatsapp_cloud` (API oficial da Meta, ativa somente com
credenciais). Cada notificação tem `idempotency_key` única, contador de tentativas e log de erros.
Celery Beat agenda lembretes (ex.: 24h e 2h antes) e verificação de assinaturas.

## Assinaturas

Planos (preço, limites, recursos) são registros no banco editáveis pelo superadmin.
Ciclo: `trialing → active → past_due → (tolerância) → suspended`, `cancelled`.
Conta suspensa: painel somente leitura e página pública sem novos agendamentos. Dados nunca são excluídos
por inadimplência. Cobranças manuais (`SubscriptionInvoice`) até a integração com gateway.

## Estrutura

```text
backend/
  config/            settings (base/dev/prod/test), urls, celery
  apps/core/         modelos base, permissões, paginação, erros, utilidades
  apps/accounts/     usuário, autenticação (JWT header + cookie HttpOnly)
  apps/tenants/      estabelecimento, vínculos, horário de funcionamento, onboarding
  apps/professionals apps/services apps/customers
  apps/scheduling/   jornadas, bloqueios, feriados, motor de disponibilidade
  apps/appointments/ agendamentos, máquina de estados, histórico, API pública
  apps/finance/      pagamentos, despesas, comissões
  apps/subscriptions apps/notifications apps/reports apps/audit
  apps/backoffice/   API do superadmin (/api/v1/platform/)
frontend/src/app     rotas: /, /entrar, /criar-conta, /onboarding, /painel/*, /agendar/[slug], /plataforma/*
frontend/src/components  ui (shadcn/Base UI), shared, layout, agenda, public, platform
frontend/e2e         testes Playwright (celular e desktop)
infrastructure/nginx configuração do proxy de produção
scripts/             utilitários locais (ex.: local-env.sh)
```

## Frontend

- Next.js (App Router) com componentes de cliente e TanStack Query; o Django é a única fonte de verdade.
- A API é chamada na mesma origem (`/api`): em dev, pelos rewrites do Next; em produção, pelo Nginx. Assim os cookies HttpOnly e o CSRF funcionam sem CORS.
- Layouts guardam as rotas: `/painel` exige vínculo ativo; `/plataforma` exige `is_platform_admin`. A autorização real é sempre do backend.
- A página pública `/agendar/[slug]` aplica a cor do estabelecimento aos tokens do tema (`BrandScope`) e não é indexada (`robots: noindex`). Não existe listagem de estabelecimentos.
- O token de gestão do agendamento fica salvo no aparelho do cliente (localStorage). Links com token usam o fragmento `#t=`, que não vai para logs de servidor. Em outro aparelho, a consulta exige código e celular.

## Produção

`docker-compose.prod.yml`: Nginx (porta pública única) → Next standalone e Gunicorn. Worker e beat do Celery. PostgreSQL e Redis ficam só na rede interna. A cada início, o backend roda `migrate` e `collectstatic`. O Nginx serve `/static` e `/media` (somente imagens, com CSP restritiva), aplica rate limit por rota e registra logs sem query string. `TRUSTED_PROXY_COUNT` define quantos proxies são confiáveis para obter o IP real (throttling e auditoria).

## Testes

- Backend: Pytest (`backend/tests`), incluindo isolamento entre empresas, concorrência e uploads.
- E2E: Playwright (`frontend/e2e`) contra a stack Docker. Projeto `mobile` (Pixel 7) para todos os fluxos; `desktop` para os principais.

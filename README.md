# Tucano Agende

**Seu tempo. Seu negócio.** — SaaS de agendamento e gestão para barbearias, salões, nail designers, maquiadoras, designers de sobrancelha e clínicas de estética. Desenvolvido pela Tucano Dev.

Cada estabelecimento tem uma **página de agendamento exclusiva** (`/agendar/<link>`). Não há vitrine, marketplace, busca pública nem listagem de empresas.

## Stack

| Camada | Tecnologias |
| --- | --- |
| Backend | Django 5.2 LTS, Django REST Framework, PostgreSQL 17, Redis 7, Celery + Beat, SimpleJWT, drf-spectacular, Pytest |
| Frontend | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui (Base UI), Lucide, TanStack Query, React Hook Form, Zod |
| Infra | Docker Compose (dev e prod), Gunicorn, Nginx, health checks |
| Testes | Pytest (backend), Playwright (E2E, celular e desktop) |

Arquitetura e decisões: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) e [docs/adr/](docs/adr/). Andamento: [PROGRESS.md](PROGRESS.md).

## Rodando localmente (Docker)

Pré-requisito: Docker com Compose v2.

```bash
cp .env.example .env
docker compose up -d --build            # db, redis, backend, worker, beat, frontend
docker compose exec backend python manage.py seed_demo --reset   # dados de demonstração (somente dev)
docker compose exec backend python manage.py seed_demo --clean   # só Salão da Ana e Barbearia do João, sem agendamentos
```

| Serviço | Endereço |
| --- | --- |
| Aplicação | http://localhost:3010 |
| API / Swagger | http://localhost:3010/api/docs/ |
| Django Admin | http://localhost:8010/admin/ |
| PostgreSQL / Redis (host) | 127.0.0.1:5440 / 127.0.0.1:6390 |

Todas as portas ficam ligadas somente em `127.0.0.1`.

### Acessos de demonstração (somente desenvolvimento)

Senha de todos: `Demo@2026`. O comando `seed_demo` se recusa a rodar com `DEBUG=False`.

| Perfil | E-mail | Estabelecimento / plano |
| --- | --- | --- |
| Superadmin (Tucano Dev) | admin@tucanoagende.dev | área `/plataforma` |
| Proprietário + profissional | joao@barbearia.demo | Barbearia do João · Profissional |
| Profissional | pedro@barbearia.demo | Barbearia do João |
| Profissional solo | bella@studiobella.demo | Studio Bella · Individual |
| Proprietária | ana@salaoana.demo | Salão da Ana · Empresarial |
| Profissional | carla@salaoana.demo | Salão da Ana |
| Recepcionista | recepcao@salaoana.demo | Salão da Ana |

Páginas públicas: `/agendar/barbearia-joao`, `/agendar/studio-bella`, `/agendar/salao-ana`.

## Testes

```bash
# Backend (dentro do container)
docker compose exec backend pytest

# Backend (venv local apontando para o Postgres/Redis do compose)
cd backend && python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
source ../scripts/local-env.sh && .venv/bin/pytest && .venv/bin/ruff check .

# Frontend
cd frontend && npm ci
npm run typecheck && npm run lint && npm run build

# E2E (com a stack de dev no ar; recria os dados de demonstração)
npx playwright install chromium
npm run test:e2e            # celular (Pixel 7) + desktop
npm run test:e2e:mobile
```

## Produção

```bash
cp .env.prod.example .env.prod     # preencha segredos, domínio e credenciais (nunca versione)
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.prod exec backend python manage.py createsuperuser
```

- O Nginx é o único serviço com porta publicada. PostgreSQL e Redis ficam só na rede interna.
- Ao iniciar, o backend aplica as migrations e roda `collectstatic`. Os planos padrão são criados por migration.
- HTTPS: termine o TLS no Nginx (há um bloco de exemplo em `infrastructure/nginx/nginx.conf`) ou num balanceador. Se houver um proxy à frente do Nginx, ajuste `TRUSTED_PROXY_COUNT`.
- `/api/docs/` e `/api/schema/` exigem usuário administrador em produção.
- O `createsuperuser` já cria o usuário como superadmin da plataforma (`is_platform_admin`). Outros usuários podem ser promovidos pelo Django Admin.

## Integrações que dependem de credenciais

- **WhatsApp**: o provedor `whatsapp_cloud` usa a API oficial (WhatsApp Business Platform). Sem token e número configurados, o sistema usa o modo `simulation`: registra as mensagens, mas **não envia nada**, e o painel avisa isso.
- **Pagamentos da assinatura**: ainda não há gateway integrado. O superadmin lança as mensalidades e registra os pagamentos manualmente.

# Tucano Agende — frontend

Next.js (App Router) + TypeScript. Veja o [README principal](../README.md) para rodar a stack completa.

- `src/app` — rotas (`/`, `/entrar`, `/criar-conta`, `/onboarding`, `/painel/*`, `/agendar/[slug]`, `/plataforma/*`)
- `src/components` — `ui` (shadcn/Base UI), `shared`, `layout`, `agenda`, `public`, `platform`
- `src/lib` — cliente da API (`api.ts`), tipos, formatação e queries
- `e2e` — testes Playwright

Sem Docker: `npm ci && npm run dev` (a API é encaminhada para `BACKEND_INTERNAL_URL`, padrão `http://localhost:8010`).

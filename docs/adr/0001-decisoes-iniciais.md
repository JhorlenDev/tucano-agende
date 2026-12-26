# ADR 0001 — Decisões técnicas iniciais

Data: 2026-12-25 · Status: aceito

1. **Django 5.2 LTS** em vez de 6.x: suporte longo (até abr/2028) e compatibilidade comprovada com DRF,
   SimpleJWT e drf-spectacular.
2. **Banco único com isolamento lógico** (coluna `tenant_id`) em vez de schema-por-tenant: operação
   mais simples, migrations únicas, relatórios de plataforma triviais. O isolamento é garantido por
   classes base de views/serializers e coberto por testes.
3. **UUID como chave primária** em entidades expostas na API, evitando enumeração.
4. **Autenticação**: SimpleJWT com rotação e blacklist de refresh. Web usa cookies `HttpOnly`
   (`ta_access`, `ta_refresh`, `SameSite=Lax`, `Secure` em produção) + CSRF double-submit para métodos
   inseguros. Apps móveis (Flutter) usam `Authorization: Bearer` via `/auth/token/`.
5. **Mesma origem no navegador**: o Next.js faz *rewrite* de `/api/*` para o backend em dev; em produção
   o Nginx roteia. Isso dispensa CORS para o painel web; CORS fica restrito a origens configuradas.
6. **Exclusion constraint** (`btree_gist`) como garantia final contra sobreposição de agendamentos.
7. **Cliente sem senha**: agendamento por nome + telefone. Gestão por link com token aleatório
   (armazenado apenas como hash SHA-256) ou código de 8 caracteres + telefone, com rate limiting e
   respostas genéricas (anti-enumeração).
8. **Valores monetários** sempre `Decimal` (`DecimalField(max_digits=10, decimal_places=2)`).
9. **Agendamento com múltiplos serviços** gera um único `Appointment` com `AppointmentItem`s (snapshot
   de nome/preço/duração), um único profissional que realiza todos os serviços.
10. **Buffers**: o bloco ocupado é `[início − maior buffer_antes, fim + maior buffer_depois]`. O atendimento
    em si precisa caber na jornada; os buffers só não podem colidir com outros agendamentos.
11. **Componentes shadcn/ui** são escritos no repositório (padrão do shadcn) sobre primitivas Radix,
    com tokens semânticos em CSS variables (Tailwind v4 `@theme`).
12. **Sem processamento real de pagamentos**: pagamentos de atendimentos são registros manuais;
    mensalidades são geridas manualmente pelo superadmin até a integração com gateway.

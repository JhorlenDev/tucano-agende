# Uso: source scripts/local-env.sh
# Aponta o backend rodando fora do Docker (venv) para o Postgres/Redis do docker compose.
export POSTGRES_HOST=127.0.0.1
export POSTGRES_PORT="${POSTGRES_LOCAL_PORT:-5440}"
export POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-tucano_dev_password}"
export REDIS_URL="redis://127.0.0.1:${REDIS_LOCAL_PORT:-6390}/0"

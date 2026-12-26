import { execSync } from "node:child_process";
import path from "node:path";

/** Recria os dados de demonstração e limpa contadores de rate limit (somente ambiente local). */
export default function globalSetup() {
  if (process.env.E2E_SKIP_SEED) return;
  const root = path.resolve(__dirname, "..", "..");
  const run = (cmd: string) => execSync(`docker compose exec -T backend ${cmd}`, { cwd: root, stdio: "inherit" });
  run("python manage.py seed_demo --reset");
  run(`python manage.py shell -c "from django.core.cache import cache; cache.delete_pattern('throttle_*')"`);
}

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Formulários de edição sincronizam o estado local com dados do servidor ao abrir (padrão intencional).
      // Mantido como aviso para revisão gradual (migrar para remontagem via `key`).
      "react-hooks/set-state-in-effect": "warn",
      // Imagens enviadas pelos estabelecimentos vêm do backend (/media) com tamanhos variados.
      "@next/next/no-img-element": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);

export default eslintConfig;

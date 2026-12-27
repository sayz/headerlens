import parser from "@typescript-eslint/parser";
export default [
  { ignores: ["dist/**", "coverage/**", "node_modules/**", ".wrangler/**", "package-lock.json"] },
  {
    files: ["**/*.ts"],
    languageOptions: {
      parser,
      parserOptions: { ecmaVersion: "latest", sourceType: "module" },
      globals: {
        document: "readonly",
        navigator: "readonly",
        Blob: "readonly",
        URL: "readonly",
        setTimeout: "readonly",
        HTMLElement: "readonly",
        HTMLFormElement: "readonly",
        HTMLTextAreaElement: "readonly",
        HTMLButtonElement: "readonly",
        HTMLElementTagNameMap: "readonly",
      },
    },
    rules: {
      "no-debugger": "error",
      "no-var": "error",
      "prefer-const": "error",
      "no-fallthrough": "error",
      "no-unreachable": "error",
      "no-constant-condition": "error",
      "no-empty": "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
    },
  },
  {
    files: ["**/*.mjs"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
    rules: {
      "no-debugger": "error",
      "no-var": "error",
      "prefer-const": "error",
      "no-fallthrough": "error",
      "no-unreachable": "error",
      "no-empty": "error",
      "no-eval": "error",
    },
  },
];

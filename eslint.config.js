import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "coverage/**"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  { files: ["apps/web/src/**/*.{ts,tsx}"], ...reactHooks.configs.flat.recommended },
  {
    // The design rule, enforced: detection must not depend on the explanation layer or a network.
    files: ["packages/core/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@paytriage/*"], message: "core must not depend on other packages." },
            { group: ["node:*", "http", "https", "fs"], message: "core must stay pure: no I/O." },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: "core must not use the network." },
        { name: "Date", message: "core must not read the clock. Work on the message's own dates." },
      ],
    },
  },
  {
    // Labels must come from the defect that was planted, never from the code being measured.
    files: ["eval/src/generator/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@paytriage/core", "@paytriage/explain"], message: "The generator must not see the validator." }] },
      ],
    },
  },
);

import js from "@eslint/js";
import hooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "dist-cli/**", "src-tauri/**"] },
  js.configs.recommended,
  { files: ["scripts/**"], languageOptions: { globals: { console: "readonly" } } },
  tseslint.configs.recommended,
  hooks.configs.flat.recommended,
);

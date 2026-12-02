import { defineConfig } from "vite";
import { ember } from "@nullvoxpopuli/ember-vite";
import { scopedCSS } from "ember-scoped-css/vite";

export default defineConfig({
  plugins: [ember(), scopedCSS()],
});

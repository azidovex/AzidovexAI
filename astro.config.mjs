import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://ai.azidovex.cyou",
  output: "static",
  integrations: [sitemap()],
});

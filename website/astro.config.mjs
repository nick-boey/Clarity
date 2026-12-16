import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://nick-boey.github.io",
  base: "/Clarity",
  trailingSlash: "always",
  integrations: [
    starlight({
      title: "Clarity",
      description: "Check Markdown glossaries, browse a domain model and follow changes in Git.",
      expressiveCode: {
        themes: ["everforest-dark"],
        styleOverrides: { borderRadius: "0.35rem", codeFontSize: "0.875rem" },
      },
      components: {
        Header: "./src/components/Header.astro",
        Hero: "./src/components/Home.astro",
        ThemeProvider: "./src/components/Theme.astro",
      },
      customCss: ["./src/styles/global.css", "./src/styles/home.css"],
      sidebar: [
        { label: "Guides", items: ["getting-started", "adopting", "skills"] },
        { label: "Glossary format", items: ["format", "relations", "spec/glossary-format"] },
        { label: "Reference", items: ["commands", "findings", "history", "spec/model", "spec/history", "spec/checks"] },
        {
          label: "Examples",
          items: [
            { label: "Clarity Domain Map", link: "/examples/clarity/" },
            { label: "Cargo shipping", link: "/examples/cargo/" },
          ],
        },
      ],
    }),
  ],
});

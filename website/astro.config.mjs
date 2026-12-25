import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://nick-boey.github.io",
  base: "/Clarity",
  trailingSlash: "always",
  redirects: { "/standard-view": "/Clarity/geographic-map-view/", "/patterns": "/Clarity/boundaries/" },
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
        Sidebar: "./src/components/Sidebar.astro",
        Hero: "./src/components/Home.astro",
      },
      customCss: ["./src/styles/global.css", "./src/styles/home.css"],
      sidebar: [
        { label: "Start here", items: ["quick-start", "install", "first-model"] },
        { label: "Guides", items: ["geographic-map-view", "skills", "adopting", "history"] },
        { label: "Glossary format", items: ["format", "relations", "boundaries", "spec/glossary-format"] },
        {
          label: "Reference",
          items: ["commands", "findings", "spec/model", "spec/history", "spec/architecture-format", "spec/checks"],
        },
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

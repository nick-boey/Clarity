# Clarity documentation

Use the version of Node in `.nvmrc` and a full Git checkout. From the repository root, install both sets of dependencies once.

```sh
npm ci
npm ci --prefix website
```

Run `npm run docs` to build the Astro and Starlight site, generate the Pagefind search index and check all internal links. The result is in `website/dist`. Run `npm run docs:dev` for live edits at `/Clarity/`. Search is available in a production build.

Edit the guides in `website/src/content/docs`. The build reads the specifications directly from `docs/`, adjusts links and writes temporary copies under `src/content/docs/spec`. Restart the development server after changing a specification or model. For a diagram in MDX, use the Mermaid component in `relations.mdx`.

The contour map scrolls with the guides by default. Turn off **Scroll background** below the sidebar links to keep it fixed. The browser remembers this setting across documentation pages.

To export another model from a Git repository, run `node website/scripts/export.mjs PATH_TO_MODEL OUTPUT_DIRECTORY`. Choose an empty output directory. Serve the files over HTTP. A copy contains the glossary sources, history and any uncommitted model edits, and the Module Map, Architecture Model and Documents if the repository has them. LikeC4 has to be installed there for its Architecture Model to be read.

Run `node --test website/test/*.mjs` after changing the export.

## Publish

In **Settings → Pages**, select **GitHub Actions** as the source. The Documentation workflow builds every pull request and publishes pushes to `main` at [nick-boey.github.io/Clarity](https://nick-boey.github.io/Clarity/). For forks, adjust the site and base in the Astro config, the link checker, CLI finding links and Markdown links before publishing.

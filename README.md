# Knowledge Engine

A public, responsive, content-first Computer Science and Systems Engineering knowledge library.

## Prototype scope

- Eight knowledge collections with complete syllabus outlines.
- First two topics in each collection are published as reading pages.
- Remaining topics are visible and labelled **Upcoming**.
- No login, user accounts, backend, database, or personal progress tracking.
- Static Astro output hosted on GitHub Pages.

## Local development

Requires Node.js 22 or later.

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## GitHub Pages deployment

1. Create a public repository named `knowledge-engine`.
2. Push this project to its `main` branch.
3. In repository Settings → Pages, select **GitHub Actions** as the build and deployment source.
4. The workflow in `.github/workflows/deploy.yml` builds and deploys on every push to `main`.
5. The expected project URL is `https://<username>.github.io/knowledge-engine/`.

The content is public. Do not add credentials, private notes, tokens, or personal information.

## Content conventions

Curriculum metadata lives in `src/data/curriculum.ts`. Published lessons live in `src/content/lessons/` as Markdown or MDX. Curriculum entries are deliberately separate from the content so upcoming topics can be displayed before their reading material is written.

## Publishing guide

See [`docs/PUBLISH_TO_GITHUB.md`](docs/PUBLISH_TO_GITHUB.md) for PowerShell commands to add the prototype to the repository and enable GitHub Pages.

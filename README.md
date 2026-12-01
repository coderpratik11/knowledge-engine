# Knowledge Engine

A public, responsive, content-first Computer Science and Systems Engineering knowledge library.

## Prototype scope

- Eight knowledge collections with complete syllabus outlines.
- 128 syllabus topics across eight knowledge collections.
- Published topics show a **VIEW** link; other syllabus topics show **Upcoming**.
- No login, user accounts, backend, database, or personal progress tracking.
- Static Astro output hosted on GitHub Pages.

## Local development

Requires Node.js 22 or later.

```bash
npm install
npm run dev
```

To manage lesson Markdown from the curriculum page, start the local file API in a second terminal:

```bash
npm run editor
```

On Windows, you can instead double-click [`start-local.bat`](./start-local.bat) to open the site and file API in separate terminal windows. Keep both windows open while using the local manager; close them to stop the services.

Open the site at `http://localhost:4321/knowledge-engine/curriculum/`. Published topics show a **VIEW** link to the lesson. Draft files show **PREVIEW**, which opens a local preview without publishing. Use **Upload .MD** or **Manage .MD** to upload, replace, or delete a topic's file. The selected filename is not important: it is copied to `src/content/lessons/<topic-id>.md`, and the original file is left unchanged. This tool cannot create, edit, or delete curriculum sections or topics. It has no password and the file API binds only to `127.0.0.1`; it is available only during local development and is not included in the GitHub Pages site.

Uploads change your local working tree. To publish them on GitHub Pages, review and commit the Markdown file, then push the commit to `main`. The curriculum JSON remains unchanged.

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

Curriculum metadata lives in `src/data/curriculum.json` and is fixed by the local Markdown manager. Lessons live in `src/content/lessons/` as Markdown, with a filename matching the topic ID. The curriculum supplies the topic title and summary; the Markdown file supplies lesson content and publication status. A file with frontmatter `status: reviewed` or `status: available` is published. Missing files and all other statuses, including `draft`, remain Upcoming. To publish, review the lesson and set its frontmatter status to `reviewed` (or `available`); to unpublish, set it to `draft` or delete it.

## Publishing guide

See [`docs/PUBLISH_TO_GITHUB.md`](docs/PUBLISH_TO_GITHUB.md) for PowerShell commands to add the prototype to the repository and enable GitHub Pages.

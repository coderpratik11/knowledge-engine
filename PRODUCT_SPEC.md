# Knowledge Engine — Product and Architecture Specification

## Product

A public, responsive, content-first computer science and systems engineering knowledge library. Primary use is personal learning, but the educational content is public and readable without login.

## Prototype non-goals

No authentication, accounts, backend API, database, personal progress tracking, cross-device synchronization, automated grading, or AI chat.

The local authoring utility is a development-only Markdown file manager. It has no password, binds to loopback, and can upload, replace, or delete topic Markdown only; it cannot change the curriculum JSON. It is not part of the production static site.

## User experience

- Responsive desktop and mobile browser layouts.
- Overview page with eight knowledge collections.
- Curriculum page with the full syllabus, **VIEW** links for published lessons, and **Upcoming** for unpublished topics.
- Knowledge reader for published subjects.
- Search across published subjects.
- References page and project/about page.
- No personal data collection or account requirement.

## Collections

A. Computer Architecture
B. Operating Systems & Linux
C. Networking
D. Distributed Systems
E. Cloud & Virtualization
F. GPU & AI Infrastructure
G. System Design
H. Engineering Practices & DevOps

## Availability policy

All 128 subjects begin as `upcoming`. A topic becomes `available` when a matching Markdown file exists and its frontmatter `status` is `reviewed` or `available`. Missing files and other statuses, including `draft`, remain `upcoming`. During development, local Markdown files can be previewed without changing publication status. The local manager does not edit the curriculum; its upload, replace, and delete operations affect only the Markdown file. Review the file and commit it to publish the change through GitHub Pages.

## Stack

- Astro static site generation.
- TypeScript for curriculum metadata and interaction scripts.
- Markdown/MDX for original educational content.
- Mermaid for diagrams where useful; SVG for carefully authored figures.
- CSS with responsive layouts.
- GitHub Actions for build and deploy.
- GitHub Pages for public static hosting.

## Content architecture

`src/data/curriculum.json` is the fixed syllabus source, normalized and typed by `src/data/curriculum.ts`. Reading pages live in `src/content/lessons/`, named after their topic IDs. A lesson's Markdown frontmatter controls publication state; the curriculum supplies its title and summary. Keep each lesson independent of UI components so it remains portable if the site framework changes. Source citations belong in each lesson's Further Reading section; add precise chapter/section/page references whenever content is expanded.

## Lesson editorial standard

Each published lesson should contain learning objectives, prerequisites, motivation/problem statement, accurate mental model, mechanism/implementation, worked example, diagrams where useful, engineering implications, failure modes, performance implications, knowledge check, practical investigation, further reading, and observable evidence for mastery Levels 1–4.

Distinguish portable concepts from vendor/version-specific behaviour. Never represent hypothetical proprietary architecture as fact. Cite primary sources, specifications, official documentation, textbooks, university material, research papers, and credible engineering writing. Do not reproduce copyrighted books or paid course content.

## Hosting

Public repository named `knowledge-engine`, default branch `main`. GitHub Pages configured with GitHub Actions as its deployment source. Astro uses the GitHub project-site base path `/<repository-name>` and site URL `https://<owner>.github.io`.

## Security and privacy

Public educational material only. Never commit API tokens, credentials, private notes, personal assessment answers, or private learning history. Since GitHub Pages serves public static files, the public repository should be treated as fully visible.

## Future extensions (not prototype scope)

- Objective quizzes and non-personal lab worksheets.
- A browser-local reading checklist, only if desired and clearly marked as device-local.
- A private progress service with authentication and synchronization, only after a separate privacy/security design.
- User accounts, grading APIs, and databases are not required for the current prototype.

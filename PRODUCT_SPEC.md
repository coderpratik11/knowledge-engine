# Knowledge Engine — Product and Architecture Specification

## Product

A public, responsive, content-first computer science and systems engineering knowledge library. Primary use is personal learning, but the educational content is public and readable without login.

## Prototype non-goals

No authentication, accounts, backend API, database, personal progress tracking, cross-device synchronization, automated grading, or AI chat.

## User experience

- Responsive desktop and mobile browser layouts.
- Overview page with eight knowledge collections.
- Curriculum page with full syllabus and explicit Available / Upcoming states.
- Knowledge reader for published subjects.
- Search across published subjects.
- References page and project/about page.
- No personal data collection or account requirement.

## Collections

A. Computer Architecture
B. Operating Systems & Linux
C. Computer Networking
D. Distributed Systems
E. Cloud & Virtualization
F. GPU & AI Infrastructure
G. Large-Scale System Design
H. Engineering Practices & DevOps

## Initial availability policy

The first two subjects in each collection are marked `available`, for 16 initial reading pages. All remaining subjects are included in the curriculum metadata and shown as `upcoming`. Availability must be driven by metadata, not inferred from file presence alone. CI/content validation should be added before broader publishing.

## Stack

- Astro static site generation.
- TypeScript for curriculum metadata and interaction scripts.
- Markdown/MDX for original educational content.
- Mermaid for diagrams where useful; SVG for carefully authored figures.
- CSS with responsive layouts.
- GitHub Actions for build and deploy.
- GitHub Pages for public static hosting.

## Content architecture

`src/data/curriculum.ts` is the current typed syllabus source. Published reading pages live in `src/content/lessons/`. Keep each lesson independent of UI components so it remains portable if the site framework changes. Source citations belong in each lesson's Further Reading section; add precise chapter/section/page references whenever content is expanded.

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

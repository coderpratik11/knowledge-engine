# Knowledge Engine content standards

## Purpose

The library teaches the mechanisms beneath computing systems. It is not an interview cheat sheet, certification cram sheet, or link directory.

## Required lesson sections

1. Learning objectives
2. Prerequisites
3. Why the concept exists
4. Accurate mental model
5. Mechanism and implementation details
6. Worked examples and diagrams where useful
7. Mathematical reasoning where applicable
8. Engineering implications
9. Failure scenarios
10. Performance considerations
11. Practical investigation
12. Knowledge check
13. Further reading with traceable sources
14. Mastery evidence for explain, demonstrate, diagnose, and design

## Editorial rules

- Define assumptions and scope.
- Distinguish conceptual models from implementation specifics.
- Distinguish vendor-specific terminology from general concepts.
- Avoid inventing proprietary internals.
- Link primary specifications and official documentation when applicable.
- Attribute ideas, quotations, diagrams, and research findings.
- Do not reproduce copyrighted chapters or paid course materials.
- Explain uncertainty and architecture/version differences.
- Prefer reproducible commands and safe, read-only investigations.
- Mark any production-changing operation with explicit safety warnings.

## Publication states

- Set Markdown frontmatter `status: reviewed` or `status: available` only after the lesson has passed technical and editorial review. Either value makes its topic Available.
- Use `status: draft` (or omit the status) while the lesson is in progress; these files remain Upcoming.
- A syllabus topic with no matching Markdown file is Upcoming.
- The local curriculum page provides a PREVIEW link for drafts and a VIEW link for published lessons, plus topic-specific Upload/Manage links during development. Previewing a draft does not publish it. Uploading, replacing, and deleting changes only `src/content/lessons/<topic-id>.md`; the curriculum is not editable through this tool.
- To publish changes to GitHub Pages, review and commit the Markdown file, then push it to `main`.

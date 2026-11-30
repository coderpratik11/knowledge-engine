## Learning objectives

Explain what version control records, distinguish the working tree, staging area, and repository history, and understand Git's object-based model of content and commits.

## Why version control exists

Software changes continuously. Developers need to see what changed, compare versions, experiment safely, collaborate, and recover from mistakes. Version control stores a history of project states and the relationships between them.

Git is a distributed version control system. A local clone contains repository history, so many operations—history inspection, branching, committing, and diffing—do not require a network connection. A remote such as GitHub is a collaboration and hosting point, not the only place where the history exists.

## Three areas to distinguish

- **Working tree:** The files currently checked out and being edited.
- **Staging area (index):** The proposed content for the next commit.
- **Repository:** The committed object history and references that identify it.

The staging area matters because a commit records the staged snapshot, not necessarily every modification in the working tree.

```text
Edit files
   ↓
Working tree
   ↓ git add
Staging area / index
   ↓ git commit
Repository history
   ↓ git push
Remote repository
```

## Git's object model

Git stores content using objects. The central object types are:

- **Blob:** File content.
- **Tree:** A directory-like structure that names blobs and other trees.
- **Commit:** A snapshot reference with metadata and a parent commit (or parents for a merge).
- **Tag:** A named reference, often used for releases; annotated tags are objects with metadata.

A commit does not simply store a full independent copy of every file. It points to a tree representing the project snapshot. Git's content-addressed object model identifies objects by a hash of their content and type. Current Git commonly uses SHA-1 repositories, with SHA-256 repository format support; do not assume every repository uses the same hash algorithm.

## Inspecting a repository

```bash
git status
git diff
git diff --staged
git log --oneline --decorate --graph -10
git cat-file -t HEAD
git cat-file -p HEAD
```

`git status` summarizes the working tree and index. `git diff` compares unstaged working-tree changes with the index. `git diff --staged` compares staged content with the current commit. `git cat-file` inspects underlying Git objects.

## A simple workflow

```bash
git init demo
cd demo
printf '# Demo\n' > README.md
git status
git add README.md
git diff --staged
git commit -m "Add project README"
git log --oneline
```

The first commit establishes a snapshot. Subsequent commits record new snapshots and point to parent commits, forming a history graph.

## Engineering connection

Version control is not only a backup mechanism. It supports reproducible builds, code review, release traceability, configuration history, and controlled infrastructure changes. In Infrastructure as Code, a reviewed Git change can become the auditable source of a planned infrastructure modification.

## Knowledge check

1. What is the difference between the working tree, index, and repository?
2. Why does `git diff` show different information from `git diff --staged`?
3. What does a Git commit point to?
4. Why can Git operations work offline?
5. Why should infrastructure configuration changes be version-controlled and reviewed?

## Practical investigation

Create a temporary repository, make two commits, and inspect the commit, tree, and blob objects. Draw the object graph and identify which tree corresponds to each commit. Then modify a file without staging it and compare `git diff` with `git diff --staged`.

## Further reading

- Pro Git book, chapters 1 and 10: https://git-scm.com/book/en/v2
- Git documentation: https://git-scm.com/docs
- Git object model: https://git-scm.com/book/en/v2/Git-Internals-Git-Objects

## Mastery evidence

- **Level 1:** Explain Git's three areas and core object types.
- **Level 2:** Create a repository, commit changes, and inspect underlying objects.
- **Level 3:** Diagnose unexpected staged/unstaged state and reconstruct history.
- **Level 4:** Design a version-control workflow for code and infrastructure with traceable releases.

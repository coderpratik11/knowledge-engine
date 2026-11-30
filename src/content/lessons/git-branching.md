## Learning objectives

Explain what a branch represents in Git, create and move between branches, distinguish merge from rebase, and resolve a basic merge conflict safely.

## A branch is a movable reference

A Git branch is a named reference to a commit. It is not a separate copy of the whole project. When a commit is created while a branch is checked out, that branch reference advances to the new commit. This makes branches inexpensive and encourages experimentation.

`HEAD` usually identifies the currently checked-out branch, or points directly to a commit in detached-HEAD state.

## Creating and switching branches

```bash
git switch -c feature/lesson-search
# make and commit a change

git switch main
```

The feature branch and main branch can now point to different commits. Their shared history remains common until they diverge.

## Merge

A merge combines histories. If one branch is simply ahead of another, Git may perform a fast-forward update. If both branches have new commits, Git may create a merge commit whose parents record both lines of history. A merge preserves the fact that two histories were developed independently.

```text
      A---B  feature
     /     \
O---        M  main after merge
     \     /
      C---D
```

This is a conceptual graph, not a required commit shape for every merge.

## Rebase

Rebase takes commits from one line of history and replays them on a new base. It creates new commit identities because the parent relationships and resulting commit objects change. Rebase can produce a linear history, but it rewrites history.

```bash
git switch feature/lesson-search
git rebase main
```

Do not casually rebase commits that other people already depend on unless the collaboration workflow explicitly supports coordinated history rewriting. Shared branch history changes can disrupt collaborators.

## Merge conflicts

A conflict occurs when Git cannot automatically combine changes. The conflict markers show competing content. Resolve the file deliberately, remove the markers, run tests, stage the resolved file, and finish the merge or rebase as instructed by Git.

```bash
git status
# edit conflicted files

git diff
git add path/to/resolved-file
# then complete the operation with git commit or git rebase --continue
```

If the result is unclear, `git merge --abort` or `git rebase --abort` can return to the pre-operation state in many situations. Check status and understand the operation before aborting.

## Engineering connection

A good branching workflow reduces integration risk. Short-lived branches, small changes, automated tests, and reviewable pull requests make it easier to identify regressions. Infrastructure repositories need extra care because a merge can change live configuration or deployment behaviour.

## Knowledge check

1. What does a branch name refer to?
2. What does `HEAD` identify?
3. What is the difference between a merge commit and a fast-forward?
4. Why does rebase create new commit identities?
5. Why is rebasing shared published history risky?

## Practical investigation

Create `main` and a feature branch. Make one distinct commit on each branch, inspect the graph with `git log --oneline --graph --decorate --all`, and perform a merge. Repeat in a disposable repository using rebase. Compare the resulting graphs and commit IDs.

## Further reading

- Pro Git book, chapter 3: https://git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell
- Git documentation: https://git-scm.com/docs/git-merge
- Git documentation: https://git-scm.com/docs/git-rebase

## Mastery evidence

- **Level 1:** Explain branches, HEAD, merge, and rebase.
- **Level 2:** Create branches and complete merge/rebase exercises.
- **Level 3:** Resolve conflicts and diagnose unintended history changes.
- **Level 4:** Design a collaboration and release branching strategy with explicit risk controls.

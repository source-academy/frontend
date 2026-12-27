# AI Agent Instructions

## Commands

Use the scripts in `package.json`, not the tools directly.

* Format: `yarn format` (oxfmt, not Prettier; `yarn format:ci` lists unformatted files)
* Lint: `yarn lint`
* Test: `yarn test` (Vitest, with `TZ=Asia/Singapore`), e.g. `yarn test src/features/cseMachine` for one folder
* In a git worktree, run `yarn install` there first

## Comments

* Write no comment by default. Add one only to say why: a constraint, a non-obvious decision, a workaround, an invariant, or a trap.
* Never say what the code already says. Never tell history: no issue or pull request numbers (a TODO is the exception, below), review findings, "used to" or "previously". That belongs in the commit message and the pull request.
* No commented-out code. Delete it; git remembers.
* Documentation comments only where they say something that the name and the types do not, one to three lines unless they state a contract. This repository is an application, not a package: nobody outside it reads the doc comment of an exported symbol in an editor, so exporting a symbol is no reason to keep one that restates its name.
* A TODO links an issue: `TODO(#123): ...`. This is the one place for an issue number in a comment, because the link is what keeps the TODO from rotting.
* When you change or delete code, fix or delete the comments about it.
* No file in `src` is generated. Leave alone when cleaning up comments: `public/` (static assets; the Conductor dev fixtures under it are not committed) and the mocks in `src/commons/mocks`.
* To clean up existing comments, follow the guide at <https://docs.sourceacademy.org/developer/comment-cleanup>: one pull request per file, with the result of `scripts/comment-only-report.ts` from py-slang (<https://github.com/source-academy/py-slang/blob/main/scripts/comment-only-report.ts>), run from the root of this repository after committing: `yarn tsx <path-to-py-slang>/scripts/comment-only-report.ts origin/main`.

## TypeScript Rules

* Prefer `type`s over `interface`s for type definitions

## Frontend Rules

* Components should be function declarations, not function expressions
* Component props should be defined as a separate type, not inline
* Props should be destructured in the function parameters, not inside the function body
* As per the [TypeScript Rules](#typescript-rules), props should be defined as a `type`, not an `interface`
* Props should be named `Props` if unexported, or `ComponentNameProps` if exported
* Each file should only have one component, and the file name should match the component name
* **Exception:** For pages, the file name should be correspondent to the route segment (e.g. `_index.tsx` for the root route, `about.tsx` for the `/about` route, etc.), and the component name should end in `Page` (e.g. `IndexPage`, `AboutPage`, etc.)
* Components should be exported as a default export, not a named export
* The default export should be defined at the end of the file, not inline with the component definition
* If a component requires multiple sub-components, they should be defined in separate files, and the main component moved under a folder named after the main component, but using lowerCamelCase (e.g. `MainComponent` would be in `mainComponent/MainComponent.tsx`, and its sub-components would be in the same folder, but with their own file names corresponding to the sub-components' names)

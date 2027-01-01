# Working on the frontend

How to build and test is in the [README](../README.md); this page is for people who work on the code.

## Installation problems

- On Ubuntu, `No such file or directory: 'install'` means that the "yarn" being run is from the cmdtest package, not the JavaScript package manager. See this [StackOverflow post](https://stackoverflow.com/questions/46013544/yarn-install-command-error-no-such-file-or-directory-install).
- On Apple silicon, if installing `canvas` fails, install [its requirements](https://github.com/Automattic/node-canvas/wiki/Installation:-Mac-OS-X#homebrew) first.

## Languages and directories

All languages, including Python, run through Conductor. The directories Conductor loads from default to the public ones, and are editable on the Feature Flags page (top right down-arrow button, then Settings, then Feature Flags):

```
directory.language.url
https://source-academy.github.io/language-directory/directory.json

directory.plugin.url
https://source-academy.github.io/plugins/directory.json

directory.modules.url
https://source-academy.github.io/modules/modules.json
```

A deployment can pin these instead of leaving them to each user's browser. Set the three `REACT_APP_*_DIRECTORY_URL` variables in `.env` to fix the directory URLs for everyone. Pinned flags are shown read-only on the Feature Flags page, and take precedence over anything a user has previously set there.

## Environment variables

The project requires some environment variables to be set to work properly. In the `.env` file a few things need to be set up:

### Backend configuration

1. `REACT_APP_BACKEND_URL`: The base URL of the backend. If you are testing with a local backend, the value in `.env.example` matches the default development configuration of the backend.
1. `REACT_APP_USE_BACKEND`: Set to false if not running together with the [backend](https://github.com/source-academy/backend).
1. `REACT_APP_SHAREDB_BACKEND_URL`: The base URL of the [ShareDB collaborative editor backend](https://github.com/source-academy/sharedb-ace-backend). The protocol must be HTTP or HTTPS (it will automatically be set to WS/WSS as appropriate). **Must end in a trailing `/`.**
1. `REACT_APP_SICPJS_BACKEND_URL`: The base URL from which [SICP JS](https://github.com/source-academy/sicp) content is loaded.

### URL shortener configuration

Unless you need to use the shortener locally, you can leave these values blank. Otherwise, ask your backend engineer.

1. `REACT_APP_URL_SHORTENER_SIGNATURE`: The API key for the YOURLS URL shortener.
1. `REACT_APP_URL_SHORTENER_BASE`: The base URL of the YOURLS URL shortener. Unless you need to use the shortener locally, you can leave this blank. Otherwise, ask your backend engineer.

### Authentication provider configuration

If you are testing with a local backend, the values in `.env.example` match the default development configuration of the backend. Otherwise, your backend engineer should provide you with the configuration for the staging and/or production backend.

`n` is an integer starting from 1. The numbers must be consecutive i.e. if you have 5 authentication providers, the numbers must be 1, 2, 3, 4, and 5.

1. `REACT_APP_OAUTH2_PROVIDERn`: The provider ID of the nth authentication provider. This must match the backend configuration.
1. `REACT_APP_OAUTH2_PROVIDERn_NAME`: The name of the nth authentication provider shown on the login screen.
1. `REACT_APP_OAUTH2_PROVIDERn_ENDPOINT`: The authentication endpoint of the nth authentication provider.

### Google API configuration

The following properties are used for the Playground Google Drive integration. You can leave them blank if you are not using or testing that feature locally.

1. `REACT_APP_GOOGLE_CLIENT_ID`: The OAuth2 client ID issued by Google.
1. `REACT_APP_GOOGLE_API_KEY`: The Picker API key issued by Google.
1. `REACT_APP_GOOGLE_APP_ID`: The project ID of the Google API project.

To obtain them, in a project of the [Google API Console](https://console.developers.google.com/):

1. The app ID is the project number, shown under IAM & Admin → Settings.
1. Under APIs & Services → Library, enable the Google Drive API and the Google Picker API.
1. Set up the OAuth consent screen, with the scope `https://www.googleapis.com/auth/drive.file`.
1. Under Credentials, create an OAuth client ID for a web application, with the origin of your deployment (its URL without the path) as an authorised JavaScript origin.
1. Create an API key, restricted to the HTTP referrer `<your deployment URL>/*`, and optionally to the Drive and Picker APIs.

### GitHub integration

1. `REACT_APP_GITHUB_CLIENT_ID`: The client ID of a GitHub OAuth app (under the organisation's or your own Developer Settings).
1. `REACT_APP_GITHUB_OAUTH_PROXY_URL`: The proxy that exchanges the code that GitHub sends back for a token.

### Other configuration

1. `REACT_APP_DEPLOYMENT_NAME`: The name of the Source Academy deployment. This will be shown in the `/welcome` route. Defaults to 'Source Academy'.
1. `REACT_APP_PLAYGROUND_ONLY`: Whether to build the "playground-only" version, which disables the Academy components, so only the Playground is available. This is what we deploy onto [GitHub Pages](https://source-academy.github.io).
1. `REACT_APP_SHOW_RESEARCH_PROMPT`: Whether to show the educational research consent prompt to users. This is mainly for instructors using their own deployment of Source Academy @ NUS to disable this prompt.

## Build and deployment

There are a few additional environment variables that are used when building and deploying for production.

1. `REACT_APP_VERSION`: A version string shown in the console on app launch.
1. `REACT_APP_ENVIRONMENT`: An environment string. Currently it is only used to differentiate different deploys in Sentry.
1. `REACT_APP_SENTRY_DSN`: The Sentry DSN for error monitoring.
1. `REACT_APP_SW_EXCLUDE_REGEXES`: A JSON array of regexes as strings. The service worker will ignore paths matching any of these regexes. This is used in our [GitHub Pages deploy](https://source-academy.github.io) so that it does not conflict with the subsites we host on GitHub Pages.
1. `REACT_APP_CADET_LOGGER`: Log server URL. To test with cadet-logger on localhost, set it to `http://localhost:8001/assessment-logger`.
1. `REACT_APP_CADET_LOGGER_INTERVAL`: The interval (in ms) that the frontend should upload logs.

## Source layout

Where code goes is in [Source layout](source-layout.md). Some folders of `src/commons/` need a word more:

- `src/commons/ui/`: reusable UI elements such as controls, forms, dialogs, sidebars, and notification badges, with their local hooks, styles, tests, and snapshots. Production modules here depend only on other UI modules and external libraries. Supply application data, labels, identifiers, renderers, and callbacks through props; keep Redux, routing policy, and domain types outside this folder.
- `src/commons/notifications/`: the session-connected notification badge adapter, notification types, and assessment/submission filters. It supplies messages and acknowledgement callbacks to the UI badge.
- `src/commons/navigation/`: router integrations, including the unsaved-changes navigation prompt, and `coursePaths.ts`, which builds the URLs of a course. The router takes its segments from there, so add a new course page to it first.
- `src/commons/permissions/`: what each role may do. See [Permissions](permissions.md).
- `src/commons/hooks/`: focused hook modules. Import hooks from their individual files so generic hooks stay separate from session, Redux, and viewport dependencies.
- `src/commons/workspace/`: the layout that the Playground and the assessment, grading and editing pages share, and the hooks that wire it up. See [Workspace pages](#workspace-pages).

## Workspace pages

A page with an editor draws a `Workspace` and gets what it has in common with the others from hooks, each given the workspace location where it needs one:

- `useEditorProps`: the editor's properties and handlers.
- `useReplProps` (in `features/execution/`, since it shows program output): those of the REPL, with its buttons.
- `useVersionHistory`: the History button and its panel.
- `useQuestionNavigation`: the previous, next and return buttons.

A page spreads or places what a hook returns and adds what is particular to it. When pages need to differ, do that in the page rather than with a flag in a hook.

The Playground is split in the same way. `PlaygroundCore` is the editor, the REPL and the running of programs. The `Playground` page adds sessions, devices, documentation and VS Code around it, and `SnippetPlayground` (in `features/sicp/`) is the editor of a textbook or chatbot snippet. What only one of the two needs goes in that one.

## Mobile layout

At a width of 768px or less (a constant in `src/commons/utils/Constants.ts`) the workspaces switch to the mobile layout in `src/commons/mobileWorkspace/`; search for `isMobileBreakpoint` for the other places that depend on it. The custom keyboard row types only into the editor that has focus.

In a large change to the UI, resize the browser across the breakpoint while different side content tabs are selected. To try your local server on a phone, connect both to the same network and open the "On your network" address that `yarn start` prints. Android's keyboard shrinks the viewport, which iOS's does not, so check both.

## Codebase maintenance

This project uses [Knip](https://knip.dev/) to detect dead code — unused files, unused exports, unused (dev)dependencies, and dependencies that are imported but not declared in `package.json` ("unlisted aka phantom dependencies"). Knip's configuration lives in `knip.json` at the repo root.

### What Knip catches here

- **Unused files** — source files with no importers anywhere in the project. Knip reports the file path; you can usually delete the file outright.
- **Unused exports** — functions, classes, and types exported but never imported. Knip reports the symbol and the source file:line where it's declared. The default is to remove the `export` keyword; only delete the declaration itself if you also remove the (now-private) call sites.
- **Unused (dev)dependencies** — entries in `dependencies` or `devDependencies` that no source file, build config, or test setup imports. Safe to delete.
- **Unlisted dependencies** — packages that source files import by name but that are not declared in `package.json` (they survive only as transitive deps). Knip calls these out so that we depend on what we directly use; relying on a transitive dep can break once the upstream changes its own dependency graph.

### When to run it

Run Knip as part of your normal workflow whenever you are about to remove a file, an export, or a dependency, or whenever you add a new one. It is also useful as a periodic check before opening a PR — leftover dead code accumulates quickly in a large codebase.

### Usage

All Knip commands are exposed as `yarn` scripts:

1. `yarn knip` — run the default reporter. Knip exits non-zero if it finds anything, so this is safe to wire into CI. The output is grouped under `Unused files`, `Unused exports`, `Unused exported types`, `Unused dependencies`, `Unused devDependencies`, `Unlisted dependencies`, and `Duplicate exports`.

1. `yarn knip:fix` — apply Knip's safe auto-fixes (for example, removing the `export` keyword from a now-unused export). This never deletes files or dependencies; review the diff afterwards. Strongly recommended to stash/commit your changes before running this, so you can easily revert if you disagree with the auto-fix.

### Triage flow

When Knip reports something:

1. **Read the source for the flagged symbol** to confirm Knip's static analysis is right. Knip cannot see dynamic imports, runtime reflection, side-effect-only feature flags, or entries in IDE-side indexers.
1. **Grep the symbol** across `src/`, `scripts/`, `public/`, the build configs (`rsbuild.config.ts`, `vitest.config.ts`, `eslint.config.js`), and `tsconfig.json` before treating a finding as a true positive.
1. **For `Unlisted dependencies`**: if the package is genuinely imported, add it to `package.json` (runtime imports go in `dependencies`; type-only imports in `devDependencies`) and re-run `yarn install`. If the import is no longer needed, remove the import line.
1. **For `Unused (dev)dependencies`**: remove the entry from `package.json` and re-run `yarn install`. Don't forget to grep first — some packages are referenced by name in build configs and never imported as ES modules.
1. **For `Unused files`**: delete the file. The commit message should call out the deletion explicitly so it is easy to revert.
1. **For `Unused exports`**: usually the source file is still in use; just delete the `export` keyword. Reserve whole-symbol deletions for clearly internal helpers.
1. **When Knip is wrong**: if a flagged symbol is genuinely used (for example, referenced by reflection, by a feature-flag name, or by an externally-loaded Conductor plugin), use `ignoreIssues` in knip.json or JSDoc tags (like @public). If a dependency is flagged as unused but is actually needed (for example, referenced by `/// <reference types="..." />` directives in saga files), add the package to `ignoreDependencies` in knip.json with a short comment explaining why. Keep these lists minimal — each entry is a promise that the next reader doesn't have to re-verify.

### Configuration

The repo's `knip.json` has three pieces:

- `entry` — the static entry points Knip starts analysis from. We list `src/index.tsx` (the React root), `src/service-worker.ts` (the PWA worker, referenced as `swSrc` in `rsbuild.config.ts`), and `src/sw/precache.ts` (imported by the service worker). Saga roots are reached transitively through `src/commons/application/store.ts`, which `index.tsx` imports.
- `ignore` — files that Knip should not try to analyse, e.g. test files, test mocks under `src/commons/mocks/`, etc.
- `ignoreDependencies` — packages that are reported by Knip as unused but that we have manually verified are genuinely used (transitive-only consumers, build-pipeline injections, CSS-only `@import` paths, alias references in `vitest.config.ts`, etc.). Add a new entry whenever Knip produces a false positive; remove an entry whenever the referenced package is finally deleted.

If you add a new entry point (e.g. a new top-level script or worker), update `entry`. If you add a new kind of ignored artefact, update `ignore`.

## Projects

- [Permissions](permissions.md)
- [The game engine](game-engine.md)
- [Achievements](achievements.md)
- [The file system](file-system.md)

# Source layout

Where code goes.

## Folders of `src/`

- `routes/`: what a URL shows. The router configuration, layouts and one module for each page, which puts features together. Name files after the URL, in kebab-case, with layout markers such as `_layout`. The router configuration maps each URL to its file, so look there to find one.
- `features/<name>/`: everything about one feature, such as `achievement` or `grading`.
- `commons/`: what knows no feature: the application store, reusable UI, hooks, navigation, permissions, the workspace and its parts.
- `bootstrap/`: what runs once at start-up.
- `assets/`: images and icons that the code imports.
- `queryKeys/`: the keys of the server queries, gathered into one store.
- `sw/`: what the service worker precaches.
- `styles/`: style sheets (see [CSS modules](css-modules.md)). They stay here when a feature moves. `commons/ui/` keeps its styles beside its components, and a style sheet that already sits beside a component moves with it.

## Inside a feature

One folder holds the feature's components, types, actions, reducer, saga, requests, queries and hooks. Keep it flat while it is small. When it grows, group by part of the feature (`achievement/dashboard/`, `achievement/control/`), not by kind of file. A test sits beside what it tests, and its fixtures in `__fixtures__/`.

## Who imports whom

`routes` → `features` → `commons`, never the other way.

- A type that `commons` needs stays in `commons`, even when one feature is its main user. `AssessmentTypes` is the large case.
- A feature may import from another feature.
- The store, the root reducer and the root saga gather the features, so they import from them. These are exceptions to the direction, not a pattern to copy.

`commons` still imports from features in places, such as the navigation bar. Those imports are removed one by one, and requests move out of `commons/sagas/RequestsSaga.ts` separately. Do not add new ones.

## Backend requests

A feature's requests go in its `api.ts` and use `apiClient` from `commons/api/`, which handles the tokens and rejects with typed errors. `.catch(showApiError)` tells the user about a failure.

## Moving code

Move in one pull request and change in another, so that a reviewer can see that a move is only a move. The tests of what moves should pass with nothing changed but import paths.

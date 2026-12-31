# Source layout

Where code goes. Parts of the tree do not follow this yet: [the table below](#what-moves) says where they go. Put new code where it belongs, not beside its old neighbours.

## Folders of `src/`

- `routes/`: what a URL shows. The router configuration, layouts and one module for each page, which puts features together. File names follow the URL, in kebab-case, with layout markers such as `_layout`.
- `features/<name>/`: everything about one feature, such as `achievement` or `grading`.
- `commons/`: what knows no feature: the application store, reusable UI, hooks, navigation, permissions, the workspace and its parts.
- `bootstrap/`: what runs once at start-up.
- `styles/`: style sheets (see [CSS modules](css-modules.md)). They stay here.

## Inside a feature

One folder holds the feature's components, types, actions, reducer, saga, requests, queries and hooks. Keep it flat while it is small. When it grows, group by part of the feature (`achievement/dashboard/`, `achievement/control/`), not by kind of file. A test sits beside what it tests, and its fixtures in `__fixtures__/`.

## Who imports whom

`routes` → `features` → `commons`, never the other way.

- A type that `commons` needs stays in `commons`, even when one feature is its main user. `AssessmentTypes` is the large case.
- A feature may import from another feature.
- The store, the root reducer and the root saga gather the features, so they import from them. These are exceptions to the direction, not a pattern to copy.

## What moves

| Today | Goes to |
|---|---|
| `commons/achievement/`, `pages/achievement/`, `commons/sagas/AchievementSaga.ts` | `features/achievement/` |
| `commons/assessment/` (except its types), `commons/assessmentWorkspace/`, `commons/mcqChooser/` | `features/assessments/` |
| `commons/editingWorkspace*/`, `commons/editingOverviewCard/`, `commons/missionCreator/`, `commons/XMLParser/` | `features/assessments/` |
| `pages/academy/grading/`, `commons/grading/` | `features/grading/` |
| `pages/academy/groundControl/`, `pages/academy/teamFormation/` | `features/groundControl/`, `features/teamFormation/` |
| `pages/academy/ragChatbot/` | `features/ragChat/` |
| `pages/academy/academyRoutes.ts` | `routes/` |
| The other folders of `pages/` | the feature of the same name |

Requests are still in `commons/sagas/RequestsSaga.ts`. They move to their features separately.

## Moving code

Move in one pull request and change in another, so that a reviewer can see that a move is only a move. The tests of what moves should pass with nothing changed but import paths.

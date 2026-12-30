# Achievements

The code is in `src/commons/achievement`, `src/features/achievement` and `src/pages/achievement`. There are two screens:

- the **dashboard** (`src/pages/achievement/subcomponents/AchievementDashboard.tsx`), where students see their XP and the achievements, and staff can change a student's progress;
- **achievement control** (`src/pages/achievement/control/AchievementControl.tsx`), where staff create, edit and remove achievements.

The data is stored by the [backend](https://github.com/source-academy/backend). Both screens use `AchievementInferencer` to derive what their components show from it.

## Achievements and goals

An achievement (`AchievementItem`) is what a student sees: a card with a title, XP, an ability, release and deadline dates, prerequisites and a list of goals. A goal (`AchievementGoal`) is what is measured, and several achievements can share one. Both types are in `src/features/achievement/AchievementTypes.ts`.

## Events

Some goals count events, such as running code, or a run that ends in an error. To add an event:

1. Add it to `EventType` in `src/features/achievement/AchievementTypes.ts`.
2. Dispatch `addEvent` with the events to record where they happen. The events about running code are dispatched in `src/commons/sagas/WorkspaceSaga/`.

## Assessment achievements

So that the dashboard shows all of a student's XP, achievements for assessments are generated on the fly by `src/commons/achievement/utils/InsertFakeAchievements.ts`. They are not stored, so a student's total XP is the sum of assessment XP and achievement XP.

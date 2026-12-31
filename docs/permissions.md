# Permissions

Code asks what a user may do, not which role they have. So a change to who may do what is made in one file, [`permissions.ts`](../src/commons/permissions/permissions.ts).

This decides only what the frontend offers. The backend enforces access, so a permission here never replaces a check there.

## The permissions

`permissionsFor(role)` returns one boolean for each thing a user may do in a course, such as `canGrade` or `canManageCourse`. The file says which roles have which. Without a role, nothing is allowed.

## Asking

In a component, for the current course:

```tsx
const { canGrade } = usePermissions();
```

Outside React, or for a role other than the current one:

```ts
permissionsFor(state.session.role).canGrade; // in a saga or a route guard
permissionsFor(course.role).canManageCourse; // another of the user's courses
```

A page that not everyone may open is guarded in the router, in `src/pages/academy/academyRoutes.ts`. Hiding its link is not enough, since its URL can be typed.

`canBeRemovedFromCourse(role)` is different: its role is that of the user being removed, not of the one removing them.

## Adding a permission

Name what is allowed (`canExportLeaderboard`), not who is allowed (`isStaff`). Add a new permission when none says what the code means, even if the same roles have another one: they may come to differ.

Add it to `permissionsFor` and to the expectations in `permissions.test.ts`.

## Tests

Test what a role can see or do by putting the role in the store, not by mocking `usePermissions`. Such a test still holds when the permissions change shape. A test whose code asks for a permission needs a role in its session.

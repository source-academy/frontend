import { configureStore } from '@reduxjs/toolkit';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { defaultSession, Role } from 'src/commons/application/ApplicationTypes';
import type { SessionState } from 'src/commons/application/types/SessionTypes';
import { expect, test } from 'vitest';

import { Component as IndexPage } from './_index';

function Location() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}

const renderAt = (session: Partial<SessionState>) => {
  const store = configureStore({
    reducer: { session: (state: SessionState = { ...defaultSession, ...session }) => state },
  });
  const view = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/courses/2']}>
        <Routes>
          <Route path="/courses/:courseId" element={<IndexPage />} />
          <Route path="*" element={<Location />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  return view.getByTestId('location').textContent;
};

test('redirects to the game when the course has it enabled', () => {
  expect(renderAt({ enableGame: true, role: Role.Student })).toBe('/courses/2/game');
});

test('redirects to the first assessment type when games are not enabled', () => {
  expect(
    renderAt({
      enableGame: false,
      role: Role.Student,
      assessmentConfigurations: [{ type: 'Missions' }] as SessionState['assessmentConfigurations'],
    }),
  ).toBe('/courses/2/missions');
});

test('redirects admins without assessments to the admin panel', () => {
  expect(renderAt({ enableGame: false, role: Role.Admin, assessmentConfigurations: [] })).toBe(
    '/courses/2/adminpanel',
  );
});

test('falls back to not-found when there is nowhere to land', () => {
  expect(renderAt({ enableGame: false, role: Role.Student, assessmentConfigurations: [] })).toBe(
    '/courses/2/not-found',
  );
});

import { createActions } from 'src/commons/redux/utils';
import type { SideContentLocation } from 'src/commons/sideContent/SideContentTypes';

import { EventType } from './AchievementTypes';

const AchievementActions = createActions('achievement', {
  addEvent: (eventNames: EventType[], workspaceLocation?: SideContentLocation) => ({
    workspaceLocation,
    eventNames,
  }),
  handleEvent: (loggedEvents: EventType[][]) => loggedEvents,
});

// For compatibility with existing code (actions helper)
export default AchievementActions;

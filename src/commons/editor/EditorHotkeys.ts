export const keyBindings = {
  evaluate: {
    win: 'Shift-Enter',
    mac: 'Shift-Enter',
  },
  navigate: {
    win: 'Ctrl-B',
    mac: 'Command-B',
  },
  refactor: {
    win: 'Ctrl-M',
    mac: 'Command-M',
  },
  share: {
    win: 'Ctrl-Shift-S',
    mac: 'Command-Shift-S',
  },
  highlightScope: {
    win: 'Ctrl-Shift-H',
    mac: 'Command-Shift-H',
  },
};

export type KeyFunction = keyof typeof keyBindings;

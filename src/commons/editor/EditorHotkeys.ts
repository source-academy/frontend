export const keyBindings = {
  evaluate: {
    win: 'Shift-Enter',
    mac: 'Shift-Enter',
  },
  share: {
    win: 'Ctrl-Shift-S',
    mac: 'Command-Shift-S',
  },
};

export type KeyFunction = keyof typeof keyBindings;

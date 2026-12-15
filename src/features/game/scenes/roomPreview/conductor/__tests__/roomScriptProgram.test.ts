import { languages } from '@sourceacademy/language-directory';
import { describe, expect, it } from 'vitest';

import { buildRoomScriptProgram } from '../roomScriptProgram';

const roomScriptOf = (languageId: string) => {
  const roomScript = languages.find(language => language.id === languageId)?.roomScript;
  if (roomScript === undefined) {
    throw new Error(`${languageId} has no roomScript`);
  }
  return roomScript;
};

const javascript = roomScriptOf('javascript4');
const python = roomScriptOf('python3');

const registeredBy = (code: string, roomScript = javascript) =>
  buildRoomScriptProgram(code, roomScript).registered;

describe('buildRoomScriptProgram', () => {
  it('puts the prologue in front of the program and the registrations after it', () => {
    const source = 'function preload() {}\nfunction create() {}\n';
    const { code, registered, prologueLines } = buildRoomScriptProgram(source, javascript);

    expect(code).toBe(
      [
        "import { register_room_script as __register_room_script__ } from 'game';",
        source,
        "__register_room_script__('preload', preload);",
        "__register_room_script__('create', create);",
      ].join('\n'),
    );
    expect(registered).toEqual(['preload', 'create']);
    expect(prologueLines).toBe(1);
  });

  it('does the same for Python', () => {
    const { code } = buildRoomScriptProgram('def update():\n    pass\n', python);

    expect(code).toBe(
      [
        'from game import register_room_script as __register_room_script__',
        'def update():\n    pass\n',
        "__register_room_script__('update', update)",
      ].join('\n'),
    );
  });

  it('registers functions that are declared as constants', () => {
    expect(registeredBy('const update = () => 1;\nlet create = x => x;')).toEqual([
      'create',
      'update',
    ]);
  });

  it('does not register a function that is only in a comment, in a string or nested', () => {
    const code = [
      '// function preload() {}',
      '/*',
      'function create() {}',
      '*/',
      'const text = "function update() {}";',
      'function other() { function update() {} }',
    ].join('\n');

    expect(registeredBy(code)).toEqual([]);
  });

  it('finds a function that follows a comment on its line, or is indented', () => {
    expect(registeredBy('/* the room */ function create() {}')).toEqual(['create']);
    expect(registeredBy('  function update() {}')).toEqual(['update']);
  });

  it('finds the functions after a string that contains a comment mark', () => {
    expect(registeredBy('const open = "/*";\nfunction create() {}\nconst close = "*/";')).toEqual([
      'create',
    ]);
  });

  it('finds a Python function in the first column only, and not one in a docstring', () => {
    const code = [
      '"""',
      'def update():',
      '    pass',
      '"""',
      'def create():',
      '    def preload():',
    ].join('\n');

    expect(registeredBy(code, python)).toEqual(['create']);
  });

  it('finds declarations that share a line with other statements or declarations', () => {
    expect(registeredBy('function other() {\n} function create() {}')).toEqual(['create']);
    expect(registeredBy('function preload() {} function create() { /* draw */ }')).toEqual([
      'preload',
      'create',
    ]);
    expect(registeredBy('const x = 1; function create() {}')).toEqual(['create']);
    expect(registeredBy('const a = () => { const update = 1; }; const create = 2;')).toEqual([
      'create',
    ]);
    expect(registeredBy('x = 1; create = 2', python)).toEqual(['create']);
  });

  it('registers nothing for a program that declares none of the functions', () => {
    expect(registeredBy('const x = 1;')).toEqual([]);
  });
});

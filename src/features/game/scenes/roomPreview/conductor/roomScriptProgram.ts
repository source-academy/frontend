import type { IRoomScriptDefinition } from '@sourceacademy/language-directory/dist/types';

import type { RoomScriptName } from './protocol';

const ROOM_SCRIPT_NAMES: RoomScriptName[] = ['preload', 'create', 'update'];

/**
 * What is at the top level of the program, one statement or declaration to a segment. With
 * `braces`, what is inside braces is dropped and a closing brace ends the segment, so that
 * `function a() {} function create() {}` has two segments; with `indentation`, only a line that
 * starts in the first column is kept. A semicolon or a line break ends a segment either way.
 */
function topLevelSegments(code: string, nesting: IRoomScriptDefinition['nesting']): string[] {
  if (nesting === 'indentation') {
    return code
      .split('\n')
      .flatMap(line =>
        /^\s/.test(line)
          ? []
          : line.split(';').map((part, i) => (i === 0 ? part : part.trimStart())),
      );
  }
  let depth = 0;
  let top = '';
  for (const char of code) {
    if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        top += ';';
      }
    } else if (depth === 0) {
      top += char;
    }
  }
  return top.split(/[;\n]/);
}

/**
 * The names that the program declares at its top level, as the language's `roomScript` says they
 * are found: what is not code (comments, strings) is blanked, keeping the line breaks, and the
 * patterns are matched against each top-level segment.
 */
function declaredNames(code: string, roomScript: IRoomScriptDefinition): Set<string> {
  const nonCode = new RegExp(roomScript.nonCode.join('|'), 'g');
  const blanked = code.replace(nonCode, match => match.replace(/[^\n]/g, ' '));
  const patterns = roomScript.declarations.map(pattern => new RegExp(pattern));
  const names = new Set<string>();
  for (const segment of topLevelSegments(blanked, roomScript.nesting)) {
    for (const pattern of patterns) {
      const name = segment.match(pattern)?.[1];
      if (name !== undefined) {
        names.add(name);
      }
    }
  }
  return names;
}

export type RoomScriptProgram = {
  /** What the evaluator runs: the prologue, the student's program, and the registrations. */
  code: string;
  /** The room script functions that the program declares, and that the code registers. */
  registered: RoomScriptName[];
  /**
   * How many lines the code has in front of the student's program, which the positions of the
   * evaluator's errors count.
   */
  prologueLines: number;
};

/**
 * A program with imports runs in a scope of its own, so the `game` module cannot find its functions
 * by name. The program therefore registers the ones it declares with the module, which calls them
 * when the host asks; the language's `roomScript` has the code for it.
 */
export function buildRoomScriptProgram(
  studentCode: string,
  roomScript: IRoomScriptDefinition,
): RoomScriptProgram {
  const declared = declaredNames(studentCode, roomScript);
  const registered = ROOM_SCRIPT_NAMES.filter(name => declared.has(name));
  const registrations = registered.map(name => roomScript.registration.replaceAll('{name}', name));
  return {
    code: [roomScript.prologue, studentCode, ...registrations].join('\n'),
    registered,
    prologueLines: roomScript.prologue.split('\n').length,
  };
}

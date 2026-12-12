import type { IRoomScriptDefinition } from '@sourceacademy/language-directory/dist/types';

import type { RoomScriptName } from './protocol';

const ROOM_SCRIPT_NAMES: RoomScriptName[] = ['preload', 'create', 'update'];

/**
 * The names that the program declares at its top level, as the language's `roomScript` says they
 * are found: what is not code (comments, strings) is blanked, keeping the line breaks, and the
 * patterns are matched against the lines that are top-level (no brace is open, or the first column).
 */
function declaredNames(code: string, roomScript: IRoomScriptDefinition): Set<string> {
  const nonCode = new RegExp(roomScript.nonCode.join('|'), 'g');
  const blanked = code.replace(nonCode, match => match.replace(/[^\n]/g, ' '));
  const patterns = roomScript.declarations.map(pattern => new RegExp(pattern));
  const names = new Set<string>();
  let depth = 0;
  for (const line of blanked.split('\n')) {
    if (roomScript.nesting === 'indentation' || depth === 0) {
      for (const pattern of patterns) {
        const name = line.match(pattern)?.[1];
        if (name !== undefined) {
          names.add(name);
        }
      }
    }
    depth += (line.match(/{/g)?.length ?? 0) - (line.match(/}/g)?.length ?? 0);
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

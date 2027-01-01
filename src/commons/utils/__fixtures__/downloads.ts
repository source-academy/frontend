import { vi } from 'vitest';

/** Keeps the files that the code under test hands to the browser to save. */
export function captureDownloads() {
  const blobs: Blob[] = [];
  const names: string[] = [];
  URL.createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return '#download';
  });
  URL.revokeObjectURL = vi.fn();
  // jsdom refuses the `view` that downloaders give their click, as its window is not Vitest's
  vi.stubGlobal(
    'MouseEvent',
    class extends MouseEvent {
      constructor(type: string, { view: _, ...init }: MouseEventInit = {}) {
        super(type, init);
      }
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  const read = (blob: Blob) =>
    new Promise<string>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(blob);
    });
  return { names, contents: () => Promise.all(blobs.map(read)) };
}

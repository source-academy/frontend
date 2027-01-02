import { EditableText } from '@blueprintjs/core';
import { useState } from 'react';

type Props = {
  className?: string;
  name: string | undefined;
  /** What an unnamed version is called */
  fallback: string;
  onRename: (name: string) => void;
};

/** The name of a version, which can be edited in place. Outside of that, it is the name that is kept. */
function VersionName({ className, name, fallback, onRename }: Props) {
  const [draft, setDraft] = useState<string>();
  return (
    <EditableText
      className={className}
      value={draft ?? (name || fallback)}
      placeholder={fallback}
      onChange={setDraft}
      onCancel={() => setDraft(undefined)}
      onConfirm={value => {
        setDraft(undefined);
        onRename(value);
      }}
      selectAllOnFocus
    />
  );
}

export default VersionName;

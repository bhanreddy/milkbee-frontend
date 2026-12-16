import { useState } from 'react';

export function useProfileField(profile, field, fallback) {
  const owner = profile?.id;
  const [edit, setEdit] = useState(null);
  return [
    edit && edit.owner === owner ? edit.value : profile?.[field] ?? fallback,
    value => setEdit({ owner, value })
  ];
}

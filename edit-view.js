// Song bearbeiten. Die Umsetzung liegt in src/features/songbook (über bundle/core.js).
import { createEditView } from './bundle/core.js?v=110';
import { persist, uid } from './store.js?v=110';
import { getSong, saveSong } from './library.js?v=110';

export const viewEdit = createEditView({ uid, persist, getSong, saveSong });

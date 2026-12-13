// Song bearbeiten. Die Umsetzung liegt in src/features/songbook (über bundle/core.js).
import { createEditView } from './bundle/core.js';
import { persist, uid } from './store.js';
import { getSong, saveSong } from './library.js';

export const viewEdit = createEditView({ uid, persist, getSong, saveSong });

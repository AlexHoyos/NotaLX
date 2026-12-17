const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('notasAPI', {
  // Theme
  getTheme: () => ipcRenderer.invoke('theme:get'),
  saveTheme: (theme) => ipcRenderer.invoke('theme:save', theme),
  resetTheme: () => ipcRenderer.invoke('theme:reset'),

  // Folders
  listFolders: () => ipcRenderer.invoke('folders:list'),
  createFolder: (name, parentId) => ipcRenderer.invoke('folders:create', { name, parentId }),
  renameFolder: (id, name) => ipcRenderer.invoke('folders:rename', { id, name }),
  deleteFolder: (id) => ipcRenderer.invoke('folders:delete', id),

  // Notes
  listNotes: (filters) => ipcRenderer.invoke('notes:list', filters),
  getNote: (id) => ipcRenderer.invoke('notes:get', id),
  createNote: (payload) => ipcRenderer.invoke('notes:create', payload),
  updateNote: (id, patch) => ipcRenderer.invoke('notes:update', { id, patch }),
  deleteNote: (id) => ipcRenderer.invoke('notes:delete', id),
  findNoteByTitle: (title) => ipcRenderer.invoke('notes:findByTitle', title),

  // Tags
  listTags: () => ipcRenderer.invoke('tags:list'),
  addTagToNote: (noteId, name, color) => ipcRenderer.invoke('tags:addToNote', { noteId, name, color }),
  removeTagFromNote: (noteId, tagId) => ipcRenderer.invoke('tags:removeFromNote', { noteId, tagId }),
  updateTagColor: (tagId, color) => ipcRenderer.invoke('tags:updateColor', { tagId, color }),
  deleteTag: (tagId) => ipcRenderer.invoke('tags:delete', tagId),

  // Search
  searchNotes: (params) => ipcRenderer.invoke('search:query', params),

  // Todos
  listTodos: (filters) => ipcRenderer.invoke('todos:list', filters),
  createTodo: (payload) => ipcRenderer.invoke('todos:create', payload),
  updateTodo: (id, patch) => ipcRenderer.invoke('todos:update', { id, patch }),
  deleteTodo: (id) => ipcRenderer.invoke('todos:delete', id),

  // Reminders
  listReminders: (filters) => ipcRenderer.invoke('reminders:list', filters),
  createReminder: (payload) => ipcRenderer.invoke('reminders:create', payload),
  updateReminder: (id, patch) => ipcRenderer.invoke('reminders:update', { id, patch }),
  deleteReminder: (id) => ipcRenderer.invoke('reminders:delete', id),

  // Indicadores
  listIndicatorDefs: () => ipcRenderer.invoke('indicators:listDefs'),
  createIndicatorDef: (payload) => ipcRenderer.invoke('indicators:createDef', payload),
  updateIndicatorDef: (id, patch) => ipcRenderer.invoke('indicators:updateDef', { id, patch }),
  deleteIndicatorDef: (id) => ipcRenderer.invoke('indicators:deleteDef', id),
  createIndicatorEntry: (payload) => ipcRenderer.invoke('indicators:createEntry', payload),
  updateIndicatorEntry: (id, values) => ipcRenderer.invoke('indicators:updateEntry', { id, values }),
  deleteIndicatorEntry: (id) => ipcRenderer.invoke('indicators:deleteEntry', id),
  queryIndicator: (params) => ipcRenderer.invoke('indicators:query', params),

  // Graph
  getGraphData: (options) => ipcRenderer.invoke('graph:data', options),

  // Attachments
  saveImageDataUrl: (noteId, dataUrl, mimeType) =>
    ipcRenderer.invoke('attachments:saveDataUrl', { noteId, dataUrl, mimeType }),
  pickImage: (noteId) => ipcRenderer.invoke('attachments:pickImage', noteId),
  resolveAttachmentUrl: (fileName) => ipcRenderer.invoke('attachments:resolveUrl', fileName),

  // Shell, Export & Backup
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  exportMarkdown: (title, markdown) => ipcRenderer.invoke('export:markdown', { title, markdown }),
  exportPdf: (title, html) => ipcRenderer.invoke('export:pdf', { title, html }),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  getMermaidPath: () => ipcRenderer.invoke('app:getMermaidPath'),

  // Main -> Renderer events
  onOpenNoteFromNotification: (cb) =>
    ipcRenderer.on('open-note-from-notification', (_e, noteId) => cb(noteId)),
  onRemindersUpdated: (cb) => ipcRenderer.on('reminders-updated', () => cb())
});

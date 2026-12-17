const { app, BrowserWindow, ipcMain, Notification, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { NotasDatabase } = require('./database');

let mainWindow = null;
let db = null;
let reminderTimer = null;

function createWindow() {
  const iconPath = path.join(__dirname, '../../assets/icon.png');
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: 'NotasALX',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
}

function startReminderScheduler() {
  if (reminderTimer) clearInterval(reminderTimer);
  const iconPath = path.join(__dirname, '../../assets/icon.png');

  reminderTimer = setInterval(() => {
    if (!db) return;
    try {
      const due = db.getDueReminders();
      for (const rem of due) {
        if (Notification.isSupported()) {
          const notif = new Notification({
            title: `NotasALX — Recordatorio`,
            body: `${rem.title}\nNota: ${rem.note_title}`,
            icon: iconPath
          });
          notif.on('click', () => {
            if (mainWindow) {
              if (mainWindow.isMinimized()) mainWindow.restore();
              mainWindow.focus();
              mainWindow.webContents.send('open-note-from-notification', rem.note_id);
            }
          });
          notif.show();
        }
        db.markReminderTriggered(rem);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('reminders-updated');
        }
      }
    } catch (err) {
      console.error('Error checking reminders:', err);
    }
  }, 15000);
}

function registerIpcHandlers() {
  // Theme & Settings
  ipcMain.handle('theme:get', () => db.getTheme());
  ipcMain.handle('theme:save', (_e, theme) => db.saveTheme(theme));
  ipcMain.handle('theme:reset', () => db.resetTheme());

  // Folders
  ipcMain.handle('folders:list', () => db.listFolders());
  ipcMain.handle('folders:create', (_e, { name, parentId }) => db.createFolder(name, parentId));
  ipcMain.handle('folders:rename', (_e, { id, name }) => db.renameFolder(id, name));
  ipcMain.handle('folders:delete', (_e, id) => db.deleteFolder(id));

  // Notes
  ipcMain.handle('notes:list', (_e, filters) => db.listNotes(filters));
  ipcMain.handle('notes:get', (_e, id) => db.getNote(id));
  ipcMain.handle('notes:create', (_e, payload) => db.createNote(payload));
  ipcMain.handle('notes:update', (_e, { id, patch }) => db.updateNote(id, patch));
  ipcMain.handle('notes:delete', (_e, id) => db.deleteNotePermanently(id));
  ipcMain.handle('notes:findByTitle', (_e, title) => db.findNoteByTitle(title));

  // Tags
  ipcMain.handle('tags:list', () => db.listTags());
  ipcMain.handle('tags:addToNote', (_e, { noteId, name, color }) => db.addTagToNote(noteId, name, color));
  ipcMain.handle('tags:removeFromNote', (_e, { noteId, tagId }) => db.removeTagFromNote(noteId, tagId));
  ipcMain.handle('tags:updateColor', (_e, { tagId, color }) => db.updateTagColor(tagId, color));
  ipcMain.handle('tags:delete', (_e, tagId) => db.deleteTag(tagId));

  // Search
  ipcMain.handle('search:query', (_e, params) => db.searchNotes(params));

  // Todos
  ipcMain.handle('todos:list', (_e, filters) => db.listTodos(filters));
  ipcMain.handle('todos:create', (_e, payload) => db.createTodo(payload));
  ipcMain.handle('todos:update', (_e, { id, patch }) => db.updateTodo(id, patch));
  ipcMain.handle('todos:delete', (_e, id) => db.deleteTodo(id));

  // Reminders
  ipcMain.handle('reminders:list', (_e, filters) => db.listReminders(filters));
  ipcMain.handle('reminders:create', (_e, payload) => db.createReminder(payload));
  ipcMain.handle('reminders:update', (_e, { id, patch }) => db.updateReminder(id, patch));
  ipcMain.handle('reminders:delete', (_e, id) => db.deleteReminder(id));

  // Indicadores
  ipcMain.handle('indicators:listDefs', () => db.listIndicatorDefs());
  ipcMain.handle('indicators:createDef', (_e, payload) => db.createIndicatorDef(payload));
  ipcMain.handle('indicators:updateDef', (_e, { id, patch }) => db.updateIndicatorDef(id, patch));
  ipcMain.handle('indicators:deleteDef', (_e, id) => db.deleteIndicatorDef(id));
  ipcMain.handle('indicators:createEntry', (_e, payload) => db.createIndicatorEntry(payload));
  ipcMain.handle('indicators:updateEntry', (_e, { id, values }) => db.updateIndicatorEntry(id, values));
  ipcMain.handle('indicators:deleteEntry', (_e, id) => db.deleteIndicatorEntry(id));
  ipcMain.handle('indicators:query', (_e, params) => db.queryIndicator(params));

  // Graph
  ipcMain.handle('graph:data', (_e, options) => db.getGraphData(options));

  // Attachments (Images)
  ipcMain.handle('attachments:saveDataUrl', (_e, { noteId, dataUrl, mimeType }) => {
    const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '');
    if (!match) throw new Error('Formato de imagen inválido');
    const mime = mimeType || match[1];
    const ext = (mime.split('/')[1] || 'png').replace('jpeg', 'jpg');
    const buffer = Buffer.from(match[2], 'base64');
    const saved = db.saveAttachment(noteId, buffer, mime, ext);
    return { ...saved, fileUrl: `file://${saved.full_path.replace(/\\/g, '/')}` };
  });

  ipcMain.handle('attachments:pickImage', async (_e, noteId) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Seleccionar imagen',
      filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }],
      properties: ['openFile']
    });
    if (result.canceled || !result.filePaths.length) return null;
    const srcPath = result.filePaths[0];
    const ext = path.extname(srcPath).replace('.', '') || 'png';
    const mime = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
    const buffer = fs.readFileSync(srcPath);
    const saved = db.saveAttachment(noteId, buffer, mime, ext);
    return { ...saved, fileUrl: `file://${saved.full_path.replace(/\\/g, '/')}` };
  });

  ipcMain.handle('attachments:resolveUrl', (_e, fileName) => {
    const full = db.getAttachmentFullPath(fileName);
    return `file://${full.replace(/\\/g, '/')}`;
  });

  // External Links
  ipcMain.handle('shell:openExternal', (_e, url) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
  });

  // Export Note to Markdown
  ipcMain.handle('export:markdown', async (_e, { title, markdown }) => {
    const safeName = (title || 'nota').replace(/[<>:"/\\|?*]/g, '_');
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar nota como Markdown',
      defaultPath: `${safeName}.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    fs.writeFileSync(res.filePath, markdown, 'utf-8');
    return { canceled: false, filePath: res.filePath };
  });

  // Export Note to PDF
  ipcMain.handle('export:pdf', async (_e, { title, html }) => {
    const safeName = (title || 'nota').replace(/[<>:"/\\|?*]/g, '_');
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar nota como PDF',
      defaultPath: `${safeName}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    });
    if (res.canceled || !res.filePath) return { canceled: true };

    const printWin = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
    await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdfBuffer = await printWin.webContents.printToPDF({
      printBackground: true,
      pageSize: 'Letter',
      margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 }
    });
    fs.writeFileSync(res.filePath, pdfBuffer);
    printWin.close();
    return { canceled: false, filePath: res.filePath };
  });

  // Full Backup to Folder (DB + Attachments)
  ipcMain.handle('backup:export', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecciona la carpeta destino para el respaldo de NotasALX',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const destDir = path.join(res.filePaths[0], `NotasALX_Backup_${stamp}`);
    fs.mkdirSync(destDir, { recursive: true });

    await db.db.backup(path.join(destDir, 'notasalx.db'));
    const destAttach = path.join(destDir, 'attachments');
    fs.mkdirSync(destAttach, { recursive: true });
    if (fs.existsSync(db.attachmentsDir)) {
      for (const file of fs.readdirSync(db.attachmentsDir)) {
        fs.copyFileSync(path.join(db.attachmentsDir, file), path.join(destAttach, file));
      }
    }
    return { canceled: false, destDir };
  });

  // Local Mermaid bundle path for 100% offline rendering
  ipcMain.handle('app:getMermaidPath', () => {
    const mermaidFile = require.resolve('mermaid/dist/mermaid.min.js');
    return `file://${mermaidFile.replace(/\\/g, '/')}`;
  });
}

app.setAppUserModelId('com.notasalx.app');

app.whenReady().then(() => {
  db = new NotasDatabase(app.getPath('userData'));
  registerIpcHandlers();
  createWindow();
  startReminderScheduler();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (reminderTimer) clearInterval(reminderTimer);
  if (db) db.close();
  if (process.platform !== 'darwin') app.quit();
});

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const DEFAULT_THEME = {
  bgMain: '#f8fafc',
  bgMenu: '#1e293b',
  textMenu: '#f1f5f9',
  bgSurface: '#ffffff',
  textPrimary: '#0f172a',
  textSecondary: '#475569',
  accentColor: '#2563eb',
  borderColor: '#e2e8f0',
  tagBg: '#dbeafe',
  tagText: '#1d4ed8',
  graphNode: '#2563eb',
  graphEdge: '#94a3b8'
};

class NotasDatabase {
  constructor(userDataPath) {
    this.dataDir = path.join(userDataPath, 'NotasALX_Data');
    this.attachmentsDir = path.join(this.dataDir, 'attachments');
    fs.mkdirSync(this.attachmentsDir, { recursive: true });

    this.dbPath = path.join(this.dataDir, 'notasalx.db');
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');

    this._initSchema();
    this._seedInitialData();
  }

  _initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS folders (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        parent_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (parent_id) REFERENCES folders(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        folder_id TEXT,
        title TEXT NOT NULL DEFAULT 'Sin título',
        content_json TEXT NOT NULL DEFAULT '[]',
        plain_text TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'activa' CHECK(status IN ('activa', 'fijada', 'archivada', 'papelera')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        color TEXT NOT NULL DEFAULT '#2563eb'
      );

      CREATE TABLE IF NOT EXISTS note_tags (
        note_id TEXT NOT NULL,
        tag_id TEXT NOT NULL,
        PRIMARY KEY (note_id, tag_id),
        FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS note_links (
        source_note_id TEXT NOT NULL,
        target_note_id TEXT NOT NULL,
        PRIMARY KEY (source_note_id, target_note_id),
        FOREIGN KEY (source_note_id) REFERENCES notes(id) ON DELETE CASCADE,
        FOREIGN KEY (target_note_id) REFERENCES notes(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS todos (
        id TEXT PRIMARY KEY,
        note_id TEXT NOT NULL,
        text TEXT NOT NULL,
        is_completed INTEGER NOT NULL DEFAULT 0,
        due_date TEXT,
        priority TEXT NOT NULL DEFAULT 'media' CHECK(priority IN ('alta', 'media', 'baja')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        note_id TEXT NOT NULL,
        title TEXT NOT NULL,
        remind_at TEXT NOT NULL,
        is_triggered INTEGER NOT NULL DEFAULT 0,
        recurrence TEXT NOT NULL DEFAULT 'ninguna' CHECK(recurrence IN ('ninguna', 'diaria', 'semanal', 'mensual')),
        updated_at TEXT NOT NULL,
        FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS attachments (
        id TEXT PRIMARY KEY,
        note_id TEXT NOT NULL,
        file_path TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS indicator_defs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        fields_json TEXT NOT NULL,
        delimiter_key TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS indicator_entries (
        id TEXT PRIMARY KEY,
        indicator_id TEXT NOT NULL,
        note_id TEXT NOT NULL,
        values_json TEXT NOT NULL DEFAULT '{}',
        delimiter_value TEXT,
        delimiter_num REAL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (indicator_id) REFERENCES indicator_defs(id) ON DELETE CASCADE,
        FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_ind_entries_ind ON indicator_entries(indicator_id, delimiter_num);
      CREATE INDEX IF NOT EXISTS idx_ind_entries_note ON indicator_entries(note_id);

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
        note_id UNINDEXED,
        title,
        plain_text,
        tokenize = 'unicode61 remove_diacritics 2'
      );
    `);
  }

  _seedInitialData() {
    const themeRow = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get('theme');
    if (!themeRow) {
      this.db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?)').run(
        'theme',
        JSON.stringify(DEFAULT_THEME)
      );
    }

    const noteCount = this.db.prepare('SELECT COUNT(*) as c FROM notes').get().c;
    if (noteCount === 0) {
      const now = new Date().toISOString();
      const folderId = uuidv4();
      this.db.prepare(
        'INSERT INTO folders (id, name, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
      ).run(folderId, 'Primeros Pasos', null, now, now);

      const welcomeId = uuidv4();
      const sampleBlocks = [
        {
          id: uuidv4(),
          type: 'text',
          content:
            '¡Bienvenido a NotasALX! Esta es tu aplicación de notas offline para Windows.\n\n' +
            'Puedes escribir enlaces internos con [[Guía de Atajos]] o enlaces externos como https://mermaid.js.org\n' +
            'También puedes agregar #tags, crear TODOs, configurar recordatorios nativos de Windows y personalizar todos los colores desde el menú de Configuración.'
        },
        {
          id: uuidv4(),
          type: 'mermaid',
          code: 'flowchart LR\n  A[Idea Rápida] --> B[Nota en NotasALX]\n  B --> C{Organizar}\n  C -->|Carpetas| D[Jerarquía]\n  C -->|Tags & Enlaces| E[Grafo de Relaciones]',
          viewMode: 'both'
        }
      ];

      this.createNote({
        id: welcomeId,
        folder_id: folderId,
        title: 'Bienvenida a NotasALX',
        content_json: JSON.stringify(sampleBlocks),
        status: 'fijada'
      });

      const guideId = uuidv4();
      const guideBlocks = [
        {
          id: uuidv4(),
          type: 'text',
          content:
            'Atajos útiles:\n- Ctrl + N: Crear nota nueva al instante\n- Ctrl + K: Abrir el buscador universal (modos AND / OR)\n- Escribe [[ en cualquier bloque de texto para enlazar otra nota como [[Bienvenida a NotasALX]]'
        }
      ];
      this.createNote({
        id: guideId,
        folder_id: folderId,
        title: 'Guía de Atajos',
        content_json: JSON.stringify(guideBlocks),
        status: 'activa'
      });

      const tagBienvenida = this.ensureTag('bienvenida', '#2563eb');
      const tagGuia = this.ensureTag('guia', '#059669');
      this.setNoteTags(welcomeId, [tagBienvenida.id, tagGuia.id]);
      this.setNoteTags(guideId, [tagGuia.id]);
      this.syncNoteLinks(welcomeId);
      this.syncNoteLinks(guideId);

      this.createTodo({
        note_id: welcomeId,
        text: 'Personalizar los colores de NotasALX en Configuración',
        priority: 'media',
        due_date: null
      });
    }
  }

  // ==================== SETTINGS / THEME ====================
  getTheme() {
    const row = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get('theme');
    if (!row) return { ...DEFAULT_THEME };
    try {
      return { ...DEFAULT_THEME, ...JSON.parse(row.value) };
    } catch {
      return { ...DEFAULT_THEME };
    }
  }

  saveTheme(themeObj) {
    const merged = { ...DEFAULT_THEME, ...themeObj };
    this.db.prepare(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    ).run('theme', JSON.stringify(merged));
    return merged;
  }

  resetTheme() {
    return this.saveTheme(DEFAULT_THEME);
  }

  // ==================== FOLDERS ====================
  listFolders() {
    return this.db.prepare('SELECT * FROM folders ORDER BY name COLLATE NOCASE ASC').all();
  }

  createFolder(name, parentId = null) {
    const id = uuidv4();
    const now = new Date().toISOString();
    this.db.prepare(
      'INSERT INTO folders (id, name, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, name.trim() || 'Nueva carpeta', parentId || null, now, now);
    return this.db.prepare('SELECT * FROM folders WHERE id = ?').get(id);
  }

  renameFolder(id, name) {
    const now = new Date().toISOString();
    this.db.prepare('UPDATE folders SET name = ?, updated_at = ? WHERE id = ?').run(
      name.trim() || 'Carpeta',
      now,
      id
    );
    return this.db.prepare('SELECT * FROM folders WHERE id = ?').get(id);
  }

  deleteFolder(id) {
    // Move child folders and notes to root before deleting
    this.db.prepare('UPDATE folders SET parent_id = NULL WHERE parent_id = ?').run(id);
    this.db.prepare('UPDATE notes SET folder_id = NULL WHERE folder_id = ?').run(id);
    this.db.prepare('DELETE FROM folders WHERE id = ?').run(id);
    return { ok: true };
  }

  // ==================== NOTES & FTS5 ====================
  _extractPlainText(contentJson) {
    let blocks = [];
    try {
      blocks = typeof contentJson === 'string' ? JSON.parse(contentJson) : contentJson;
    } catch {
      return String(contentJson || '');
    }
    if (!Array.isArray(blocks)) return '';
    const parts = [];
    for (const b of blocks) {
      if (b.type === 'text' && b.content) {
        parts.push(b.content);
      } else if (b.type === 'mermaid' && b.code) {
        parts.push(b.code);
      } else if (b.type === 'canvas' && Array.isArray(b.elements)) {
        for (const el of b.elements) {
          if (el.type === 'text' && el.text) parts.push(el.text);
        }
      } else if (b.type === 'image' && b.caption) {
        parts.push(b.caption);
      } else if (b.type === 'indicator' && b.summary) {
        parts.push(b.summary);
      } else if (b.type === 'table' && Array.isArray(b.rows)) {
        for (const row of b.rows) parts.push(row.filter(Boolean).join(' '));
      } else if (b.type === 'todo' && b.text) {
        parts.push(b.text);
      } else if (b.type === 'reminder' && b.label) {
        parts.push(b.label);
      } else if (b.type === 'link') {
        if (b.title) parts.push(b.title);
        const tg = (b.target || '').trim();
        if (tg) parts.push(/^https?:\/\//i.test(tg) ? tg : `[[${tg}]]`);
      }
    }
    return parts.join('\n').trim();
  }

  _syncFts(noteId, title, plainText) {
    this.db.prepare('DELETE FROM notes_fts WHERE note_id = ?').run(noteId);
    this.db.prepare('INSERT INTO notes_fts (note_id, title, plain_text) VALUES (?, ?, ?)').run(
      noteId,
      title || '',
      plainText || ''
    );
  }

  createNote({ id, folder_id = null, title = '', content_json = null, status = 'activa' } = {}) {
    const noteId = id || uuidv4();
    const now = new Date().toISOString();
    const finalTitle = title.trim() || 'Sin título';
    const initialBlocks = content_json || '[]';
    const plainText = this._extractPlainText(initialBlocks);

    this.db.prepare(`
      INSERT INTO notes (id, folder_id, title, content_json, plain_text, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(noteId, folder_id || null, finalTitle, initialBlocks, plainText, status, now, now);

    this._syncFts(noteId, finalTitle, plainText);
    return this.getNote(noteId);
  }

  getNote(id) {
    const note = this.db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
    if (!note) return null;
    note.tags = this.getNoteTags(id);
    note.todos = this.listTodos({ noteId: id });
    note.reminders = this.listReminders({ noteId: id });
    note.indicators = this.listIndicatorEntries({ noteId: id });
    note.backlinks = this.getBacklinks(id);
    return note;
  }

  listNotes({ folderId = undefined, status = undefined, tagId = undefined } = {}) {
    let sql = `
      SELECT n.id, n.folder_id, n.title, n.plain_text, n.status, n.created_at, n.updated_at,
             f.name as folder_name
      FROM notes n
      LEFT JOIN folders f ON n.folder_id = f.id
    `;
    const params = [];
    const where = [];

    if (tagId) {
      sql += ' INNER JOIN note_tags nt ON n.id = nt.note_id';
      where.push('nt.tag_id = ?');
      params.push(tagId);
    }

    if (status === 'all_active') {
      where.push("n.status IN ('activa', 'fijada')");
    } else if (status) {
      where.push('n.status = ?');
      params.push(status);
    }

    if (folderId === 'root') {
      where.push('n.folder_id IS NULL');
    } else if (folderId) {
      where.push('n.folder_id = ?');
      params.push(folderId);
    }

    if (where.length) {
      sql += ' WHERE ' + where.join(' AND ');
    }

    sql += " ORDER BY CASE WHEN n.status = 'fijada' THEN 0 ELSE 1 END, n.updated_at DESC";
    const rows = this.db.prepare(sql).all(...params);
    for (const r of rows) {
      r.tags = this.getNoteTags(r.id);
    }
    return rows;
  }

  updateNote(id, patch) {
    const existing = this.db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const title = patch.title !== undefined ? (patch.title.trim() || 'Sin título') : existing.title;
    const folder_id = patch.folder_id !== undefined ? (patch.folder_id || null) : existing.folder_id;
    const content_json = patch.content_json !== undefined ? patch.content_json : existing.content_json;
    const status = patch.status !== undefined ? patch.status : existing.status;
    const plain_text = this._extractPlainText(content_json);

    this.db.prepare(`
      UPDATE notes
      SET folder_id = ?, title = ?, content_json = ?, plain_text = ?, status = ?, updated_at = ?
      WHERE id = ?
    `).run(folder_id, title, content_json, plain_text, status, now, id);

    this._syncFts(id, title, plain_text);
    this.syncNoteLinks(id);
    return this.getNote(id);
  }

  deleteNotePermanently(id) {
    this.db.prepare('DELETE FROM notes_fts WHERE note_id = ?').run(id);
    this.db.prepare('DELETE FROM notes WHERE id = ?').run(id);
    return { ok: true };
  }

  // ==================== LINKS & BACKLINKS ====================
  syncNoteLinks(sourceNoteId) {
    const note = this.db.prepare('SELECT plain_text FROM notes WHERE id = ?').get(sourceNoteId);
    if (!note) return;

    const regex = /\[\[([^\]]+)\]\]/g;
    const targetTitles = new Set();
    let match;
    while ((match = regex.exec(note.plain_text || '')) !== null) {
      const t = match[1].trim();
      if (t) targetTitles.add(t.toLowerCase());
    }

    this.db.prepare('DELETE FROM note_links WHERE source_note_id = ?').run(sourceNoteId);
    if (targetTitles.size === 0) return;

    const allNotes = this.db.prepare("SELECT id, title FROM notes WHERE status != 'papelera'").all();
    const insertLink = this.db.prepare(
      'INSERT OR IGNORE INTO note_links (source_note_id, target_note_id) VALUES (?, ?)'
    );
    for (const candidate of allNotes) {
      if (candidate.id !== sourceNoteId && targetTitles.has(candidate.title.trim().toLowerCase())) {
        insertLink.run(sourceNoteId, candidate.id);
      }
    }
  }

  getBacklinks(noteId) {
    return this.db.prepare(`
      SELECT n.id, n.title, n.updated_at
      FROM note_links nl
      INNER JOIN notes n ON nl.source_note_id = n.id
      WHERE nl.target_note_id = ? AND n.status != 'papelera'
      ORDER BY n.updated_at DESC
    `).all(noteId);
  }

  findNoteByTitle(title) {
    return this.db.prepare(
      "SELECT id, title FROM notes WHERE LOWER(TRIM(title)) = LOWER(TRIM(?)) AND status != 'papelera' LIMIT 1"
    ).get(title);
  }

  // ==================== TAGS ====================
  listTags() {
    return this.db.prepare(`
      SELECT t.*, COUNT(nt.note_id) as note_count
      FROM tags t
      LEFT JOIN note_tags nt ON t.id = nt.tag_id
      GROUP BY t.id
      ORDER BY t.name COLLATE NOCASE ASC
    `).all();
  }

  ensureTag(name, color = '#2563eb') {
    const clean = name.trim().replace(/^#/, '').toLowerCase();
    if (!clean) return null;
    let tag = this.db.prepare('SELECT * FROM tags WHERE name = ?').get(clean);
    if (!tag) {
      const id = uuidv4();
      this.db.prepare('INSERT INTO tags (id, name, color) VALUES (?, ?, ?)').run(id, clean, color);
      tag = this.db.prepare('SELECT * FROM tags WHERE id = ?').get(id);
    }
    return tag;
  }

  updateTagColor(tagId, color) {
    this.db.prepare('UPDATE tags SET color = ? WHERE id = ?').run(color, tagId);
    return this.db.prepare('SELECT * FROM tags WHERE id = ?').get(tagId);
  }

  deleteTag(tagId) {
    this.db.prepare('DELETE FROM tags WHERE id = ?').run(tagId);
    return { ok: true };
  }

  getNoteTags(noteId) {
    return this.db.prepare(`
      SELECT t.* FROM tags t
      INNER JOIN note_tags nt ON t.id = nt.tag_id
      WHERE nt.note_id = ?
      ORDER BY t.name ASC
    `).all(noteId);
  }

  setNoteTags(noteId, tagIds) {
    const del = this.db.prepare('DELETE FROM note_tags WHERE note_id = ?');
    const ins = this.db.prepare('INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)');
    const tx = this.db.transaction(() => {
      del.run(noteId);
      for (const tid of tagIds) {
        ins.run(noteId, tid);
      }
    });
    tx();
    return this.getNoteTags(noteId);
  }

  addTagToNote(noteId, tagName, defaultColor = '#2563eb') {
    const tag = this.ensureTag(tagName, defaultColor);
    if (!tag) return this.getNoteTags(noteId);
    this.db.prepare('INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)').run(noteId, tag.id);
    return this.getNoteTags(noteId);
  }

  removeTagFromNote(noteId, tagId) {
    this.db.prepare('DELETE FROM note_tags WHERE note_id = ? AND tag_id = ?').run(noteId, tagId);
    return this.getNoteTags(noteId);
  }

  // ==================== UNIVERSAL SEARCH (FTS5 AND / OR) ====================
  searchNotes({ query = '', mode = 'AND', folderId = '', tagId = '', dateFrom = '', dateTo = '' } = {}) {
    const rawTokens = query
      .trim()
      .split(/\s+/)
      .map((t) => t.replace(/["'*^(){}[\]:]/g, '').trim())
      .filter(Boolean);

    const where = ["n.status != 'papelera'"];
    const params = [];

    if (folderId === 'root') {
      where.push('n.folder_id IS NULL');
    } else if (folderId) {
      where.push('n.folder_id = ?');
      params.push(folderId);
    }

    if (tagId) {
      where.push('EXISTS (SELECT 1 FROM note_tags nt WHERE nt.note_id = n.id AND nt.tag_id = ?)');
      params.push(tagId);
    }

    if (dateFrom) {
      where.push('n.updated_at >= ?');
      params.push(dateFrom);
    }

    if (dateTo) {
      where.push('n.updated_at <= ?');
      params.push(dateTo + 'T23:59:59.999Z');
    }

    let rows = [];
    if (rawTokens.length > 0) {
      const joiner = mode === 'OR' ? ' OR ' : ' AND ';
      const ftsQuery = rawTokens.map((tok) => `"${tok}"*`).join(joiner);

      const sql = `
        SELECT n.id, n.folder_id, n.title, n.status, n.created_at, n.updated_at,
               f.name as folder_name,
               snippet(notes_fts, 2, '<mark>', '</mark>', '...', 24) as snippet_body,
               snippet(notes_fts, 1, '<mark>', '</mark>', '...', 12) as snippet_title,
               bm25(notes_fts) as rank
        FROM notes_fts
        INNER JOIN notes n ON notes_fts.note_id = n.id
        LEFT JOIN folders f ON n.folder_id = f.id
        WHERE notes_fts MATCH ? AND ${where.join(' AND ')}
        ORDER BY rank ASC, n.updated_at DESC
        LIMIT 100
      `;
      rows = this.db.prepare(sql).all(ftsQuery, ...params);
    } else {
      const sql = `
        SELECT n.id, n.folder_id, n.title, n.status, n.created_at, n.updated_at,
               f.name as folder_name,
               substr(n.plain_text, 1, 180) as snippet_body,
               n.title as snippet_title
        FROM notes n
        LEFT JOIN folders f ON n.folder_id = f.id
        WHERE ${where.join(' AND ')}
        ORDER BY n.updated_at DESC
        LIMIT 100
      `;
      rows = this.db.prepare(sql).all(...params);
    }

    for (const r of rows) {
      r.tags = this.getNoteTags(r.id);
    }
    return rows;
  }

  // ==================== TODOS ====================
  listTodos({ noteId = null, status = 'all', folderId = '', tagId = '' } = {}) {
    let sql = `
      SELECT t.*, n.title as note_title, n.folder_id, f.name as folder_name
      FROM todos t
      INNER JOIN notes n ON t.note_id = n.id
      LEFT JOIN folders f ON n.folder_id = f.id
    `;
    const where = ["n.status != 'papelera'"];
    const params = [];

    if (noteId) {
      where.push('t.note_id = ?');
      params.push(noteId);
    }
    if (status === 'pending') {
      where.push('t.is_completed = 0');
    } else if (status === 'completed') {
      where.push('t.is_completed = 1');
    }
    if (folderId) {
      where.push('n.folder_id = ?');
      params.push(folderId);
    }
    if (tagId) {
      where.push('EXISTS (SELECT 1 FROM note_tags nt WHERE nt.note_id = n.id AND nt.tag_id = ?)');
      params.push(tagId);
    }

    sql += ' WHERE ' + where.join(' AND ');
    sql += ` ORDER BY t.is_completed ASC, CASE t.priority WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, t.due_date ASC, t.created_at DESC`;
    return this.db.prepare(sql).all(...params);
  }

  createTodo({ note_id, text, due_date = null, priority = 'media' }) {
    const id = uuidv4();
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO todos (id, note_id, text, is_completed, due_date, priority, created_at, updated_at)
      VALUES (?, ?, ?, 0, ?, ?, ?, ?)
    `).run(id, note_id, text.trim(), due_date || null, priority || 'media', now, now);
    return this.db.prepare('SELECT * FROM todos WHERE id = ?').get(id);
  }

  updateTodo(id, patch) {
    const existing = this.db.prepare('SELECT * FROM todos WHERE id = ?').get(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const text = patch.text !== undefined ? patch.text : existing.text;
    const is_completed = patch.is_completed !== undefined ? (patch.is_completed ? 1 : 0) : existing.is_completed;
    const due_date = patch.due_date !== undefined ? (patch.due_date || null) : existing.due_date;
    const priority = patch.priority !== undefined ? patch.priority : existing.priority;

    this.db.prepare(`
      UPDATE todos SET text = ?, is_completed = ?, due_date = ?, priority = ?, updated_at = ? WHERE id = ?
    `).run(text, is_completed, due_date, priority, now, id);
    return this.db.prepare('SELECT * FROM todos WHERE id = ?').get(id);
  }

  deleteTodo(id) {
    this.db.prepare('DELETE FROM todos WHERE id = ?').run(id);
    return { ok: true };
  }

  // ==================== REMINDERS ====================
  listReminders({ noteId = null } = {}) {
    let sql = `
      SELECT r.*, n.title as note_title
      FROM reminders r
      INNER JOIN notes n ON r.note_id = n.id
      WHERE n.status != 'papelera'
    `;
    const params = [];
    if (noteId) {
      sql += ' AND r.note_id = ?';
      params.push(noteId);
    }
    sql += ' ORDER BY r.is_triggered ASC, r.remind_at ASC';
    return this.db.prepare(sql).all(...params);
  }

  createReminder({ note_id, title, remind_at, recurrence = 'ninguna' }) {
    const id = uuidv4();
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO reminders (id, note_id, title, remind_at, is_triggered, recurrence, updated_at)
      VALUES (?, ?, ?, ?, 0, ?, ?)
    `).run(id, note_id, title.trim(), remind_at, recurrence || 'ninguna', now);
    return this.db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
  }

  updateReminder(id, patch) {
    const existing = this.db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const title = patch.title !== undefined ? patch.title : existing.title;
    const remind_at = patch.remind_at !== undefined ? patch.remind_at : existing.remind_at;
    const is_triggered = patch.is_triggered !== undefined ? (patch.is_triggered ? 1 : 0) : existing.is_triggered;
    const recurrence = patch.recurrence !== undefined ? patch.recurrence : existing.recurrence;

    this.db.prepare(`
      UPDATE reminders SET title = ?, remind_at = ?, is_triggered = ?, recurrence = ?, updated_at = ? WHERE id = ?
    `).run(title, remind_at, is_triggered, recurrence, now, id);
    return this.db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
  }

  deleteReminder(id) {
    this.db.prepare('DELETE FROM reminders WHERE id = ?').run(id);
    return { ok: true };
  }

  getDueReminders() {
    const nowIso = new Date().toISOString();
    return this.db.prepare(`
      SELECT r.*, n.title as note_title
      FROM reminders r
      INNER JOIN notes n ON r.note_id = n.id
      WHERE r.is_triggered = 0 AND r.remind_at <= ? AND n.status != 'papelera'
    `).all(nowIso);
  }

  markReminderTriggered(reminder) {
    const now = new Date().toISOString();
    if (reminder.recurrence && reminder.recurrence !== 'ninguna') {
      const next = new Date(reminder.remind_at);
      if (reminder.recurrence === 'diaria') next.setDate(next.getDate() + 1);
      else if (reminder.recurrence === 'semanal') next.setDate(next.getDate() + 7);
      else if (reminder.recurrence === 'mensual') next.setMonth(next.getMonth() + 1);

      this.db.prepare('UPDATE reminders SET remind_at = ?, updated_at = ? WHERE id = ?').run(
        next.toISOString(),
        now,
        reminder.id
      );
    } else {
      this.db.prepare('UPDATE reminders SET is_triggered = 1, updated_at = ? WHERE id = ?').run(
        now,
        reminder.id
      );
    }
  }

  // ==================== ATTACHMENTS ====================
  saveAttachment(noteId, buffer, mimeType, ext = 'png') {
    const id = uuidv4();
    const safeExt = ext.replace(/[^a-z0-9]/gi, '') || 'png';
    const fileName = `${id}.${safeExt}`;
    const fullPath = path.join(this.attachmentsDir, fileName);
    fs.writeFileSync(fullPath, buffer);
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO attachments (id, note_id, file_path, mime_type, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, noteId, fileName, mimeType || 'image/png', now);
    return { id, file_path: fileName, full_path: fullPath, mime_type: mimeType };
  }

  getAttachmentFullPath(fileName) {
    return path.join(this.attachmentsDir, path.basename(fileName));
  }

  // ==================== GRAPH DATA ====================
  getGraphData({ folderId = '', tagId = '', includeTagsAsNodes = false, includeSharedTagEdges = true } = {}) {
    const where = ["n.status != 'papelera'"];
    const params = [];
    if (folderId) {
      where.push('n.folder_id = ?');
      params.push(folderId);
    }
    if (tagId) {
      where.push('EXISTS (SELECT 1 FROM note_tags nt WHERE nt.note_id = n.id AND nt.tag_id = ?)');
      params.push(tagId);
    }

    const notes = this.db.prepare(`
      SELECT n.id, n.title, n.folder_id, f.name as folder_name
      FROM notes n
      LEFT JOIN folders f ON n.folder_id = f.id
      WHERE ${where.join(' AND ')}
    `).all(...params);

    const noteIdSet = new Set(notes.map((n) => n.id));
    const nodes = notes.map((n) => ({
      id: n.id,
      label: n.title,
      type: 'note',
      folder_name: n.folder_name || 'Sin carpeta'
    }));

    const edges = [];
    const links = this.db.prepare('SELECT source_note_id, target_note_id FROM note_links').all();
    for (const l of links) {
      if (noteIdSet.has(l.source_note_id) && noteIdSet.has(l.target_note_id)) {
        edges.push({ source: l.source_note_id, target: l.target_note_id, kind: 'link' });
      }
    }

    const noteTags = this.db.prepare(`
      SELECT nt.note_id, t.id as tag_id, t.name as tag_name, t.color as tag_color
      FROM note_tags nt
      INNER JOIN tags t ON nt.tag_id = t.id
    `).all();

    const byTag = new Map();
    for (const row of noteTags) {
      if (!noteIdSet.has(row.note_id)) continue;
      if (!byTag.has(row.tag_id)) {
        byTag.set(row.tag_id, { id: row.tag_id, name: row.tag_name, color: row.tag_color, notes: [] });
      }
      byTag.get(row.tag_id).notes.push(row.note_id);
    }

    if (includeTagsAsNodes) {
      for (const t of byTag.values()) {
        const tagNodeId = `tag:${t.id}`;
        nodes.push({ id: tagNodeId, label: `#${t.name}`, type: 'tag', color: t.color });
        for (const nid of t.notes) {
          edges.push({ source: nid, target: tagNodeId, kind: 'tag' });
        }
      }
    } else if (includeSharedTagEdges) {
      const seenPairs = new Set();
      for (const t of byTag.values()) {
        for (let i = 0; i < t.notes.length; i++) {
          for (let j = i + 1; j < t.notes.length; j++) {
            const a = t.notes[i];
            const b = t.notes[j];
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (!seenPairs.has(key)) {
              seenPairs.add(key);
              edges.push({ source: a, target: b, kind: 'shared_tag', tagName: t.name });
            }
          }
        }
      }
    }

    return { nodes, edges };
  }

  // ==================== INDICADORES ====================
  _parseDef(row) {
    if (!row) return null;
    return { ...row, fields: JSON.parse(row.fields_json) };
  }

  _normalizeFields(fields) {
    if (!Array.isArray(fields) || !fields.length) throw new Error('El indicador necesita al menos un campo.');
    const seen = new Set();
    return fields.map((f, i) => {
      const key = String(f.key || `f${i + 1}`);
      if (seen.has(key)) throw new Error('Campos duplicados.');
      seen.add(key);
      const type = ['text', 'number', 'date'].includes(f.type) ? f.type : 'text';
      const label = String(f.label || '').trim() || `Campo ${i + 1}`;
      return { key, label, type };
    });
  }

  _delimiterCols(def, values) {
    const f = def.fields.find((x) => x.key === def.delimiter_key);
    const raw = f ? values[f.key] : null;
    if (raw === undefined || raw === null || String(raw).trim() === '') return { value: null, num: null };
    const v = String(raw).trim();
    if (f.type === 'number') {
      const n = parseFloat(v.replace(',', '.'));
      return { value: v, num: Number.isFinite(n) ? n : null };
    }
    if (f.type === 'date') {
      const ms = Date.parse(v);
      return { value: v, num: Number.isFinite(ms) ? ms : null };
    }
    return { value: v, num: null };
  }

  listIndicatorDefs() {
    return this.db.prepare('SELECT * FROM indicator_defs ORDER BY name COLLATE NOCASE').all().map((r) => this._parseDef(r));
  }

  getIndicatorDef(id) {
    return this._parseDef(this.db.prepare('SELECT * FROM indicator_defs WHERE id = ?').get(id));
  }

  createIndicatorDef({ name, fields, delimiter_key }) {
    const nm = String(name || '').trim();
    if (!nm) throw new Error('El indicador necesita un nombre.');
    const fs_ = this._normalizeFields(fields);
    if (!fs_.some((f) => f.key === delimiter_key)) throw new Error('Debes elegir un campo delimitador.');
    const id = uuidv4();
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO indicator_defs (id, name, fields_json, delimiter_key, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, nm, JSON.stringify(fs_), delimiter_key, now, now);
    return this.getIndicatorDef(id);
  }

  updateIndicatorDef(id, patch) {
    const cur = this.getIndicatorDef(id);
    if (!cur) return null;
    const name = patch.name !== undefined ? String(patch.name).trim() || cur.name : cur.name;
    const fields = patch.fields !== undefined ? this._normalizeFields(patch.fields) : cur.fields;
    const delimiter_key = patch.delimiter_key !== undefined ? patch.delimiter_key : cur.delimiter_key;
    if (!fields.some((f) => f.key === delimiter_key)) throw new Error('Debes elegir un campo delimitador.');
    const now = new Date().toISOString();
    this.db.prepare('UPDATE indicator_defs SET name = ?, fields_json = ?, delimiter_key = ?, updated_at = ? WHERE id = ?')
      .run(name, JSON.stringify(fields), delimiter_key, now, id);
    const def = this.getIndicatorDef(id);
    // Recalcular columnas de delimitador de los registros existentes
    const rows = this.db.prepare('SELECT id, values_json FROM indicator_entries WHERE indicator_id = ?').all(id);
    const upd = this.db.prepare('UPDATE indicator_entries SET delimiter_value = ?, delimiter_num = ? WHERE id = ?');
    for (const r of rows) {
      const c = this._delimiterCols(def, JSON.parse(r.values_json));
      upd.run(c.value, c.num, r.id);
    }
    return def;
  }

  deleteIndicatorDef(id) {
    this.db.prepare('DELETE FROM indicator_defs WHERE id = ?').run(id);
    return { ok: true };
  }

  _parseEntry(r) {
    return { ...r, values: JSON.parse(r.values_json || '{}') };
  }

  listIndicatorEntries({ noteId }) {
    return this.db.prepare('SELECT * FROM indicator_entries WHERE note_id = ? ORDER BY created_at').all(noteId).map((r) => this._parseEntry(r));
  }

  createIndicatorEntry({ indicator_id, note_id }) {
    const def = this.getIndicatorDef(indicator_id);
    if (!def) throw new Error('Indicador inexistente.');
    const id = uuidv4();
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO indicator_entries (id, indicator_id, note_id, values_json, delimiter_value, delimiter_num, created_at, updated_at)
      VALUES (?, ?, ?, '{}', NULL, NULL, ?, ?)
    `).run(id, indicator_id, note_id, now, now);
    return this._parseEntry(this.db.prepare('SELECT * FROM indicator_entries WHERE id = ?').get(id));
  }

  updateIndicatorEntry(id, values) {
    const row = this.db.prepare('SELECT * FROM indicator_entries WHERE id = ?').get(id);
    if (!row) return null;
    const def = this.getIndicatorDef(row.indicator_id);
    const merged = { ...JSON.parse(row.values_json || '{}'), ...(values || {}) };
    const c = this._delimiterCols(def, merged);
    this.db.prepare('UPDATE indicator_entries SET values_json = ?, delimiter_value = ?, delimiter_num = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(merged), c.value, c.num, new Date().toISOString(), id);
    return this._parseEntry(this.db.prepare('SELECT * FROM indicator_entries WHERE id = ?').get(id));
  }

  deleteIndicatorEntry(id) {
    this.db.prepare('DELETE FROM indicator_entries WHERE id = ?').run(id);
    return { ok: true };
  }

  // Consulta por delimitador: rango (number/date) o búsqueda de texto
  queryIndicator({ indicator_id, min = '', max = '', text = '' }) {
    const def = this.getIndicatorDef(indicator_id);
    if (!def) return { def: null, rows: [] };
    const dfield = def.fields.find((f) => f.key === def.delimiter_key);
    let sql = `
      SELECT e.*, n.title AS note_title
      FROM indicator_entries e
      INNER JOIN notes n ON e.note_id = n.id
      WHERE e.indicator_id = ? AND n.status != 'papelera'
    `;
    const params = [indicator_id];
    if (dfield.type === 'text') {
      const words = String(text).trim().split(/\s+/).filter(Boolean);
      for (const w of words) {
        sql += " AND e.delimiter_value LIKE ? ESCAPE '\\'";
        params.push('%' + w.replace(/[\\%_]/g, (m) => '\\' + m) + '%');
      }
      sql += ' ORDER BY e.delimiter_value COLLATE NOCASE, e.created_at';
    } else {
      const toNum = (v) => (dfield.type === 'date' ? Date.parse(v) : parseFloat(String(v).replace(',', '.')));
      if (String(min).trim() !== '' && Number.isFinite(toNum(min))) { sql += ' AND e.delimiter_num >= ?'; params.push(toNum(min)); }
      if (String(max).trim() !== '' && Number.isFinite(toNum(max))) { sql += ' AND e.delimiter_num <= ?'; params.push(toNum(max)); }
      sql += ' ORDER BY e.delimiter_num, e.created_at';
    }
    return { def, rows: this.db.prepare(sql).all(...params).map((r) => this._parseEntry(r)) };
  }

  close() {
    this.db.close();
  }
}

module.exports = { NotasDatabase, DEFAULT_THEME };

// Controlador principal de NotaLX
(function () {
  const state = {
    currentView: 'notes',
    statusFilter: 'all_active',
    folderFilter: '', // '' = all, 'root' = sin carpeta, or folder UUID
    tagFilter: '',
    searchMode: 'AND',
    folders: [],
    tags: [],
    notes: [],
    activeNote: null,
    activeBlocks: [],
    theme: {},
    autosaveTimer: null
  };

  // ==================== MODAL PROMPT HELPER ====================
  function openPromptModal(title, defaultValue = '') {
    return window.UI.prompt(title, defaultValue);
  }

  // ==================== NAVIGATION & VIEWS ====================
  async function switchView(viewName) {
    state.currentView = viewName;
    document.querySelectorAll('.nav-item').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === viewName);
    });
    document.querySelectorAll('.view-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `view-${viewName}`);
    });

    if (viewName !== 'graph') {
      window.RelationGraph.stop();
    }

    if (viewName === 'todos') {
      await window.GlobalViews.renderTodosView(openNoteById);
    } else if (viewName === 'reminders') {
      await window.GlobalViews.renderRemindersView(openNoteById);
    } else if (viewName === 'indicators') {
      await window.IndicatorsView.render(openNoteById);
    } else if (viewName === 'graph') {
      await refreshGraph();
    } else if (viewName === 'settings') {
      await window.GlobalViews.renderSettingsView(state.theme, async (newTheme) => {
        state.theme = newTheme;
        await refreshTags();
        if (state.activeNote) renderActiveNoteTags();
      });
    }
  }

﻿  // ==================== FOLDERS (datos) ====================
  async function refreshFolders() {
    state.folders = await window.notasAPI.listFolders();
    // Primera vez: todas las carpetas expandidas
    if (!state.expanded) {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('notalx.expanded')); } catch { /* ignore */ }
      state.expanded = new Set(Array.isArray(saved) ? saved : state.folders.map((f) => f.id));
    }
    populateFolderSelects();
    await refreshNotesList();
  }

  function saveExpanded() {
    localStorage.setItem('notalx.expanded', JSON.stringify([...state.expanded]));
  }

  function expandAncestors(folderId) {
    let cur = state.folders.find((f) => f.id === folderId);
    while (cur) {
      state.expanded.add(cur.id);
      cur = state.folders.find((f) => f.id === cur.parent_id);
    }
    saveExpanded();
  }

  function populateFolderSelects() {
    const ids = ['noteFolderSelect', 'searchFilterFolder', 'todosFilterFolder', 'graphFilterFolder'];
    for (const id of ids) {
      const sel = document.getElementById(id);
      if (!sel) continue;
      const current = sel.value;
      const firstLabel = id === 'noteFolderSelect' ? 'Sin carpeta' : 'Todas las carpetas';
      sel.innerHTML = `<option value="">${firstLabel}</option>`;
      for (const f of state.folders) {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.name;
        sel.appendChild(opt);
      }
      sel.value = current;
    }
  }

  // ==================== TAGS ====================
  async function refreshTags() {
    state.tags = await window.notasAPI.listTags();
    const wrap = document.getElementById('sidebarTags');
    wrap.innerHTML = '';
    for (const t of state.tags) {
      const chip = document.createElement('button');
      chip.className = 'sidebar-tag-chip' + (state.tagFilter === t.id ? ' active' : '');
      chip.innerHTML = `<span class="tag-dot" style="background:${t.color}"></span>#${t.name} (${t.note_count})`;
      chip.onclick = () => {
        state.tagFilter = state.tagFilter === t.id ? '' : t.id;
        state.folderFilter = '';
        switchView('notes');
        refreshTags();
        refreshNotesList();
      };
      wrap.appendChild(chip);
    }

    const selectIds = ['searchFilterTag', 'todosFilterTag', 'graphFilterTag'];
    for (const id of selectIds) {
      const sel = document.getElementById(id);
      if (!sel) continue;
      const cur = sel.value;
      sel.innerHTML = '<option value="">Todos los tags</option>';
      for (const t of state.tags) {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = `#${t.name}`;
        sel.appendChild(opt);
      }
      sel.value = cur;
    }
  }

﻿  // ==================== NOTES EXPLORER (estilo VS Code) ====================
  async function moveNoteToFolder(noteId, folderId) {
    await window.notasAPI.updateNote(noteId, { folder_id: folderId || null });
    if (state.activeNote && state.activeNote.id === noteId) {
      state.activeNote.folder_id = folderId || null;
      document.getElementById('noteFolderSelect').value = folderId || '';
    }
    if (folderId) expandAncestors(folderId);
    await refreshNotesList();
  }

  function buildFolderRow(f, depth, isOpen) {
    const row = document.createElement('div');
    row.className = 'tree-row tree-folder' + (state.folderFilter === f.id ? ' selected' : '');
    row.style.paddingLeft = `${6 + depth * 14}px`;

    const chev = document.createElement('span');
    chev.className = 'tree-chevron';
    chev.textContent = isOpen ? '▾' : '▸';
    const label = document.createElement('span');
    label.className = 'tree-label';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = f.name;
    label.append(window.AppIcons.el(isOpen ? 'folderOpen' : 'folder'), nameSpan);

    const actions = document.createElement('div');
    actions.className = 'folder-actions';
    const mk = (txt, title, fn, iconName) => {
      const b = document.createElement('button');
      b.className = 'icon-btn-sm';
      if (iconName) b.appendChild(window.AppIcons.el(iconName));
      else b.textContent = txt;
      b.title = title;
      b.onclick = (e) => { e.stopPropagation(); fn(); };
      actions.appendChild(b);
    };
    mk('', 'Nueva nota en esta carpeta', () => { state.folderFilter = f.id; createAndOpenNewNote(); }, 'notes');
    mk('+', 'Crear subcarpeta', async () => {
      const name = await openPromptModal(`Nueva subcarpeta en "${f.name}"`);
      if (name) {
        await window.notasAPI.createFolder(name, f.id);
        state.expanded.add(f.id);
        saveExpanded();
        await refreshFolders();
      }
    });
    mk('✎', 'Renombrar carpeta', async () => {
      const name = await openPromptModal('Renombrar carpeta', f.name);
      if (name) {
        await window.notasAPI.renameFolder(f.id, name);
        await refreshFolders();
      }
    });
    mk('✕', 'Eliminar carpeta', async () => {
      if (await window.UI.confirm(`¿Eliminar la carpeta "${f.name}"? Las notas pasarán a "Sin carpeta".`)) {
        await window.notasAPI.deleteFolder(f.id);
        if (state.folderFilter === f.id) state.folderFilter = '';
        await refreshFolders();
      }
    });

    row.append(chev, label, actions);

    row.onclick = () => {
      if (state.expanded.has(f.id)) state.expanded.delete(f.id);
      else state.expanded.add(f.id);
      state.folderFilter = f.id;
      saveExpanded();
      refreshNotesList();
    };
    row.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); row.classList.add('drop-target'); });
    row.addEventListener('dragleave', () => row.classList.remove('drop-target'));
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      row.classList.remove('drop-target');
      const nid = e.dataTransfer.getData('text/note-id');
      if (nid) moveNoteToFolder(nid, f.id);
    });
    return row;
  }

  function buildNoteRow(n, depth) {
    const row = document.createElement('div');
    row.className = 'tree-row tree-note' + (state.activeNote && state.activeNote.id === n.id ? ' active' : '');
    row.style.paddingLeft = `${6 + depth * 14 + 16}px`;
    row.draggable = true;
    row.title = n.plain_text ? n.plain_text.slice(0, 120) : 'Nota vacía';
    const label = document.createElement('span');
    label.className = 'tree-label';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = n.title || 'Sin título';
    label.append(window.AppIcons.el(n.status === 'fijada' ? 'pin' : 'notes'), titleSpan);
    row.appendChild(label);
    row.onclick = () => openNoteById(n.id);
    row.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/note-id', n.id);
      e.dataTransfer.effectAllowed = 'move';
    });
    return row;
  }

  async function refreshNotesList() {
    if (!state.expanded) {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('notalx.expanded')); } catch { /* ignore */ }
      state.expanded = new Set(Array.isArray(saved) ? saved : state.folders.map((f) => f.id));
    }
    state.notes = await window.notasAPI.listNotes({
      status: state.statusFilter,
      tagId: state.tagFilter || undefined
    });

    const listEl = document.getElementById('notesList');
    const titleEl = document.getElementById('notesListTitle');
    const countEl = document.getElementById('notesCountBadge');

    if (state.tagFilter) {
      const t = state.tags.find((x) => x.id === state.tagFilter);
      titleEl.textContent = t ? `#${t.name}` : 'Por tag';
    } else {
      const labels = { all_active: 'Explorador', fijada: 'Fijadas', archivada: 'Archivadas', papelera: 'Papelera' };
      titleEl.textContent = labels[state.statusFilter] || 'Notas';
    }
    countEl.textContent = String(state.notes.length);
    listEl.innerHTML = '';

    const filtering = state.statusFilter !== 'all_active' || !!state.tagFilter;
    const byFolder = new Map();
    for (const n of state.notes) {
      const k = n.folder_id || 'root';
      if (!byFolder.has(k)) byFolder.set(k, []);
      byFolder.get(k).push(n);
    }
    const byName = (a, b) => (a.title || '').localeCompare(b.title || '', 'es', { sensitivity: 'base' });
    const childFolders = (pid) =>
      state.folders.filter((f) => (f.parent_id || null) === pid).sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    const hasNotes = (fid) =>
      (byFolder.get(fid) || []).length > 0 || childFolders(fid).some((c) => hasNotes(c.id));

    function renderLevel(pid, depth) {
      for (const f of childFolders(pid)) {
        if (filtering && !hasNotes(f.id)) continue;
        const open = filtering ? true : state.expanded.has(f.id);
        listEl.appendChild(buildFolderRow(f, depth, open));
        if (open) renderLevel(f.id, depth + 1);
      }
      const notes = (byFolder.get(pid || 'root') || []).slice().sort((a, b) => {
        const pa = a.status === 'fijada' ? 0 : 1;
        const pb = b.status === 'fijada' ? 0 : 1;
        return pa - pb || byName(a, b);
      });
      for (const n of notes) listEl.appendChild(buildNoteRow(n, depth));
    }
    renderLevel(null, 0);

    if (!listEl.children.length) {
      listEl.innerHTML = '<div class="muted tree-empty">No hay notas ni carpetas todavía.</div>';
    }
  }

  // ==================== ACTIVE NOTE & AUTOSAVE ====================
  async function openNoteById(id) {
    const note = await window.notasAPI.getNote(id);
    if (!note) return;

    state.activeNote = note;
    try {
      state.activeBlocks = JSON.parse(note.content_json || '[]');
    } catch {
      state.activeBlocks = [{ id: 'b_' + Date.now(), type: 'text', content: note.plain_text || '' }];
    }

    if (state.currentView !== 'notes') {
      await switchView('notes');
    }
    if (note.folder_id && state.expanded) expandAncestors(note.folder_id);
    document.getElementById('searchResultsOverlay').classList.add('hidden');
    document.getElementById('emptyEditorState').classList.add('hidden');
    document.getElementById('activeEditorContainer').classList.remove('hidden');

    document.getElementById('noteTitleInput').value = note.title;
    document.getElementById('noteFolderSelect').value = note.folder_id || '';
    window.AppIcons.setButton(document.getElementById('btnPinNote'), 'pin', note.status === 'fijada' ? 'Desfijar' : 'Fijar');
    window.AppIcons.setButton(document.getElementById('btnArchiveNote'), note.status === 'archivada' ? 'restore' : 'archive', note.status === 'archivada' ? 'Restaurar' : 'Archivar');
    window.AppIcons.setButton(document.getElementById('btnTrashNote'), note.status === 'papelera' ? 'flame' : 'trash', note.status === 'papelera' ? 'Borrar definitivo' : 'Papelera');

    renderActiveNoteTags();
    // Migración: TODOs/recordatorios existentes sin bloque se muestran como bloques; se descartan bloques huérfanos
    state.indicatorDefs = await window.notasAPI.listIndicatorDefs();
    const indIds = new Set((note.indicators || []).map((i) => i.id));
    const todoIds = new Set((note.todos || []).map((t) => t.id));
    const remIds = new Set((note.reminders || []).map((r) => r.id));
    state.activeBlocks = state.activeBlocks.filter(
      (b) => !(b.type === 'indicator' && !indIds.has(b.entry_id)) && !(b.type === 'todo' && !todoIds.has(b.todo_id)) && !(b.type === 'reminder' && !remIds.has(b.reminder_id))
    );
    for (const t of note.todos || []) {
      if (!state.activeBlocks.some((b) => b.type === 'todo' && b.todo_id === t.id)) {
        state.activeBlocks.push({ id: 'todo_' + t.id, type: 'todo', todo_id: t.id, text: t.text });
      }
    }
    for (const r of note.reminders || []) {
      if (!state.activeBlocks.some((b) => b.type === 'reminder' && b.reminder_id === r.id)) {
        state.activeBlocks.push({ id: 'rem_' + r.id, type: 'reminder', reminder_id: r.id, label: r.title });
      }
    }
    renderEditorBlocks();
    renderNoteBacklinks();
    refreshNotesList();
  }

  function scheduleAutosave() {
    if (!state.activeNote) return;
    document.getElementById('autosaveStatus').textContent = 'Guardando...';
    clearTimeout(state.autosaveTimer);
    state.autosaveTimer = setTimeout(async () => {
      if (!state.activeNote) return;
      const updated = await window.notasAPI.updateNote(state.activeNote.id, {
        title: document.getElementById('noteTitleInput').value,
        folder_id: document.getElementById('noteFolderSelect').value || null,
        content_json: JSON.stringify(state.activeBlocks)
      });
      if (updated) {
        state.activeNote = updated;
        renderNoteBacklinks();
        refreshNotesList();
      }
      document.getElementById('autosaveStatus').textContent = 'Guardado ✓';
    }, 450);
  }

  function renderEditorBlocks() {
    const container = document.getElementById('blocksContainer');
    window.NoteEditor.renderBlocks(container, state.activeBlocks, state.activeNote.id, {
      onChange: scheduleAutosave,
      onMove: (idx, delta) => {
        const target = idx + delta;
        if (target < 0 || target >= state.activeBlocks.length) return;
        const [item] = state.activeBlocks.splice(idx, 1);
        state.activeBlocks.splice(target, 0, item);
        renderEditorBlocks();
        scheduleAutosave();
      },
      getNote: () => state.activeNote,
      getIndicatorDefs: () => state.indicatorDefs || [],
      onDelete: async (idx) => {
        const b = state.activeBlocks[idx];
        if (b && b.type === 'todo') {
          await window.notasAPI.deleteTodo(b.todo_id);
          state.activeNote.todos = (state.activeNote.todos || []).filter((t) => t.id !== b.todo_id);
        } else if (b && b.type === 'indicator') {
          await window.notasAPI.deleteIndicatorEntry(b.entry_id);
          state.activeNote.indicators = (state.activeNote.indicators || []).filter((i) => i.id !== b.entry_id);
        } else if (b && b.type === 'reminder') {
          await window.notasAPI.deleteReminder(b.reminder_id);
          state.activeNote.reminders = (state.activeNote.reminders || []).filter((r) => r.id !== b.reminder_id);
        }
        state.activeBlocks.splice(idx, 1);
        renderEditorBlocks();
        scheduleAutosave();
      },
      onOpenInternalLink: async (title) => {
        const found = await window.notasAPI.findNoteByTitle(title);
        if (found) {
          openNoteById(found.id);
        } else if (await window.UI.confirm(`La nota "${title}" no existe aún. ¿Deseas crearla ahora?`)) {
          const created = await window.notasAPI.createNote({ title });
          openNoteById(created.id);
        }
      },
      onCheckWikiAutocomplete: (textarea) => checkWikiAutocomplete(textarea),
      onPasteImage: async (dataUrl, mimeType) => {
        const saved = await window.notasAPI.saveImageDataUrl(state.activeNote.id, dataUrl, mimeType);
        state.activeBlocks.push({
          id: 'img_' + Date.now(),
          type: 'image',
          file_path: saved.file_path,
          width: 440,
          caption: ''
        });
        renderEditorBlocks();
        scheduleAutosave();
      }
    });
  }

  // ==================== [[ WIKILINK AUTOCOMPLETE ====================
  async function checkWikiAutocomplete(textarea) {
    const popup = document.getElementById('wikiLinkPopup');
    const pos = textarea.selectionStart;
    const before = textarea.value.slice(0, pos);
    const match = /\[\[([^\[\]\n]*)$/.exec(before);
    if (!match) {
      popup.classList.add('hidden');
      return;
    }

    const term = match[1].toLowerCase();
    const allNotes = await window.notasAPI.listNotes({ status: 'all_active' });
    const filtered = allNotes
      .filter((n) => n.id !== state.activeNote?.id && n.title.toLowerCase().includes(term))
      .slice(0, 8);

    if (!filtered.length) {
      popup.classList.add('hidden');
      return;
    }

    const rect = textarea.getBoundingClientRect();
    popup.style.left = `${Math.min(window.innerWidth - 260, rect.left + 20)}px`;
    popup.style.top = `${Math.min(window.innerHeight - 230, rect.top + 36)}px`;
    popup.innerHTML = '';

    for (const n of filtered) {
      const item = document.createElement('div');
      item.className = 'wikilink-item';
      item.textContent = n.title;
      item.onclick = () => {
        const prefix = before.slice(0, match.index);
        const suffix = textarea.value.slice(pos);
        textarea.value = `${prefix}[[${n.title}]]${suffix}`;
        textarea.dispatchEvent(new Event('input'));
        popup.classList.add('hidden');
        textarea.focus();
      };
      popup.appendChild(item);
    }

    popup.classList.remove('hidden');
  }

  // ==================== NOTE TAGS, TODOS, REMINDERS, BACKLINKS ====================
  function renderActiveNoteTags() {
    const list = document.getElementById('noteTagsList');
    list.innerHTML = '';
    for (const t of state.activeNote.tags || []) {
      const pill = document.createElement('span');
      pill.className = 'tag-pill';
      if (t.color) {
        pill.style.background = t.color + '22';
        pill.style.color = t.color;
        pill.style.border = `1px solid ${t.color}55`;
      }
      pill.innerHTML = `#${t.name}`;
      const x = document.createElement('button');
      x.textContent = '×';
      x.onclick = async () => {
        state.activeNote.tags = await window.notasAPI.removeTagFromNote(state.activeNote.id, t.id);
        renderActiveNoteTags();
        refreshTags();
      };
      pill.appendChild(x);
      list.appendChild(pill);
    }
  }

  function renderNoteBacklinks() {
    const list = document.getElementById('noteBacklinksList');
    list.innerHTML = '';
    const links = state.activeNote.backlinks || [];
    if (!links.length) {
      list.innerHTML = '<div class="muted">Ninguna otra nota enlaza todavía a esta hoja.</div>';
      return;
    }
    for (const bl of links) {
      const btn = document.createElement('button');
      btn.className = 'link-chip';
      btn.textContent = `↩ ${bl.title}`;
      btn.onclick = () => openNoteById(bl.id);
      list.appendChild(btn);
    }
  }

  // ==================== UNIVERSAL SEARCH (FTS5 AND / OR) ====================
  async function runUniversalSearch() {
    const query = document.getElementById('globalSearchInput').value;
    const folderId = document.getElementById('searchFilterFolder').value;
    const tagId = document.getElementById('searchFilterTag').value;
    const dateFrom = document.getElementById('searchFilterFrom').value;
    const dateTo = document.getElementById('searchFilterTo').value;

    const overlay = document.getElementById('searchResultsOverlay');
    const clearBtn = document.getElementById('btnClearSearch');

    if (!query.trim() && !folderId && !tagId && !dateFrom && !dateTo) {
      overlay.classList.add('hidden');
      clearBtn.classList.add('hidden');
      return;
    }

    clearBtn.classList.remove('hidden');
    overlay.classList.remove('hidden');

    const results = await window.notasAPI.searchNotes({
      query,
      mode: state.searchMode,
      folderId,
      tagId,
      dateFrom,
      dateTo
    });

    document.getElementById('searchResultsCount').textContent =
      `${results.length} resultado(s) — Modo ${state.searchMode}`;

    const listEl = document.getElementById('searchResultsList');
    listEl.innerHTML = '';

    if (!results.length) {
      listEl.innerHTML = '<div class="muted">No se encontraron notas con esos criterios.</div>';
      return;
    }

    for (const r of results) {
      const card = document.createElement('div');
      card.className = 'search-result-card';
      card.onclick = () => openNoteById(r.id);

      const tagsHtml = (r.tags || [])
        .map((t) => `<span class="tag-pill" style="background:${t.color}22;color:${t.color}">#${t.name}</span>`)
        .join(' ');

      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <strong>${r.snippet_title || r.title}</strong>
          <span class="muted">${window.AppIcons.svg('folder')} ${r.folder_name || 'Sin carpeta'} · ${new Date(r.updated_at).toLocaleDateString('es-MX')}</span>
        </div>
        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:6px;">${r.snippet_body || ''}</div>
        <div>${tagsHtml}</div>
      `;
      listEl.appendChild(card);
    }
  }

  // ==================== GRAPH ====================
  async function refreshGraph() {
    const data = await window.notasAPI.getGraphData({
      folderId: document.getElementById('graphFilterFolder').value,
      tagId: document.getElementById('graphFilterTag').value,
      includeTagsAsNodes: document.getElementById('graphShowTagNodes').checked,
      includeSharedTagEdges: document.getElementById('graphShowSharedTags').checked
    });
    window.RelationGraph.setData(data);
  }

  // ==================== CREATE NEW NOTE ====================
  async function createAndOpenNewNote() {
    const folderId = state.folderFilter || null;
    const created = await window.notasAPI.createNote({ folder_id: folderId, title: '' });
    await refreshNotesList();
    await openNoteById(created.id);
    const titleInput = document.getElementById('noteTitleInput');
    titleInput.focus();
    titleInput.select();
  }

  // ==================== EXPORT MARKDOWN & PDF ====================
  function buildNoteMarkdown() {
    const n = state.activeNote;
    const lines = [`# ${n.title}`, ''];
    if (n.tags?.length) {
      lines.push(n.tags.map((t) => `#${t.name}`).join(' '), '');
    }
    for (const b of state.activeBlocks) {
      if (b.type === 'text') lines.push(b.content || '', '');
      else if (b.type === 'mermaid') lines.push('```mermaid', b.code || '', '```', '');
      else if (b.type === 'image') lines.push(`![${b.caption || 'Imagen'}](attachments/${b.file_path})`, '');
      else if (b.type === 'canvas') lines.push(`> [Lienzo vectorial con ${(b.elements || []).length} elementos]`, '');
    }
    return lines.join('\n');
  }

  function buildNoteHtmlForPdf() {
    const n = state.activeNote;
    const esc = (s) => String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const bodyParts = state.activeBlocks.map((b) => {
      if (b.type === 'text') return `<p style="white-space:pre-wrap;line-height:1.6;">${esc(b.content)}</p>`;
      if (b.type === 'mermaid') return `<pre style="background:#f1f5f9;padding:10px;border-radius:6px;">${esc(b.code)}</pre>`;
      if (b.type === 'canvas') return `<p><em>[Lienzo vectorial: ${(b.elements || []).length} figuras]</em></p>`;
      return '';
    });
    return `<!doctype html><html><head><meta charset="utf-8"><style>
      body{font-family:'Segoe UI',sans-serif;color:#0f172a;padding:24px;}
      h1{border-bottom:2px solid #2563eb;padding-bottom:8px;}
    </style></head><body><h1>${esc(n.title)}</h1>${bodyParts.join('')}</body></html>`;
  }

  // ==================== BIND ALL EVENTS ====================
  function bindEvents() {
    // Sidebar navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.onclick = async () => {
        await switchView(btn.dataset.view);
        if (btn.dataset.view === 'notes' && state.activeNote) {
          // Refrescar definiciones/registros de indicadores que pudieron cambiar
          state.indicatorDefs = await window.notasAPI.listIndicatorDefs();
          const fresh = await window.notasAPI.getNote(state.activeNote.id);
          if (fresh) { state.activeNote.indicators = fresh.indicators; renderEditorBlocks(); }
        }
      };
    });

    document.querySelectorAll('.nav-sub').forEach((btn) => {
      btn.onclick = () => {
        state.statusFilter = btn.dataset.status;
        document.querySelectorAll('.nav-sub').forEach((b) => b.classList.toggle('active', b === btn));
        switchView('notes');
        refreshNotesList();
      };
    });

    document.getElementById('btnNewNote').onclick = createAndOpenNewNote;
    document.getElementById('btnEmptyNewNote').onclick = createAndOpenNewNote;

    document.getElementById('btnNewRootFolder').onclick = async () => {
      const name = await openPromptModal('Nueva carpeta');
      if (name) {
        await window.notasAPI.createFolder(name, null);
        await refreshFolders();
      }
    };

    document.getElementById('btnCollapseAll').onclick = () => {
      state.expanded = new Set();
      saveExpanded();
      refreshNotesList();
    };

    // Soltar una nota en el área vacía del explorador => mover a la raíz (sin carpeta)
    const notesListEl = document.getElementById('notesList');
    notesListEl.addEventListener('dragover', (e) => e.preventDefault());
    notesListEl.addEventListener('drop', (e) => {
      e.preventDefault();
      const nid = e.dataTransfer.getData('text/note-id');
      if (nid) moveNoteToFolder(nid, null);
    });

    // Menú lateral colapsable (modo solo iconos grandes)
    const sidebarEl = document.getElementById('sidebar');
    const toggleSidebarBtn = document.getElementById('btnToggleSidebar');
    const applySidebarCollapsed = (collapsed) => {
      sidebarEl.classList.toggle('sidebar-collapsed', collapsed);
      toggleSidebarBtn.title = collapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral';
      toggleSidebarBtn.innerHTML = `<span class="icon-slot">${window.AppIcons.svg(collapsed ? 'panelRight' : 'panelLeft')}</span>`;
      localStorage.setItem('notalx.sidebar.collapsed', collapsed ? '1' : '0');
    };
    if (localStorage.getItem('notalx.sidebar.collapsed') === '1') {
      applySidebarCollapsed(true);
    }
    toggleSidebarBtn.onclick = () => applySidebarCollapsed(!sidebarEl.classList.contains('sidebar-collapsed'));

    // Secciones colapsables del menú lateral (Vistas, Estados, Etiquetas)
    document.querySelectorAll('.nav-section[data-collapse-key]').forEach((sec) => {
      const key = 'notalx.collapse.' + sec.dataset.collapseKey;
      if (localStorage.getItem(key) === '1') sec.classList.add('collapsed');
      const lbl = sec.querySelector(':scope > .nav-label');
      lbl.onclick = () => {
        sec.classList.toggle('collapsed');
        localStorage.setItem(key, sec.classList.contains('collapsed') ? '1' : '0');
      };
    });

    // Editor metadata controls
    document.getElementById('noteTitleInput').oninput = scheduleAutosave;
    document.getElementById('noteFolderSelect').onchange = scheduleAutosave;

    document.getElementById('btnPinNote').onclick = async () => {
      if (!state.activeNote) return;
      const next = state.activeNote.status === 'fijada' ? 'activa' : 'fijada';
      await window.notasAPI.updateNote(state.activeNote.id, { status: next });
      await openNoteById(state.activeNote.id);
    };

    document.getElementById('btnArchiveNote').onclick = async () => {
      if (!state.activeNote) return;
      const next = state.activeNote.status === 'archivada' ? 'activa' : 'archivada';
      await window.notasAPI.updateNote(state.activeNote.id, { status: next });
      await openNoteById(state.activeNote.id);
    };

    document.getElementById('btnTrashNote').onclick = async () => {
      if (!state.activeNote) return;
      if (state.activeNote.status === 'papelera') {
        if (await window.UI.confirm('¿Eliminar esta nota de forma permanente?')) {
          await window.notasAPI.deleteNote(state.activeNote.id);
          state.activeNote = null;
          document.getElementById('activeEditorContainer').classList.add('hidden');
          document.getElementById('emptyEditorState').classList.remove('hidden');
          await refreshNotesList();
        }
      } else {
        await window.notasAPI.updateNote(state.activeNote.id, { status: 'papelera' });
        state.activeNote = null;
        document.getElementById('activeEditorContainer').classList.add('hidden');
        document.getElementById('emptyEditorState').classList.remove('hidden');
        await refreshNotesList();
      }
    };

    // Export buttons
    document.getElementById('btnExportMd').onclick = () => {
      if (!state.activeNote) return;
      window.notasAPI.exportMarkdown(state.activeNote.title, buildNoteMarkdown());
    };
    document.getElementById('btnExportPdf').onclick = () => {
      if (!state.activeNote) return;
      window.notasAPI.exportPdf(state.activeNote.title, buildNoteHtmlForPdf());
    };

    // Add tag inline
    document.getElementById('newTagInput').onkeydown = async (e) => {
      if (e.key !== 'Enter' || !state.activeNote) return;
      const val = e.target.value.trim();
      if (!val) return;
      state.activeNote.tags = await window.notasAPI.addTagToNote(
        state.activeNote.id,
        val,
        state.theme.accentColor || '#2563eb'
      );
      e.target.value = '';
      renderActiveNoteTags();
      refreshTags();
      refreshNotesList();
    };

    // Add blocks
    document.getElementById('btnAddTextBlock').onclick = () => {
      if (!state.activeNote) return;
      state.activeBlocks.push({ id: 'txt_' + Date.now(), type: 'text', content: '' });
      renderEditorBlocks();
      scheduleAutosave();
    };

    document.getElementById('btnAddMermaidBlock').onclick = () => {
      if (!state.activeNote) return;
      state.activeBlocks.push({
        id: 'mmd_' + Date.now(),
        type: 'mermaid',
        code: 'flowchart TD\n  A[Inicio] --> B{Decisión}\n  B -->|Sí| C[Completado]\n  B -->|No| D[Revisar]',
        viewMode: 'both'
      });
      renderEditorBlocks();
      scheduleAutosave();
    };

    document.getElementById('btnAddCanvasBlock').onclick = () => {
      if (!state.activeNote) return;
      state.activeBlocks.push({ id: 'cvs_' + Date.now(), type: 'canvas', elements: [] });
      renderEditorBlocks();
      scheduleAutosave();
    };

    document.getElementById('btnAddImageBlock').onclick = async () => {
      if (!state.activeNote) return;
      const saved = await window.notasAPI.pickImage(state.activeNote.id);
      if (!saved) return;
      state.activeBlocks.push({
        id: 'img_' + Date.now(),
        type: 'image',
        file_path: saved.file_path,
        width: 440,
        caption: ''
      });
      renderEditorBlocks();
      scheduleAutosave();
    };

    // Drag & Drop images into editor
    const editorPane = document.getElementById('editorPane');
    editorPane.addEventListener('dragover', (e) => e.preventDefault());
    // Pegar imágenes en cualquier parte de la hoja (si no hay bloque de texto enfocado)
    editorPane.addEventListener('paste', (e) => {
      if (!state.activeNote || e.target.closest('textarea')) return;
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
      if (!item) return;
      e.preventDefault();
      const reader = new FileReader();
      reader.onload = async () => {
        const saved = await window.notasAPI.saveImageDataUrl(state.activeNote.id, reader.result, item.type);
        state.activeBlocks.push({ id: 'img_' + Date.now(), type: 'image', file_path: saved.file_path, width: 440, caption: '' });
        renderEditorBlocks();
        scheduleAutosave();
      };
      reader.readAsDataURL(item.getAsFile());
    });
    editorPane.addEventListener('drop', (e) => {
      e.preventDefault();
      if (!state.activeNote) return;
      const file = e.dataTransfer?.files?.[0];
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const saved = await window.notasAPI.saveImageDataUrl(state.activeNote.id, reader.result, file.type);
        state.activeBlocks.push({
          id: 'img_' + Date.now(),
          type: 'image',
          file_path: saved.file_path,
          width: 440,
          caption: file.name
        });
        renderEditorBlocks();
        scheduleAutosave();
      };
      reader.readAsDataURL(file);
    });

    // Nuevos bloques: un TODO, un recordatorio o un enlace por elemento
    async function addDbBlock(block) {
      state.activeBlocks.push(block);
      renderEditorBlocks();
      scheduleAutosave();
    }

    document.getElementById('btnAddTodoBlock').onclick = async () => {
      if (!state.activeNote) return;
      const t = await window.notasAPI.createTodo({ note_id: state.activeNote.id, text: '', priority: 'media' });
      (state.activeNote.todos = state.activeNote.todos || []).push(t);
      addDbBlock({ id: 'todo_' + Date.now(), type: 'todo', todo_id: t.id, text: '' });
    };

    document.getElementById('btnAddReminderBlock').onclick = async () => {
      if (!state.activeNote) return;
      const when = new Date(Date.now() + 3600000).toISOString();
      const r = await window.notasAPI.createReminder({
        note_id: state.activeNote.id,
        title: 'Recordatorio',
        remind_at: when,
        recurrence: 'ninguna'
      });
      (state.activeNote.reminders = state.activeNote.reminders || []).push(r);
      addDbBlock({ id: 'rem_' + Date.now(), type: 'reminder', reminder_id: r.id, label: 'Recordatorio' });
    };

    document.getElementById('btnAddTableBlock').onclick = () => {
      if (!state.activeNote) return;
      addDbBlock({
        id: 'tbl_' + Date.now(),
        type: 'table',
        header: true,
        rows: [['Columna 1', 'Columna 2', 'Columna 3'], ['', '', ''], ['', '', '']]
      });
    };

    document.getElementById('btnAddIndicatorBlock').onclick = async () => {
      if (!state.activeNote) return;
      const defs = await window.notasAPI.listIndicatorDefs();
      state.indicatorDefs = defs;
      if (!defs.length) {
        if (await window.UI.confirm('Aún no hay indicadores configurados. ¿Ir a configurarlos ahora?')) switchView('indicators');
        return;
      }
      const id = await window.UI.choose('Tipo de indicador', defs.map((d) => ({ value: d.id, label: d.name })));
      if (!id) return;
      const entry = await window.notasAPI.createIndicatorEntry({ indicator_id: id, note_id: state.activeNote.id });
      (state.activeNote.indicators = state.activeNote.indicators || []).push(entry);
      addDbBlock({ id: 'ind_' + Date.now(), type: 'indicator', entry_id: entry.id, indicator_id: id, summary: '' });
    };

    document.getElementById('btnAddLinkBlock').onclick = () => {
      if (!state.activeNote) return;
      addDbBlock({ id: 'lnk_' + Date.now(), type: 'link', title: '', target: '', editing: true });
    };

    // Search controls
    const searchInput = document.getElementById('globalSearchInput');
    let searchTimer = null;
    searchInput.oninput = () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(runUniversalSearch, 180);
    };

    document.getElementById('modeAndBtn').onclick = () => {
      state.searchMode = 'AND';
      document.getElementById('modeAndBtn').classList.add('active');
      document.getElementById('modeOrBtn').classList.remove('active');
      runUniversalSearch();
    };

    document.getElementById('modeOrBtn').onclick = () => {
      state.searchMode = 'OR';
      document.getElementById('modeOrBtn').classList.add('active');
      document.getElementById('modeAndBtn').classList.remove('active');
      runUniversalSearch();
    };

    document.getElementById('btnToggleSearchFilters').onclick = () => {
      document.getElementById('searchFiltersBar').classList.toggle('hidden');
    };

    document.getElementById('btnApplySearchFilters').onclick = runUniversalSearch;

    const closeSearch = () => {
      searchInput.value = '';
      document.getElementById('searchFilterFolder').value = '';
      document.getElementById('searchFilterTag').value = '';
      document.getElementById('searchFilterFrom').value = '';
      document.getElementById('searchFilterTo').value = '';
      document.getElementById('searchResultsOverlay').classList.add('hidden');
      document.getElementById('btnClearSearch').classList.add('hidden');
    };
    document.getElementById('btnClearSearch').onclick = closeSearch;
    document.getElementById('btnCloseSearchResults').onclick = closeSearch;

    // Global TODOs & Graph filter listeners
    ['todosFilterStatus', 'todosFilterFolder', 'todosFilterTag'].forEach((id) => {
      document.getElementById(id).onchange = () => window.GlobalViews.renderTodosView(openNoteById);
    });
    document.getElementById('btnRefreshReminders').onclick = () =>
      window.GlobalViews.renderRemindersView(openNoteById);

    ['graphFilterFolder', 'graphFilterTag', 'graphShowTagNodes', 'graphShowSharedTags'].forEach((id) => {
      document.getElementById(id).onchange = refreshGraph;
    });
    document.getElementById('btnResetGraphZoom').onclick = () => window.RelationGraph.resetView();

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        createAndOpenNewNote();
      } else if (e.key === 'Escape') {
        document.getElementById('wikiLinkPopup').classList.add('hidden');
        if (!document.getElementById('searchResultsOverlay').classList.contains('hidden')) {
          closeSearch();
        }
      }
    });

    // Main process notifications
    window.notasAPI.onOpenNoteFromNotification((noteId) => openNoteById(noteId));
    window.notasAPI.onRemindersUpdated(() => {
      if (state.currentView === 'reminders') window.GlobalViews.renderRemindersView(openNoteById);
      if (state.activeNote) openNoteById(state.activeNote.id);
    });
  }

  // ==================== BOOTSTRAP ====================
  async function init() {
    window.AppIcons.hydrate(document);
    state.theme = await window.notasAPI.getTheme();
    window.GlobalViews.applyThemeToDOM(state.theme);
    window.RelationGraph.init(document.getElementById('graphCanvas'), openNoteById);
    bindEvents();

    await refreshFolders();
    await refreshTags();
    await refreshNotesList();
    window.NoteEditor.initMermaidOffline();

    if (state.notes.length > 0) {
      await openNoteById(state.notes[0].id);
    }
  }

  init();
})();

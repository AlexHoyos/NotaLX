// Vistas Globales: TODOs, Recordatorios y Personalización de Colores + Respaldos
window.GlobalViews = (function () {
  const THEME_PRESETS = [
    {
      name: 'Claro Clásico',
      theme: {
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
      }
    },
    {
      name: 'Oscuro Nocturno',
      theme: {
        bgMain: '#0f172a',
        bgMenu: '#020617',
        textMenu: '#e2e8f0',
        bgSurface: '#1e293b',
        textPrimary: '#f8fafc',
        textSecondary: '#94a3b8',
        accentColor: '#3b82f6',
        borderColor: '#334155',
        tagBg: '#1e3a8a',
        tagText: '#bfdbfe',
        graphNode: '#60a5fa',
        graphEdge: '#64748b'
      }
    },
    {
      name: 'Sepia Cuaderno',
      theme: {
        bgMain: '#faf3e0',
        bgMenu: '#3e2723',
        textMenu: '#fff8e1',
        bgSurface: '#fffdf7',
        textPrimary: '#2c1e18',
        textSecondary: '#6d4c41',
        accentColor: '#b45309',
        borderColor: '#e6d5b8',
        tagBg: '#fef3c7',
        tagText: '#92400e',
        graphNode: '#d97706',
        graphEdge: '#a1887f'
      }
    },
    {
      name: 'Bosque Verde',
      theme: {
        bgMain: '#f0fdf4',
        bgMenu: '#064e3b',
        textMenu: '#ecfdf5',
        bgSurface: '#ffffff',
        textPrimary: '#064e3b',
        textSecondary: '#3f6212',
        accentColor: '#059669',
        borderColor: '#bbf7d0',
        tagBg: '#d1fae5',
        tagText: '#065f46',
        graphNode: '#10b981',
        graphEdge: '#6ee7b7'
      }
    }
  ];

  const COLOR_FIELDS = [
    { key: 'bgMain', css: '--bg-main', label: 'Fondo principal' },
    { key: 'bgMenu', css: '--bg-menu', label: 'Fondo de menú lateral' },
    { key: 'textMenu', css: '--text-menu', label: 'Texto del menú lateral' },
    { key: 'bgSurface', css: '--bg-surface', label: 'Fondo de tarjetas / editor' },
    { key: 'textPrimary', css: '--text-primary', label: 'Texto principal' },
    { key: 'textSecondary', css: '--text-secondary', label: 'Texto secundario' },
    { key: 'accentColor', css: '--accent-color', label: 'Color de acento / botones' },
    { key: 'borderColor', css: '--border-color', label: 'Color de bordes' },
    { key: 'tagBg', css: '--tag-bg', label: 'Fondo de tags por defecto' },
    { key: 'tagText', css: '--tag-text', label: 'Texto de tags por defecto' },
    { key: 'graphNode', css: '--graph-node', label: 'Nodos del grafo' },
    { key: 'graphEdge', css: '--graph-edge', label: 'Líneas del grafo' }
  ];

  function applyThemeToDOM(theme) {
    const root = document.documentElement;
    for (const f of COLOR_FIELDS) {
      if (theme[f.key]) root.style.setProperty(f.css, theme[f.key]);
    }
  }

  async function renderTodosView(openNoteFn) {
    const status = document.getElementById('todosFilterStatus').value;
    const folderId = document.getElementById('todosFilterFolder').value;
    const tagId = document.getElementById('todosFilterTag').value;
    const list = await window.notasAPI.listTodos({ status, folderId, tagId });
    const container = document.getElementById('globalTodosList');
    container.innerHTML = '';

    if (!list.length) {
      container.innerHTML = '<div class="muted">No hay tareas que coincidan con los filtros seleccionados.</div>';
      return;
    }

    for (const todo of list) {
      const row = document.createElement('div');
      row.className = 'module-row';

      const left = document.createElement('div');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '10px';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!todo.is_completed;
      cb.onchange = async () => {
        await window.notasAPI.updateTodo(todo.id, { is_completed: cb.checked });
        renderTodosView(openNoteFn);
      };

      const textWrap = document.createElement('div');
      const title = document.createElement('div');
      title.textContent = todo.text;
      if (todo.is_completed) {
        title.style.textDecoration = 'line-through';
        title.style.opacity = '0.6';
      }

      const meta = document.createElement('div');
      meta.className = 'muted';
      meta.appendChild(document.createTextNode(`Nota: ${todo.note_title}`));
      if (todo.folder_name) {
        meta.append(' · ', window.AppIcons.el('folder'), ` ${todo.folder_name}`);
      }
      if (todo.due_date) {
        meta.append(' · ', window.AppIcons.el('calendar'), ` ${todo.due_date}`);
      }

      textWrap.appendChild(title);
      textWrap.appendChild(meta);
      left.appendChild(cb);
      left.appendChild(textWrap);

      const right = document.createElement('div');
      right.style.display = 'flex';
      right.style.alignItems = 'center';
      right.style.gap = '8px';

      const prio = document.createElement('span');
      prio.className = `priority-badge prio-${todo.priority}`;
      prio.textContent = todo.priority;

      const openBtn = document.createElement('button');
      openBtn.className = 'btn-ghost btn-sm';
      openBtn.textContent = 'Abrir nota';
      openBtn.onclick = () => openNoteFn(todo.note_id);

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-ghost btn-sm danger-text';
      delBtn.textContent = '✕';
      delBtn.onclick = async () => {
        await window.notasAPI.deleteTodo(todo.id);
        renderTodosView(openNoteFn);
      };

      right.appendChild(prio);
      right.appendChild(openBtn);
      right.appendChild(delBtn);

      row.appendChild(left);
      row.appendChild(right);
      container.appendChild(row);
    }
  }

  async function renderRemindersView(openNoteFn) {
    const list = await window.notasAPI.listReminders({});
    const container = document.getElementById('globalRemindersContainer');
    container.innerHTML = '';

    const now = new Date();
    const overdue = [];
    const upcoming = [];
    const past = [];

    for (const r of list) {
      const dt = new Date(r.remind_at);
      if (r.is_triggered) past.push(r);
      else if (dt < now) overdue.push(r);
      else upcoming.push(r);
    }

    const groups = [
      { icon: 'alert', title: 'Vencidos', items: overdue },
      { icon: 'clock', title: 'Próximos', items: upcoming },
      { icon: 'todos', title: 'Notificados / Pasados', items: past }
    ];

    for (const g of groups) {
      const sec = document.createElement('div');
      sec.className = 'rem-group';
      const h3 = document.createElement('h3');
      h3.className = 'heading-with-icon';
      h3.append(window.AppIcons.el(g.icon), document.createTextNode(`${g.title} (${g.items.length})`));
      sec.appendChild(h3);

      if (!g.items.length) {
        const empty = document.createElement('div');
        empty.className = 'muted';
        empty.textContent = 'Sin recordatorios en esta sección.';
        sec.appendChild(empty);
      } else {
        const listEl = document.createElement('div');
        listEl.className = 'module-list';
        for (const r of g.items) {
          const row = document.createElement('div');
          row.className = 'module-row';

          const left = document.createElement('div');
          const title = document.createElement('div');
          title.style.fontWeight = '600';
          title.textContent = r.title;
          const meta = document.createElement('div');
          meta.className = 'muted';
          meta.append(
            window.AppIcons.el('calendar'),
            document.createTextNode(` ${new Date(r.remind_at).toLocaleString('es-MX')} · Repetición: ${r.recurrence} · Nota: ${r.note_title}`)
          );
          left.appendChild(title);
          left.appendChild(meta);

          const right = document.createElement('div');
          right.style.display = 'flex';
          right.style.gap = '6px';

          const snoozeBtn = document.createElement('button');
          snoozeBtn.className = 'btn-ghost btn-sm';
          snoozeBtn.textContent = '+1h Posponer';
          snoozeBtn.onclick = async () => {
            const next = new Date(Date.now() + 3600 * 1000).toISOString();
            await window.notasAPI.updateReminder(r.id, { remind_at: next, is_triggered: false });
            renderRemindersView(openNoteFn);
          };

          const openBtn = document.createElement('button');
          openBtn.className = 'btn-ghost btn-sm';
          openBtn.textContent = 'Abrir nota';
          openBtn.onclick = () => openNoteFn(r.note_id);

          const delBtn = document.createElement('button');
          delBtn.className = 'btn-ghost btn-sm danger-text';
          delBtn.textContent = '✕';
          delBtn.onclick = async () => {
            await window.notasAPI.deleteReminder(r.id);
            renderRemindersView(openNoteFn);
          };

          right.appendChild(snoozeBtn);
          right.appendChild(openBtn);
          right.appendChild(delBtn);

          row.appendChild(left);
          row.appendChild(right);
          listEl.appendChild(row);
        }
        sec.appendChild(listEl);
      }
      container.appendChild(sec);
    }
  }

  async function renderSettingsView(currentTheme, onThemeUpdated) {
    const presetsRow = document.getElementById('themePresetsRow');
    const grid = document.getElementById('colorPickersGrid');
    const tagManager = document.getElementById('tagColorsManager');

    let workingTheme = { ...currentTheme };

    presetsRow.innerHTML = '';
    for (const p of THEME_PRESETS) {
      const btn = document.createElement('button');
      btn.className = 'btn-ghost btn-sm';
      btn.textContent = p.name;
      btn.onclick = () => {
        workingTheme = { ...p.theme };
        applyThemeToDOM(workingTheme);
        renderPickers();
      };
      presetsRow.appendChild(btn);
    }

    function renderPickers() {
      grid.innerHTML = '';
      for (const f of COLOR_FIELDS) {
        const row = document.createElement('label');
        row.className = 'color-field';
        const span = document.createElement('span');
        span.textContent = f.label;
        const input = document.createElement('input');
        input.type = 'color';
        input.value = workingTheme[f.key] || '#000000';
        input.oninput = () => {
          workingTheme[f.key] = input.value;
          applyThemeToDOM(workingTheme);
        };
        row.appendChild(span);
        row.appendChild(input);
        grid.appendChild(row);
      }
    }

    renderPickers();

    document.getElementById('btnSaveTheme').onclick = async () => {
      const saved = await window.notasAPI.saveTheme(workingTheme);
      applyThemeToDOM(saved);
      onThemeUpdated(saved);
      document.getElementById('autosaveStatus').textContent = 'Colores guardados';
    };

    document.getElementById('btnResetTheme').onclick = async () => {
      const reset = await window.notasAPI.resetTheme();
      workingTheme = { ...reset };
      applyThemeToDOM(reset);
      renderPickers();
      onThemeUpdated(reset);
    };

    // Individual tag colors
    const tags = await window.notasAPI.listTags();
    tagManager.innerHTML = '';
    if (!tags.length) {
      tagManager.innerHTML = '<div class="muted">Aún no hay tags creados en tus notas.</div>';
    } else {
      for (const t of tags) {
        const row = document.createElement('div');
        row.className = 'color-field';
        const label = document.createElement('span');
        label.textContent = `#${t.name} (${t.note_count})`;
        const input = document.createElement('input');
        input.type = 'color';
        input.value = t.color || '#2563eb';
        input.onchange = async () => {
          await window.notasAPI.updateTagColor(t.id, input.value);
          onThemeUpdated(workingTheme);
        };
        row.appendChild(label);
        row.appendChild(input);
        tagManager.appendChild(row);
      }
    }

    document.getElementById('btnExportBackup').onclick = async () => {
      const statusEl = document.getElementById('backupStatusMsg');
      statusEl.textContent = 'Exportando respaldo...';
      const res = await window.notasAPI.exportBackup();
      if (res.canceled) {
        statusEl.textContent = 'Respaldo cancelado.';
      } else {
        statusEl.textContent = `Respaldo creado en: ${res.destDir}`;
      }
    };
  }

  return {
    applyThemeToDOM,
    renderTodosView,
    renderRemindersView,
    renderSettingsView
  };
})();

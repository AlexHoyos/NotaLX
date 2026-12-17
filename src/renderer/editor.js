// Editor de bloques de NotaLX: Texto (+ [[links]] y URLs), Mermaid offline, Lienzo Vectorial e Imágenes
window.NoteEditor = (function () {
  let mermaidReady = false;
  let mermaidCounter = 0;

  async function initMermaidOffline() {
    if (mermaidReady) return;
    try {
      const mermaidUrl = await window.notasAPI.getMermaidPath();
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = mermaidUrl;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
      if (window.mermaid) {
        window.mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'loose',
          theme: 'default'
        });
        mermaidReady = true;
      }
    } catch (err) {
      console.error('No se pudo cargar Mermaid local:', err);
    }
  }

  function extractLinksFromText(text) {
    const internal = [];
    const external = [];
    const wikiRe = /\[\[([^\]]+)\]\]/g;
    let m;
    while ((m = wikiRe.exec(text || '')) !== null) {
      const t = m[1].trim();
      if (t && !internal.includes(t)) internal.push(t);
    }
    const urlRe = /https?:\/\/[^\s)>"']+/gi;
    while ((m = urlRe.exec(text || '')) !== null) {
      if (!external.includes(m[0])) external.push(m[0]);
    }
    return { internal, external };
  }

  function createBlockWrapper(block, index, total, callbacks) {
    const wrap = document.createElement('div');
    wrap.className = 'editor-block';

    const header = document.createElement('div');
    header.className = 'block-header';

    const labels = {
      text: '¶ Bloque de Texto',
      mermaid: '◇ Diagrama Mermaid (Offline)',
      canvas: '✏️ Lienzo Vectorial',
      image: '🖼️ Imagen'
    };

    const titleSpan = document.createElement('span');
    titleSpan.textContent = labels[block.type] || 'Bloque';

    const controls = document.createElement('div');
    controls.className = 'block-controls';

    if (index > 0) {
      const upBtn = document.createElement('button');
      upBtn.className = 'btn-ghost btn-sm';
      upBtn.textContent = '↑';
      upBtn.title = 'Subir bloque';
      upBtn.onclick = () => callbacks.onMove(index, -1);
      controls.appendChild(upBtn);
    }
    if (index < total - 1) {
      const downBtn = document.createElement('button');
      downBtn.className = 'btn-ghost btn-sm';
      downBtn.textContent = '↓';
      downBtn.title = 'Bajar bloque';
      downBtn.onclick = () => callbacks.onMove(index, 1);
      controls.appendChild(downBtn);
    }

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-ghost btn-sm danger-text';
    delBtn.textContent = '✕';
    delBtn.title = 'Eliminar bloque';
    delBtn.onclick = () => callbacks.onDelete(index);
    controls.appendChild(delBtn);

    header.appendChild(titleSpan);
    header.appendChild(controls);
    wrap.appendChild(header);

    return { wrap, controls };
  }

  async function renderMermaidBlock(wrap, controls, block, onChange) {
    await initMermaidOffline();
    if (!block.viewMode) block.viewMode = 'both';
    let lastValidSvg = '';

    // Mode toggle buttons
    const modes = [
      { id: 'code', label: 'Código' },
      { id: 'both', label: 'Ambos' },
      { id: 'diagram', label: 'Diagrama' }
    ];
    for (const m of modes) {
      const b = document.createElement('button');
      b.className = 'btn-ghost btn-sm' + (block.viewMode === m.id ? ' canvas-tool-btn active' : '');
      b.textContent = m.label;
      b.onclick = () => {
        block.viewMode = m.id;
        applyViewMode();
        onChange();
      };
      controls.prepend(b);
    }

    const split = document.createElement('div');
    split.className = 'mermaid-split';

    const textarea = document.createElement('textarea');
    textarea.className = 'mermaid-code';
    textarea.value = block.code || 'flowchart TD\n  A[Inicio] --> B[Proceso]';

    const preview = document.createElement('div');
    preview.className = 'mermaid-preview';

    const errBanner = document.createElement('div');
    errBanner.className = 'mermaid-error hidden';

    const actionsRow = document.createElement('div');
    actionsRow.className = 'block-controls';

    const copyCodeBtn = document.createElement('button');
    copyCodeBtn.className = 'btn-ghost btn-sm';
    copyCodeBtn.textContent = 'Copiar código';
    copyCodeBtn.onclick = () => navigator.clipboard.writeText(textarea.value);

    const copySvgBtn = document.createElement('button');
    copySvgBtn.className = 'btn-ghost btn-sm';
    copySvgBtn.textContent = 'Copiar SVG';
    copySvgBtn.onclick = () => {
      if (lastValidSvg) navigator.clipboard.writeText(lastValidSvg);
    };

    const exportPngBtn = document.createElement('button');
    exportPngBtn.className = 'btn-ghost btn-sm';
    exportPngBtn.textContent = 'Descargar PNG';
    exportPngBtn.onclick = () => {
      const svgEl = preview.querySelector('svg');
      if (!svgEl) return;
      const svgData = new XMLSerializer().serializeToString(svgEl);
      const img = new Image();
      const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = (svgEl.viewBox?.baseVal?.width || svgEl.clientWidth || 600) * 2;
        canvas.height = (svgEl.viewBox?.baseVal?.height || svgEl.clientHeight || 400) * 2;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        const a = document.createElement('a');
        a.download = 'diagrama-notalx.png';
        a.href = canvas.toDataURL('image/png');
        a.click();
      };
      img.src = url;
    };

    actionsRow.appendChild(copyCodeBtn);
    actionsRow.appendChild(copySvgBtn);
    actionsRow.appendChild(exportPngBtn);

    function applyViewMode() {
      split.className = `mermaid-split mode-${block.viewMode}`;
      textarea.classList.toggle('hidden', block.viewMode === 'diagram');
      preview.classList.toggle('hidden', block.viewMode === 'code');
    }

    let renderTimer = null;
    async function doRender() {
      if (!window.mermaid) {
        errBanner.textContent = 'Mermaid no está disponible todavía.';
        errBanner.classList.remove('hidden');
        return;
      }
      try {
        mermaidCounter += 1;
        const { svg } = await window.mermaid.render(`mmd_${block.id}_${mermaidCounter}`, textarea.value);
        lastValidSvg = svg;
        preview.innerHTML = svg;
        errBanner.classList.add('hidden');
      } catch (e) {
        errBanner.textContent = 'Aviso de sintaxis Mermaid (se conserva el último diagrama válido): ' + (e.message || e);
        errBanner.classList.remove('hidden');
        if (lastValidSvg) preview.innerHTML = lastValidSvg;
      }
    }

    textarea.addEventListener('input', () => {
      block.code = textarea.value;
      onChange();
      clearTimeout(renderTimer);
      renderTimer = setTimeout(doRender, 300);
    });

    split.appendChild(textarea);
    split.appendChild(preview);
    wrap.appendChild(split);
    wrap.appendChild(errBanner);
    wrap.appendChild(actionsRow);

    applyViewMode();
    doRender();
  }

  function renderTextBlock(wrap, block, callbacks, fixed) {
    const textarea = document.createElement('textarea');
    textarea.className = 'block-textarea';
    textarea.placeholder = 'Escribe aquí... Usa [[Título]] para enlazar notas o pega una URL https://...';
    textarea.value = block.content || '';

    const linksBar = document.createElement('div');
    linksBar.className = 'detected-links-bar hidden';

    function refreshLinksBar() {
      const { internal, external } = extractLinksFromText(textarea.value);
      linksBar.innerHTML = '';
      if (!internal.length && !external.length) {
        linksBar.classList.add('hidden');
        return;
      }
      linksBar.classList.remove('hidden');
      for (const title of internal) {
        const chip = document.createElement('button');
        chip.className = 'link-chip inline-icon-btn';
        chip.append(window.AppIcons.el('link'), document.createTextNode(`[[${title}]]`));
        chip.onclick = () => callbacks.onOpenInternalLink(title);
        linksBar.appendChild(chip);
      }
      for (const url of external) {
        const chip = document.createElement('button');
        chip.className = 'link-chip inline-icon-btn';
        chip.append(window.AppIcons.el('globe'), document.createTextNode(url.length > 42 ? url.slice(0, 42) + '...' : url));
        chip.onclick = () => window.notasAPI.openExternal(url);
        linksBar.appendChild(chip);
      }
    }

    function autoResize() {
      if (fixed) return;
      textarea.style.height = 'auto';
      textarea.style.height = Math.max(110, textarea.scrollHeight) + 'px';
    }

    textarea.addEventListener('input', () => {
      block.content = textarea.value;
      autoResize();
      refreshLinksBar();
      callbacks.onChange();
      callbacks.onCheckWikiAutocomplete(textarea);
    });

    // Permitir pegar imágenes directamente desde el portapapeles
    textarea.addEventListener('paste', async (evt) => {
      const items = evt.clipboardData?.items || [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          evt.preventDefault();
          const file = item.getAsFile();
          const reader = new FileReader();
          reader.onload = () => callbacks.onPasteImage(reader.result, item.type);
          reader.readAsDataURL(file);
          return;
        }
      }
    });

    wrap.appendChild(textarea);
    wrap.appendChild(linksBar);
    setTimeout(autoResize, 0);
    refreshLinksBar();
  }

  function renderImageBlock(wrap, block, onChange) {
    const box = document.createElement('div');
    box.className = 'image-block-wrap';

    const img = document.createElement('img');
    img.style.width = (block.width || 420) + 'px';

    if (block.file_path) {
      window.notasAPI.resolveAttachmentUrl(block.file_path).then((url) => {
        img.src = url;
      });
    }

    const controlsRow = document.createElement('div');
    controlsRow.className = 'inline-form';
    controlsRow.style.width = '100%';

    const sizeLabel = document.createElement('span');
    sizeLabel.className = 'muted';
    sizeLabel.textContent = 'Tamaño:';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = 120;
    slider.max = 860;
    slider.value = block.width || 420;
    slider.oninput = () => {
      block.width = Number(slider.value);
      img.style.width = block.width + 'px';
      onChange();
    };

    const captionInput = document.createElement('input');
    captionInput.type = 'text';
    captionInput.placeholder = 'Pie de imagen (indexable en búsqueda)...';
    captionInput.value = block.caption || '';
    captionInput.oninput = () => {
      block.caption = captionInput.value;
      onChange();
    };

    controlsRow.appendChild(sizeLabel);
    controlsRow.appendChild(slider);
    controlsRow.appendChild(captionInput);

    box.appendChild(img);
    box.appendChild(controlsRow);
    wrap.appendChild(box);
  }

  // ===== Imágenes flotantes (lienzo libre tipo hoja de Word) =====
  // Cada imagen guarda x, y, w, h (px) respecto a la hoja y puede moverse/redimensionarse libremente.
  const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const MIN_SIZE = 30;

  const DEFAULTS = {
    image: { w: 420, h: null },
    mermaid: { w: 480, h: null },
    text: { w: 460, h: 140 },
    canvas: { w: 600, h: 380 },
    todo: { w: 460, h: 44 },
    reminder: { w: 500, h: 44 },
    link: { w: 320, h: 44 },
    table: { w: 460, h: null },
    indicator: { w: 560, h: 74 }
  };

  // Asigna posición/tamaño a elementos sin geometría (colocados debajo de lo existente)
  function ensureGeometry(block, blocks) {
    const d = DEFAULTS[block.type] || DEFAULTS.text;
    if (typeof block.w !== 'number') block.w = block.type === 'image' && block.width ? block.width : d.w;
    if (typeof block.h !== 'number' && d.h) block.h = d.h;
    if (typeof block.x !== 'number' || typeof block.y !== 'number') {
      let bottom = 0;
      for (const b of blocks) {
        if (b === block || typeof b.y !== 'number') continue;
        bottom = Math.max(bottom, b.y + (b.h || Math.round((b.w || 400) * 0.66)));
      }
      block.x = 24;
      block.y = bottom ? bottom + 16 : 24;
    }
  }

  function updatePageHeight(container, layer, blocks) {
    let maxBottom = 0;
    for (const b of blocks) {
      if (typeof b.y === 'number') maxBottom = Math.max(maxBottom, b.y + (b.h || 200));
    }
    container.style.minHeight = Math.max(600, maxBottom + 40) + 'px';
  }

  // Contenido de un diagrama Mermaid flotante: solo el diagrama; clic => editor de código
  function setupMermaidContent(item, block, callbacks, applyGeometry) {
    const view = document.createElement('div');
    view.className = 'free-mermaid';
    item.appendChild(view);

    const pop = document.createElement('div');
    pop.className = 'free-popover';
    for (const ev of ['pointerdown', 'keydown', 'dblclick']) pop.addEventListener(ev, (e) => e.stopPropagation());
    const ta = document.createElement('textarea');
    ta.className = 'mermaid-code';
    ta.value = block.code || '';
    const err = document.createElement('div');
    err.className = 'mermaid-error hidden';
    const row = document.createElement('div');
    row.className = 'block-controls';
    const mk = (label, fn) => {
      const b = document.createElement('button');
      b.className = 'btn-ghost btn-sm';
      b.textContent = label;
      b.onclick = fn;
      row.appendChild(b);
    };
    let lastSvg = '';
    mk('Listo', () => item.classList.remove('editing'));
    mk('Copiar código', () => navigator.clipboard.writeText(ta.value));
    mk('Copiar SVG', () => { if (lastSvg) navigator.clipboard.writeText(lastSvg); });
    mk('Descargar PNG', () => {
      const svgEl = view.querySelector('svg');
      if (!svgEl) return;
      const vb = svgEl.viewBox && svgEl.viewBox.baseVal;
      const w = (vb && vb.width) || 600, h = (vb && vb.height) || 400;
      const clone = svgEl.cloneNode(true);
      clone.setAttribute('width', w);
      clone.setAttribute('height', h);
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' }));
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas');
        c.width = w * 2; c.height = h * 2;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        const a = document.createElement('a');
        a.download = 'diagrama-notalx.png';
        a.href = c.toDataURL('image/png');
        a.click();
      };
      im.src = url;
    });
    pop.appendChild(ta);
    pop.appendChild(err);
    pop.appendChild(row);
    item.appendChild(pop);

    let counter = 0;
    async function doRender() {
      await initMermaidOffline();
      if (!window.mermaid) {
        err.textContent = 'Mermaid no está disponible todavía.';
        err.classList.remove('hidden');
        return;
      }
      try {
        mermaidCounter += 1; counter += 1;
        const { svg } = await window.mermaid.render(`mmd_${block.id}_${mermaidCounter}`, ta.value);
        lastSvg = svg;
        view.innerHTML = svg;
        const svgEl = view.querySelector('svg');
        if (svgEl) {
          const vb = svgEl.viewBox && svgEl.viewBox.baseVal;
          if (typeof block.h !== 'number' && vb && vb.width) {
            block.h = Math.round(block.w * (vb.height / vb.width));
            applyGeometry();
            callbacks.onChange();
          }
          svgEl.removeAttribute('height');
          svgEl.style.maxWidth = 'none';
          svgEl.style.width = '100%';
          svgEl.style.height = '100%';
        }
        err.classList.add('hidden');
      } catch (e) {
        err.textContent = 'Aviso de sintaxis Mermaid (se conserva el último diagrama válido): ' + (e.message || e);
        err.classList.remove('hidden');
        if (lastSvg) view.innerHTML = lastSvg;
        document.querySelectorAll('[id^="dmmd_"]').forEach((n) => n.remove());
      }
    }
    let timer = null;
    ta.addEventListener('input', () => {
      block.code = ta.value;
      callbacks.onChange();
      clearTimeout(timer);
      timer = setTimeout(doRender, 300);
    });
    doRender();
    return { openEditor: () => { item.classList.add('editing'); ta.focus(); } };
  }

  // ===== Bloques TODO / Recordatorio / Enlace (un elemento por bloque) =====
  function mkEl(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function toLocalInput(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function debounce(fn, ms) {
    let t = null;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }

  function renderTableBlock(body, block, callbacks) {
    if (!Array.isArray(block.rows) || !block.rows.length) block.rows = [['', '', ''], ['', '', ''], ['', '', '']];
    if (typeof block.header !== 'boolean') block.header = true;
    let cur = { r: block.rows.length - 1, c: block.rows[0].length - 1 };

    const bar = mkEl('div', 'table-toolbar');
    const wrap = mkEl('div', 'table-wrap');
    body.append(bar, wrap);

    const cols = () => block.rows[0].length;
    const btn = (label, title, fn) => {
      const b = mkEl('button', 'btn-ghost btn-sm', label);
      b.title = title;
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => { fn(); paint(); callbacks.onChange(); };
      bar.appendChild(b);
    };
    btn('+ Fila', 'Agregar fila debajo de la celda activa', () => {
      block.rows.splice(cur.r + 1, 0, new Array(cols()).fill(''));
      cur.r += 1;
    });
    btn('+ Col', 'Agregar columna a la derecha de la celda activa', () => {
      block.rows.forEach((row) => row.splice(cur.c + 1, 0, ''));
      cur.c += 1;
    });
    btn('− Fila', 'Eliminar fila de la celda activa', () => {
      if (block.rows.length <= 1) return;
      block.rows.splice(cur.r, 1);
      cur.r = Math.min(cur.r, block.rows.length - 1);
    });
    btn('− Col', 'Eliminar columna de la celda activa', () => {
      if (cols() <= 1) return;
      block.rows.forEach((row) => row.splice(cur.c, 1));
      cur.c = Math.min(cur.c, cols() - 1);
    });
    const hl = mkEl('label', 'table-header-toggle');
    const hcb = document.createElement('input');
    hcb.type = 'checkbox';
    hcb.checked = block.header;
    hcb.onchange = () => { block.header = hcb.checked; paint(); callbacks.onChange(); };
    hl.append(hcb, document.createTextNode(' Encabezado'));
    bar.appendChild(hl);

    function paint() {
      wrap.innerHTML = '';
      const table = mkEl('table', 'note-table');
      block.rows.forEach((row, r) => {
        const tr = document.createElement('tr');
        row.forEach((val, c) => {
          const td = document.createElement(block.header && r === 0 ? 'th' : 'td');
          td.contentEditable = 'true';
          td.spellcheck = false;
          td.textContent = val;
          td.addEventListener('focus', () => { cur = { r, c }; });
          td.addEventListener('input', () => { block.rows[r][c] = td.textContent; callbacks.onChange(); });
          td.addEventListener('paste', (e) => {
            e.preventDefault();
            const text = (e.clipboardData || window.clipboardData).getData('text/plain');
            document.execCommand('insertText', false, text.replace(/[\r\n]+/g, ' '));
          });
          td.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') { e.preventDefault(); const nx = table.rows[r + 1]; if (nx) nx.cells[c].focus(); }
            if (e.key === 'Tab') {
              e.preventDefault();
              const cells = [...table.querySelectorAll('th,td')];
              const idx = cells.indexOf(td) + (e.shiftKey ? -1 : 1);
              if (idx >= cells.length) {
                block.rows.push(new Array(cols()).fill(''));
                cur = { r: block.rows.length - 1, c: 0 };
                paint();
                callbacks.onChange();
                table.parentNode && wrap.querySelector('table').rows[cur.r].cells[0].focus();
              } else if (cells[idx]) {
                cells[idx].focus();
              }
            }
          });
          tr.appendChild(td);
        });
        table.appendChild(tr);
      });
      wrap.appendChild(table);
    }
    paint();
  }

  // Un registro de indicador: un valor por campo; el campo delimitador es obligatorio
  function renderIndicatorBlock(body, block, callbacks) {
    const note = callbacks.getNote ? callbacks.getNote() : null;
    const entry = ((note && note.indicators) || []).find((x) => x.id === block.entry_id);
    const def = (callbacks.getIndicatorDefs ? callbacks.getIndicatorDefs() : []).find((d) => d.id === block.indicator_id);
    const box = mkEl('div', 'free-row ind-block');
    body.appendChild(box);
    if (!entry || !def) {
      box.append(window.AppIcons.el('indicators'), document.createTextNode(' Indicador no disponible (fue eliminado).'));
      return;
    }
    const indTitle = mkEl('div', 'ind-title');
    indTitle.append(window.AppIcons.el('indicators'), document.createTextNode(def.name));
    box.appendChild(indTitle);
    const fieldsRow = mkEl('div', 'ind-block-fields');
    box.appendChild(fieldsRow);
    const save = debounce((patch) => window.notasAPI.updateIndicatorEntry(entry.id, patch), 300);
    const summarize = () => {
      block.summary = def.name + ': ' + def.fields.map((f) => entry.values[f.key]).filter((v) => v !== undefined && v !== '').join(' | ');
    };
    for (const f of def.fields) {
      const isDelim = f.key === def.delimiter_key;
      const wrap = mkEl('label', 'ind-field' + (isDelim ? ' delim' : ''));
      wrap.appendChild(mkEl('span', 'ind-field-label', (isDelim ? '◆ ' : '') + f.label));
      const inp = mkEl('input', 'free-input ind-input');
      inp.type = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text';
      if (f.type === 'number') inp.step = 'any';
      inp.value = entry.values[f.key] !== undefined ? entry.values[f.key] : '';
      const mark = () => { if (isDelim) inp.classList.toggle('missing', inp.value.trim() === ''); };
      mark();
      inp.oninput = () => {
        entry.values[f.key] = inp.value;
        mark();
        summarize();
        save({ [f.key]: inp.value });
        callbacks.onChange();
      };
      inp.addEventListener('keydown', (e) => e.stopPropagation());
      wrap.appendChild(inp);
      fieldsRow.appendChild(wrap);
    }
    summarize();
  }

  function renderRecordBlock(body, block, callbacks) {
    if (block.type === 'table') return renderTableBlock(body, block, callbacks);
    if (block.type === 'indicator') return renderIndicatorBlock(body, block, callbacks);
    const row = mkEl('div', 'free-row');
    body.appendChild(row);
    const note = callbacks.getNote ? callbacks.getNote() : null;

    if (block.type === 'todo') {
      const t = ((note && note.todos) || []).find((x) => x.id === block.todo_id);
      if (!t) return;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'free-check';
      cb.checked = !!t.is_completed;
      const txt = mkEl('input', 'free-input');
      txt.type = 'text';
      txt.placeholder = 'Tarea...';
      txt.value = t.text || '';
      const due = mkEl('input', 'free-input free-small');
      due.type = 'date';
      due.title = 'Fecha límite';
      due.value = t.due_date || '';
      const pr = mkEl('select', 'free-input free-small');
      pr.title = 'Prioridad';
      for (const v of ['alta', 'media', 'baja']) {
        const o = mkEl('option', '', v);
        o.value = v;
        pr.appendChild(o);
      }
      pr.value = t.priority || 'media';
      const save = debounce((patch) => window.notasAPI.updateTodo(t.id, patch), 300);
      const paint = () => txt.classList.toggle('done', cb.checked);
      cb.onchange = () => { t.is_completed = cb.checked ? 1 : 0; paint(); window.notasAPI.updateTodo(t.id, { is_completed: cb.checked }); };
      txt.oninput = () => { t.text = txt.value; block.text = txt.value; save({ text: txt.value }); callbacks.onChange(); };
      due.onchange = () => { t.due_date = due.value || null; window.notasAPI.updateTodo(t.id, { due_date: due.value || null }); };
      pr.onchange = () => { t.priority = pr.value; window.notasAPI.updateTodo(t.id, { priority: pr.value }); };
      paint();
      row.append(cb, txt, due, pr);
    } else if (block.type === 'reminder') {
      const r = ((note && note.reminders) || []).find((x) => x.id === block.reminder_id);
      if (!r) return;
      const icon = mkEl('span', 'free-icon');
      icon.appendChild(window.AppIcons.el('reminders'));
      const title = mkEl('input', 'free-input');
      title.type = 'text';
      title.placeholder = 'Descripción de la alerta...';
      title.value = r.title || '';
      const when = mkEl('input', 'free-input free-small');
      when.type = 'datetime-local';
      when.value = toLocalInput(r.remind_at);
      const rec = mkEl('select', 'free-input free-small');
      for (const [v, l] of [['ninguna', 'Una vez'], ['diaria', 'Diaria'], ['semanal', 'Semanal'], ['mensual', 'Mensual']]) {
        const o = mkEl('option', '', l);
        o.value = v;
        rec.appendChild(o);
      }
      rec.value = r.recurrence || 'ninguna';
      const save = debounce((patch) => window.notasAPI.updateReminder(r.id, patch), 300);
      title.oninput = () => { r.title = title.value; block.label = title.value; save({ title: title.value }); callbacks.onChange(); };
      when.onchange = () => {
        if (!when.value) return;
        r.remind_at = new Date(when.value).toISOString();
        r.is_triggered = 0;
        window.notasAPI.updateReminder(r.id, { remind_at: r.remind_at, is_triggered: false });
      };
      rec.onchange = () => { r.recurrence = rec.value; window.notasAPI.updateReminder(r.id, { recurrence: rec.value }); };
      row.append(icon, title, when, rec);
    } else if (block.type === 'link') {
      const paint = () => {
        row.innerHTML = '';
        const target = (block.target || '').trim();
        const external = /^https?:\/\//i.test(target);
        const icon = mkEl('span', 'free-icon');
        icon.appendChild(window.AppIcons.el(!target ? 'link' : external ? 'globe' : 'file'));
        if (block.editing) {
          const title = mkEl('input', 'free-input');
          title.type = 'text';
          title.placeholder = 'Título del enlace';
          title.value = block.title || '';
          const tg = mkEl('input', 'free-input');
          tg.type = 'text';
          tg.placeholder = 'https://... o título de nota';
          tg.value = block.target || '';
          title.oninput = () => { block.title = title.value; callbacks.onChange(); };
          tg.oninput = () => { block.target = tg.value; callbacks.onChange(); };
          const ok = mkEl('button', 'btn-ghost btn-sm', 'Listo');
          ok.onclick = () => { block.editing = false; paint(); callbacks.onChange(); };
          row.append(icon, title, tg, ok);
        } else {
          const link = mkEl('button', 'free-link', block.title || target || 'Enlace sin título');
          link.title = target;
          link.onclick = () => {
            if (!target) return;
            if (external) window.notasAPI.openExternal(target);
            else callbacks.onOpenInternalLink(target);
          };
          const edit = mkEl('button', 'btn-ghost btn-sm', '✎');
          edit.title = 'Editar enlace';
          edit.onclick = () => { block.editing = true; paint(); };
          row.append(icon, link, edit);
        }
      };
      paint();
    }
  }

  function renderFloatingImage(container, layer, block, index, blocks, callbacks, selection, noteId) {
    const item = document.createElement('div');
    item.className = 'free-item';
    item.tabIndex = 0;

    const isMermaid = block.type === 'mermaid';
    const isBody = ['text', 'canvas', 'todo', 'reminder', 'link', 'table', 'indicator'].includes(block.type);
    let img = null;
    if (isBody) {
      item.classList.add('free-box');
      const grip = document.createElement('div');
      grip.className = 'free-grip';
      grip.title = 'Arrastrar para mover';
      item.appendChild(grip);
    }
    if (block.type === 'image') {
      img = document.createElement('img');
      img.draggable = false;
      img.alt = block.caption || 'Imagen';
      item.appendChild(img);
    }

    const delBtn = document.createElement('button');
    delBtn.className = 'free-item-del';
    delBtn.textContent = '✕';
    delBtn.title = 'Eliminar (Supr)';
    delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    delBtn.onclick = () => callbacks.onDelete(index);
    item.appendChild(delBtn);

    function applyGeometry() {
      item.style.left = block.x + 'px';
      item.style.top = block.y + 'px';
      item.style.width = block.w + 'px';
      item.style.height = (block.h || 'auto') + (block.h ? 'px' : '');
      updatePageHeight(container, layer, blocks);
    }

    let mermaidCtl = null;
    if (img) {
      img.onload = () => {
        if (typeof block.h !== 'number') {
          block.h = Math.round(block.w * (img.naturalHeight / img.naturalWidth || 0.66));
          applyGeometry();
          callbacks.onChange();
        }
      };
      if (block.file_path) {
        window.notasAPI.resolveAttachmentUrl(block.file_path).then((url) => { img.src = url; });
      }
    } else if (isMermaid) {
      mermaidCtl = setupMermaidContent(item, block, callbacks, applyGeometry);
    } else {
      const body = document.createElement('div');
      body.className = 'free-body';
      item.appendChild(body);
      if (block.type === 'text') {
        renderTextBlock(body, block, callbacks, true);
      } else if (block.type === 'canvas') {
        window.VectorCanvasBlock.mount(body, block, noteId, callbacks.onChange);
      } else {
        renderRecordBlock(body, block, callbacks);
      }
      item.addEventListener('focusin', () => { if (!item.classList.contains('selected')) select(); });
    }

    function select() {
      layer.querySelectorAll('.free-item.selected').forEach((n) => n.classList.remove('selected'));
      item.classList.add('selected');
      selection.id = block.id;
      item.style.zIndex = String(++selection.z);
    }
    if (selection.id === block.id) item.classList.add('selected');

    // Mover
    item.addEventListener('pointerdown', (e) => {
      if (e.target.classList.contains('free-handle') || e.button !== 0 || e.target.closest('.free-popover')) return;
      if (isBody && !e.target.classList.contains('free-grip')) { select(); return; }
      e.preventDefault();
      select();
      item.focus();
      const startX = e.clientX, startY = e.clientY, ox = block.x, oy = block.y;
      item.setPointerCapture(e.pointerId);
      let moved = false;
      const move = (ev) => {
        if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) > 3) moved = true;
        if (!moved) return;
        block.x = Math.max(0, Math.round(ox + ev.clientX - startX));
        block.y = Math.max(0, Math.round(oy + ev.clientY - startY));
        applyGeometry();
      };
      const up = () => {
        item.removeEventListener('pointermove', move);
        item.removeEventListener('pointerup', up);
        item.removeEventListener('pointercancel', up);
        if (moved) callbacks.onChange();
        else if (mermaidCtl) mermaidCtl.openEditor();
      };
      item.addEventListener('pointermove', move);
      item.addEventListener('pointerup', up);
      item.addEventListener('pointercancel', up);
    });

    // Redimensionar (esquinas conservan proporción; bordes estiran libremente)
    for (const dir of HANDLES) {
      const h = document.createElement('div');
      h.className = 'free-handle h-' + dir;
      h.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        select();
        const startX = e.clientX, startY = e.clientY;
        const o = { x: block.x, y: block.y, w: block.w, h: block.h || item.offsetHeight };
        const ratio = o.w / o.h;
        const corner = dir.length === 2;
        h.setPointerCapture(e.pointerId);
        const move = (ev) => {
          const dx = ev.clientX - startX, dy = ev.clientY - startY;
          let { x, y, w, h: hh } = o;
          if (dir.includes('e')) w = o.w + dx;
          if (dir.includes('w')) { w = o.w - dx; }
          if (dir.includes('s')) hh = o.h + dy;
          if (dir.includes('n')) { hh = o.h - dy; }
          if (corner && !ev.shiftKey) {
            // conservar proporción usando el eje de mayor cambio
            if (Math.abs(dx) / o.w >= Math.abs(dy) / o.h) hh = w / ratio; else w = hh * ratio;
          }
          w = Math.max(MIN_SIZE, w);
          hh = Math.max(MIN_SIZE, hh);
          if (dir.includes('w')) x = o.x + o.w - w;
          if (dir.includes('n')) y = o.y + o.h - hh;
          block.x = Math.max(0, Math.round(x));
          block.y = Math.max(0, Math.round(y));
          block.w = Math.round(w);
          block.h = Math.round(hh);
          applyGeometry();
        };
        const up = () => {
          h.removeEventListener('pointermove', move);
          h.removeEventListener('pointerup', up);
          h.removeEventListener('pointercancel', up);
          callbacks.onChange();
        };
        h.addEventListener('pointermove', move);
        h.addEventListener('pointerup', up);
        h.addEventListener('pointercancel', up);
      });
      item.appendChild(h);
    }

    item.addEventListener('keydown', (e) => {
      if (e.target !== item) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        callbacks.onDelete(index);
      } else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') block.x = Math.max(0, block.x - step);
        if (e.key === 'ArrowRight') block.x += step;
        if (e.key === 'ArrowUp') block.y = Math.max(0, block.y - step);
        if (e.key === 'ArrowDown') block.y += step;
        applyGeometry();
        callbacks.onChange();
      }
    });

    if (img) item.addEventListener('dblclick', async () => {
      const c = await window.UI.prompt('Pie de imagen (indexable en búsqueda):', block.caption || '');
      if (c !== null) {
        block.caption = c;
        img.alt = c || 'Imagen';
        callbacks.onChange();
      }
    });

    applyGeometry();
    layer.appendChild(item);
  }

  const selection = { id: null, z: 10 };

  function renderBlocks(container, blocks, noteId, callbacks) {
    container.innerHTML = '';
    container.classList.add('free-page');
    const layer = document.createElement('div');
    layer.className = 'free-layer';

    blocks.forEach((block, index) => {
      if (['image', 'mermaid', 'text', 'canvas', 'todo', 'reminder', 'link', 'table', 'indicator'].includes(block.type)) {
        ensureGeometry(block, blocks);
        renderFloatingImage(container, layer, block, index, blocks, callbacks, selection, noteId);
        return;
      }
      const { wrap, controls } = createBlockWrapper(block, index, blocks.length, callbacks);
      if (block.type === 'text') {
        renderTextBlock(wrap, block, callbacks);
      } else if (block.type === 'canvas') {
        window.VectorCanvasBlock.mount(wrap, block, noteId, callbacks.onChange);
      }
      container.appendChild(wrap);
    });
    if (!blocks.length) {
      const hint = document.createElement('div');
      hint.className = 'blank-page-hint';
      hint.textContent = 'Hoja en blanco. Usa la barra superior para agregar texto, diagramas, lienzos o imágenes.';
      container.appendChild(hint);
    }
    container.appendChild(layer);
    updatePageHeight(container, layer, blocks);

    if (!container._freeDeselectBound) {
      container._freeDeselectBound = true;
      container.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('.free-item')) {
          selection.id = null;
          container.querySelectorAll('.free-item.selected').forEach((n) => n.classList.remove('selected', 'editing'));
        }
      });
    }
  }

  return { renderBlocks, initMermaidOffline };
})();

// Vista de Indicadores: consulta por delimitador y configuración de definiciones
window.IndicatorsView = (function () {
  const TYPE_LABELS = { text: 'Texto', number: 'Número', date: 'Fecha' };
  let tab = 'query';
  let openNote = null;
  let editing = null; // definición en edición (objeto) o null
  const lastQuery = { indicator_id: '', min: '', max: '', text: '' };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function fmt(field, value) {
    if (value === undefined || value === null || value === '') return '';
    if (field.type === 'date') {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
      return m ? `${m[3]}/${m[2]}/${m[1]}` : String(value);
    }
    return String(value);
  }

  function newKey() {
    return 'f' + Math.random().toString(36).slice(2, 8);
  }

  async function render(openNoteFn) {
    openNote = openNoteFn || openNote;
    const root = document.getElementById('indicatorsRoot');
    root.innerHTML = '';

    const tabs = el('div', 'ind-tabs');
    for (const [id, iconName, label] of [['query', 'search', 'Consultar'], ['config', 'sliders', 'Configurar indicadores']]) {
      const b = el('button', 'btn-ghost btn-sm inline-icon-btn' + (tab === id ? ' canvas-tool-btn active' : ''));
      b.append(window.AppIcons.el(iconName), document.createTextNode(label));
      b.onclick = () => { tab = id; editing = null; render(); };
      tabs.appendChild(b);
    }
    root.appendChild(tabs);

    const body = el('div', 'ind-body');
    root.appendChild(body);
    const defs = await window.notasAPI.listIndicatorDefs();
    if (tab === 'query') renderQuery(body, defs);
    else renderConfig(body, defs);
  }

  // ---------- CONSULTA ----------
  function renderQuery(body, defs) {
    if (!defs.length) {
      body.appendChild(el('div', 'muted', 'Aún no hay indicadores. Crea uno en la pestaña "Configurar indicadores".'));
      return;
    }
    if (!defs.some((d) => d.id === lastQuery.indicator_id)) {
      lastQuery.indicator_id = defs[0].id;
      lastQuery.min = lastQuery.max = lastQuery.text = '';
    }

    const bar = el('div', 'ind-filters');
    const sel = document.createElement('select');
    for (const d of defs) {
      const o = el('option', '', d.name);
      o.value = d.id;
      sel.appendChild(o);
    }
    sel.value = lastQuery.indicator_id;
    sel.onchange = () => {
      lastQuery.indicator_id = sel.value;
      lastQuery.min = lastQuery.max = lastQuery.text = '';
      render();
    };
    bar.append(el('label', '', 'Indicador:'), sel);

    const def = defs.find((d) => d.id === lastQuery.indicator_id);
    const dfield = def.fields.find((f) => f.key === def.delimiter_key);
    bar.appendChild(el('span', 'muted', `Delimitador: ◆ ${dfield.label} (${TYPE_LABELS[dfield.type]})`));

    const results = el('div', 'ind-results');
    let run = () => {};

    if (dfield.type === 'text') {
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.placeholder = `Buscar en ${dfield.label}...`;
      inp.value = lastQuery.text;
      let t = null;
      inp.oninput = () => { lastQuery.text = inp.value; clearTimeout(t); t = setTimeout(() => run(), 200); };
      bar.append(el('label', '', 'Buscar:'), inp);
    } else {
      const type = dfield.type === 'date' ? 'date' : 'number';
      const a = document.createElement('input');
      a.type = type;
      if (type === 'number') a.step = 'any';
      a.value = lastQuery.min;
      const b = a.cloneNode();
      b.value = lastQuery.max;
      a.onchange = () => { lastQuery.min = a.value; run(); };
      b.onchange = () => { lastQuery.max = b.value; run(); };
      a.oninput = a.onchange; b.oninput = b.onchange;
      bar.append(el('label', '', dfield.type === 'date' ? 'Desde:' : 'Mínimo:'), a, el('label', '', dfield.type === 'date' ? 'Hasta:' : 'Máximo:'), b);
      const clear = el('button', 'btn-ghost btn-sm', 'Limpiar');
      clear.onclick = () => { lastQuery.min = lastQuery.max = ''; render(); };
      bar.appendChild(clear);
    }
    body.append(bar, results);

    run = async () => {
      const res = await window.notasAPI.queryIndicator({
        indicator_id: def.id,
        min: lastQuery.min,
        max: lastQuery.max,
        text: lastQuery.text
      });
      results.innerHTML = '';
      if (!res.rows.length) {
        results.appendChild(el('div', 'muted', 'Sin registros para el filtro indicado.'));
        return;
      }
      const table = el('table', 'note-table ind-table');
      const head = document.createElement('tr');
      for (const f of def.fields) head.appendChild(el('th', '', (f.key === def.delimiter_key ? '◆ ' : '') + f.label));
      head.appendChild(el('th', '', 'Nota'));
      table.appendChild(head);
      const sums = {};
      for (const r of res.rows) {
        const tr = document.createElement('tr');
        for (const f of def.fields) {
          const v = r.values[f.key];
          tr.appendChild(el('td', f.key === def.delimiter_key ? 'ind-delim' : '', fmt(f, v)));
          if (f.type === 'number') {
            const n = parseFloat(String(v).replace(',', '.'));
            if (Number.isFinite(n)) sums[f.key] = (sums[f.key] || 0) + n;
          }
        }
        const td = document.createElement('td');
        const link = el('button', 'free-link', r.note_title);
        link.onclick = () => openNote && openNote(r.note_id);
        td.appendChild(link);
        tr.appendChild(td);
        table.appendChild(tr);
      }
      const foot = document.createElement('tr');
      foot.className = 'ind-total';
      let first = true;
      for (const f of def.fields) {
        const td = document.createElement('td');
        if (first) { td.textContent = `${res.rows.length} registro(s)`; first = false; }
        if (f.type === 'number' && sums[f.key] !== undefined) {
          td.textContent = (td.textContent ? td.textContent + ' · ' : '') + `Σ ${Math.round(sums[f.key] * 1000) / 1000}`;
        }
        foot.appendChild(td);
      }
      foot.appendChild(document.createElement('td'));
      table.appendChild(foot);
      results.appendChild(table);
    };
    run();
  }

  // ---------- CONFIGURACIÓN ----------
  function renderConfig(body, defs) {
    if (editing) {
      renderEditor(body);
      return;
    }
    const top = el('div', 'ind-filters');
    const add = el('button', 'btn-primary btn-sm', '+ Nuevo indicador');
    add.onclick = () => {
      editing = {
        id: null,
        name: '',
        fields: [
          { key: newKey(), label: '', type: 'text' },
          { key: newKey(), label: '', type: 'date' }
        ],
        delimiter_key: null
      };
      editing.delimiter_key = editing.fields[1].key;
      render();
    };
    top.appendChild(add);
    top.appendChild(el('span', 'muted', 'Un indicador define sus campos y un campo delimitador obligatorio (por ejemplo: fecha o folio) usado para consultar.'));
    body.appendChild(top);

    if (!defs.length) body.appendChild(el('div', 'muted', 'No hay indicadores configurados.'));
    for (const d of defs) {
      const card = el('div', 'module-row');
      const left = el('div');
      const titleRow = el('div', 'heading-with-icon');
      titleRow.style.fontWeight = '600';
      titleRow.append(window.AppIcons.el('indicators'), document.createTextNode(d.name));
      left.appendChild(titleRow);
      left.appendChild(el('div', 'muted', d.fields.map((f) => `${f.key === d.delimiter_key ? '◆ ' : ''}${f.label} (${TYPE_LABELS[f.type]})`).join(' · ')));
      const right = el('div');
      right.style.display = 'flex';
      right.style.gap = '6px';
      const ed = el('button', 'btn-ghost btn-sm', 'Editar');
      ed.onclick = () => { editing = JSON.parse(JSON.stringify(d)); render(); };
      const del = el('button', 'btn-ghost btn-sm danger-text', '✕');
      del.title = 'Eliminar indicador y todos sus registros';
      del.onclick = async () => {
        if (await window.UI.confirm(`¿Eliminar el indicador "${d.name}" y todos sus registros en las notas?`)) {
          await window.notasAPI.deleteIndicatorDef(d.id);
          render();
        }
      };
      right.append(ed, del);
      card.append(left, right);
      body.appendChild(card);
    }
  }

  function renderEditor(body) {
    const card = el('div', 'ind-editor');
    card.appendChild(el('h3', '', editing.id ? 'Editar indicador' : 'Nuevo indicador'));

    const name = document.createElement('input');
    name.type = 'text';
    name.placeholder = 'Nombre (ej. Tiempo - Actividad)';
    name.value = editing.name;
    name.oninput = () => { editing.name = name.value; };
    card.appendChild(name);

    card.appendChild(el('div', 'muted', 'Campos del indicador. Marca con ◉ el campo delimitador (obligatorio). Si es Número o Fecha se consulta por rango; si es Texto, por búsqueda.'));

    const list = el('div', 'ind-fields');
    const paint = () => {
      list.innerHTML = '';
      editing.fields.forEach((f, i) => {
        const row = el('div', 'ind-field-row');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'indDelim';
        radio.title = 'Campo delimitador';
        radio.checked = editing.delimiter_key === f.key;
        radio.onchange = () => { editing.delimiter_key = f.key; };
        const label = document.createElement('input');
        label.type = 'text';
        label.placeholder = `Nombre del campo ${i + 1}`;
        label.value = f.label;
        label.oninput = () => { f.label = label.value; };
        const type = document.createElement('select');
        for (const [v, l] of Object.entries(TYPE_LABELS)) {
          const o = el('option', '', l);
          o.value = v;
          type.appendChild(o);
        }
        type.value = f.type;
        type.onchange = () => { f.type = type.value; };
        const rm = el('button', 'btn-ghost btn-sm danger-text', '✕');
        rm.onclick = () => {
          if (editing.fields.length <= 1) return;
          editing.fields.splice(i, 1);
          if (editing.delimiter_key === f.key) editing.delimiter_key = editing.fields[0].key;
          paint();
        };
        row.append(radio, label, type, rm);
        list.appendChild(row);
      });
    };
    paint();
    card.appendChild(list);

    const addField = el('button', 'btn-ghost btn-sm', '+ Campo');
    addField.onclick = () => { editing.fields.push({ key: newKey(), label: '', type: 'text' }); paint(); };
    card.appendChild(addField);

    const err = el('div', 'mermaid-error hidden');
    card.appendChild(err);

    const actions = el('div', 'modal-actions');
    const cancel = el('button', 'btn-ghost', 'Cancelar');
    cancel.onclick = () => { editing = null; render(); };
    const save = el('button', 'btn-primary', 'Guardar');
    save.onclick = async () => {
      const showErr = (m) => { err.textContent = m; err.classList.remove('hidden'); };
      if (!editing.name.trim()) return showErr('Escribe un nombre para el indicador.');
      if (editing.fields.some((f) => !f.label.trim())) return showErr('Todos los campos necesitan nombre.');
      if (!editing.fields.some((f) => f.key === editing.delimiter_key)) return showErr('Elige el campo delimitador.');
      try {
        const payload = { name: editing.name, fields: editing.fields, delimiter_key: editing.delimiter_key };
        if (editing.id) await window.notasAPI.updateIndicatorDef(editing.id, payload);
        else await window.notasAPI.createIndicatorDef(payload);
        editing = null;
        render();
      } catch (e) {
        showErr(e.message || String(e));
      }
    };
    actions.append(cancel, save);
    card.appendChild(actions);
    body.appendChild(card);
  }

  return { render };
})();

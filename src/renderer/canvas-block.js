// Motor de Lienzo Vectorial SVG editable (rectángulos, elipses, líneas, flechas, texto e imágenes)
window.VectorCanvasBlock = (function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function mount(container, block, noteId, onChange) {
    if (!Array.isArray(block.elements)) block.elements = [];

    let tool = 'select';
    let strokeColor = '#1e293b';
    let fillColor = '#dbeafe';
    let selectedId = null;
    let isDrawing = false;
    let dragOffset = null;
    let draftEl = null;

    const toolbar = document.createElement('div');
    toolbar.className = 'canvas-toolbar';

    const tools = [
      { id: 'select', label: '↖ Seleccionar' },
      { id: 'rect', label: '▭ Rectángulo' },
      { id: 'ellipse', label: '◯ Elipse' },
      { id: 'line', label: '／ Línea' },
      { id: 'arrow', label: '➔ Flecha' },
      { id: 'text', label: 'T Texto' }
    ];

    const toolBtns = {};
    for (const t of tools) {
      const btn = document.createElement('button');
      btn.className = 'btn-ghost btn-sm canvas-tool-btn' + (t.id === tool ? ' active' : '');
      btn.textContent = t.label;
      btn.onclick = () => {
        tool = t.id;
        Object.entries(toolBtns).forEach(([id, b]) => b.classList.toggle('active', id === tool));
      };
      toolBtns[t.id] = btn;
      toolbar.appendChild(btn);
    }

    const imgBtn = document.createElement('button');
    imgBtn.className = 'btn-ghost btn-sm inline-icon-btn';
    imgBtn.append(window.AppIcons.el('image'), document.createTextNode('+Img'));
    imgBtn.onclick = async () => {
      const saved = await window.notasAPI.pickImage(noteId);
      if (!saved) return;
      block.elements.push({
        id: 'el_' + Date.now(),
        type: 'image',
        x: 40,
        y: 40,
        w: 180,
        h: 120,
        file_path: saved.file_path,
        fileUrl: saved.fileUrl
      });
      renderSvg();
      onChange();
    };
    toolbar.appendChild(imgBtn);

    const strokeInput = document.createElement('input');
    strokeInput.type = 'color';
    strokeInput.value = strokeColor;
    strokeInput.title = 'Color de trazo / texto';
    strokeInput.oninput = () => {
      strokeColor = strokeInput.value;
      const sel = block.elements.find((e) => e.id === selectedId);
      if (sel) {
        sel.stroke = strokeColor;
        renderSvg();
        onChange();
      }
    };
    toolbar.appendChild(strokeInput);

    const fillInput = document.createElement('input');
    fillInput.type = 'color';
    fillInput.value = fillColor;
    fillInput.title = 'Color de relleno';
    fillInput.oninput = () => {
      fillColor = fillInput.value;
      const sel = block.elements.find((e) => e.id === selectedId);
      if (sel) {
        sel.fill = fillColor;
        renderSvg();
        onChange();
      }
    };
    toolbar.appendChild(fillInput);

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-ghost btn-sm danger-text';
    delBtn.textContent = 'Borrar sel.';
    delBtn.onclick = () => {
      if (!selectedId) return;
      block.elements = block.elements.filter((e) => e.id !== selectedId);
      selectedId = null;
      renderSvg();
      onChange();
    };
    toolbar.appendChild(delBtn);

    const svg = createSvgEl('svg', { class: 'vector-svg', viewBox: '0 0 860 340' });

    function getSvgPoint(evt) {
      const p = svg.createSVGPoint();
      p.x = evt.clientX;
      p.y = evt.clientY;
      const q = p.matrixTransform(svg.getScreenCTM().inverse());
      return { x: Math.round(q.x), y: Math.round(q.y) };
    }

    function renderSvg() {
      svg.innerHTML = '';
      const defs = createSvgEl('defs');
      const marker = createSvgEl('marker', {
        id: 'arrowhead-' + block.id,
        markerWidth: 10,
        markerHeight: 7,
        refX: 9,
        refY: 3.5,
        orient: 'auto'
      });
      marker.appendChild(createSvgEl('polygon', { points: '0 0, 10 3.5, 0 7', fill: 'context-stroke' }));
      defs.appendChild(marker);
      svg.appendChild(defs);

      const allItems = draftEl ? [...block.elements, draftEl] : block.elements;

      for (const item of allItems) {
        const isSel = item.id === selectedId;
        let node = null;

        if (item.type === 'rect') {
          node = createSvgEl('rect', {
            x: Math.min(item.x, item.x + item.w),
            y: Math.min(item.y, item.y + item.h),
            width: Math.abs(item.w),
            height: Math.abs(item.h),
            rx: 4,
            fill: item.fill || 'transparent',
            stroke: item.stroke || '#1e293b',
            'stroke-width': isSel ? 3 : 2
          });
        } else if (item.type === 'ellipse') {
          node = createSvgEl('ellipse', {
            cx: item.x + item.w / 2,
            cy: item.y + item.h / 2,
            rx: Math.abs(item.w / 2),
            ry: Math.abs(item.h / 2),
            fill: item.fill || 'transparent',
            stroke: item.stroke || '#1e293b',
            'stroke-width': isSel ? 3 : 2
          });
        } else if (item.type === 'line' || item.type === 'arrow') {
          const attrs = {
            x1: item.x,
            y1: item.y,
            x2: item.x2,
            y2: item.y2,
            stroke: item.stroke || '#1e293b',
            'stroke-width': isSel ? 3.5 : 2.5
          };
          if (item.type === 'arrow') {
            attrs['marker-end'] = `url(#arrowhead-${block.id})`;
          }
          node = createSvgEl('line', attrs);
        } else if (item.type === 'text') {
          node = createSvgEl('text', {
            x: item.x,
            y: item.y,
            fill: item.stroke || '#0f172a',
            'font-size': 15,
            'font-weight': isSel ? '700' : '500',
            'font-family': 'Segoe UI, sans-serif'
          });
          node.textContent = item.text || 'Texto';
        } else if (item.type === 'image') {
          node = createSvgEl('image', {
            x: item.x,
            y: item.y,
            width: item.w || 160,
            height: item.h || 110,
            href: item.fileUrl || ''
          });
        }

        if (node) {
          node.dataset.elId = item.id;
          node.style.cursor = tool === 'select' ? 'move' : 'crosshair';
          if (isSel) {
            node.setAttribute('stroke-dasharray', item.type === 'text' ? '' : '5,3');
          }
          svg.appendChild(node);
        }
      }
    }

    // Resolve saved image attachment URLs
    Promise.all(
      block.elements.map(async (el) => {
        if (el.type === 'image' && el.file_path && !el.fileUrl) {
          el.fileUrl = await window.notasAPI.resolveAttachmentUrl(el.file_path);
        }
      })
    ).then(renderSvg);

    svg.addEventListener('mousedown', async (evt) => {
      const pt = getSvgPoint(evt);
      if (tool === 'select') {
        const hitId = evt.target && evt.target.dataset ? evt.target.dataset.elId : null;
        selectedId = hitId || null;
        if (selectedId) {
          const item = block.elements.find((e) => e.id === selectedId);
          if (item) {
            dragOffset = { startX: pt.x, startY: pt.y, orig: { ...item } };
          }
        }
        renderSvg();
        return;
      }

      if (tool === 'text') {
        const txt = await window.UI.prompt('Escribe el texto flotante:', 'Etiqueta');
        if (txt && txt.trim()) {
          block.elements.push({
            id: 'el_' + Date.now(),
            type: 'text',
            x: pt.x,
            y: pt.y,
            text: txt.trim(),
            stroke: strokeColor
          });
          renderSvg();
          onChange();
        }
        return;
      }

      isDrawing = true;
      if (tool === 'rect' || tool === 'ellipse') {
        draftEl = {
          id: 'el_' + Date.now(),
          type: tool,
          x: pt.x,
          y: pt.y,
          w: 2,
          h: 2,
          stroke: strokeColor,
          fill: fillColor
        };
      } else if (tool === 'line' || tool === 'arrow') {
        draftEl = {
          id: 'el_' + Date.now(),
          type: tool,
          x: pt.x,
          y: pt.y,
          x2: pt.x + 2,
          y2: pt.y + 2,
          stroke: strokeColor
        };
      }
      renderSvg();
    });

    svg.addEventListener('mousemove', (evt) => {
      const pt = getSvgPoint(evt);
      if (tool === 'select' && dragOffset && selectedId) {
        const item = block.elements.find((e) => e.id === selectedId);
        if (!item) return;
        const dx = pt.x - dragOffset.startX;
        const dy = pt.y - dragOffset.startY;
        item.x = dragOffset.orig.x + dx;
        item.y = dragOffset.orig.y + dy;
        if (item.type === 'line' || item.type === 'arrow') {
          item.x2 = dragOffset.orig.x2 + dx;
          item.y2 = dragOffset.orig.y2 + dy;
        }
        renderSvg();
        return;
      }

      if (isDrawing && draftEl) {
        if (draftEl.type === 'rect' || draftEl.type === 'ellipse') {
          draftEl.w = pt.x - draftEl.x;
          draftEl.h = pt.y - draftEl.y;
        } else {
          draftEl.x2 = pt.x;
          draftEl.y2 = pt.y;
        }
        renderSvg();
      }
    });

    window.addEventListener('mouseup', () => {
      if (dragOffset) {
        dragOffset = null;
        onChange();
      }
      if (isDrawing && draftEl) {
        block.elements.push(draftEl);
        selectedId = draftEl.id;
        draftEl = null;
        isDrawing = false;
        renderSvg();
        onChange();
      }
    });

    container.appendChild(toolbar);
    container.appendChild(svg);
    renderSvg();
  }

  return { mount };
})();

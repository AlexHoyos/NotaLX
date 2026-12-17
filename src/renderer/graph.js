// Grafo de Relaciones Interactivo (Force-Directed sobre HTML5 Canvas)
window.RelationGraph = (function () {
  let canvas = null;
  let ctx = null;
  let nodes = [];
  let edges = [];
  let animId = null;

  let panX = 0;
  let panY = 0;
  let zoom = 1;
  let draggingNode = null;
  let isPanning = false;
  let dragMoved = false;
  let lastMouse = { x: 0, y: 0 };
  let onOpenNoteCb = null;

  function init(canvasEl, onOpenNote) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    onOpenNoteCb = onOpenNote;
    bindEvents();
  }

  function resize() {
    if (!canvas || !canvas.parentElement) return;
    canvas.width = canvas.parentElement.clientWidth || 800;
    canvas.height = canvas.parentElement.clientHeight || 520;
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - canvas.width / 2 - panX) / zoom,
      y: (sy - canvas.height / 2 - panY) / zoom
    };
  }

  function findNodeAt(wx, wy) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const r = n.type === 'tag' ? 11 : 16;
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= (r + 5) * (r + 5)) return n;
    }
    return null;
  }

  function bindEvents() {
    canvas.addEventListener('mousedown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const w = screenToWorld(sx, sy);
      const hit = findNodeAt(w.x, w.y);
      dragMoved = false;
      lastMouse = { x: sx, y: sy };
      if (hit) {
        draggingNode = hit;
      } else {
        isPanning = true;
      }
    });

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (draggingNode) {
        const w = screenToWorld(sx, sy);
        draggingNode.x = w.x;
        draggingNode.y = w.y;
        draggingNode.vx = 0;
        draggingNode.vy = 0;
        dragMoved = true;
      } else if (isPanning) {
        panX += sx - lastMouse.x;
        panY += sy - lastMouse.y;
        lastMouse = { x: sx, y: sy };
        dragMoved = true;
      }
    });

    canvas.addEventListener('mouseup', () => {
      if (draggingNode && !dragMoved && draggingNode.type === 'note' && onOpenNoteCb) {
        onOpenNoteCb(draggingNode.id);
      }
      draggingNode = null;
      isPanning = false;
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        zoom = Math.max(0.25, Math.min(3.5, zoom * factor));
      },
      { passive: false }
    );
  }

  function resetView() {
    panX = 0;
    panY = 0;
    zoom = 1;
  }

  function setData(data) {
    resize();
    const angleStep = (Math.PI * 2) / Math.max(1, data.nodes.length);
    const radius = Math.min(canvas.width, canvas.height) * 0.28;

    nodes = data.nodes.map((n, i) => ({
      ...n,
      x: Math.cos(i * angleStep) * radius + (Math.random() - 0.5) * 30,
      y: Math.sin(i * angleStep) * radius + (Math.random() - 0.5) * 30,
      vx: 0,
      vy: 0
    }));

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    edges = data.edges
      .map((e) => ({
        ...e,
        sourceNode: nodeMap.get(e.source),
        targetNode: nodeMap.get(e.target)
      }))
      .filter((e) => e.sourceNode && e.targetNode);

    if (animId) cancelAnimationFrame(animId);
    loop();
  }

  function stepPhysics() {
    const repulsion = 3400;
    const springLen = 125;
    const springK = 0.015;
    const centerGravity = 0.008;
    const damping = 0.85;

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      a.vx += -a.x * centerGravity;
      a.vy += -a.y * centerGravity;

      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distSq = dx * dx + dy * dy + 0.1;
        let dist = Math.sqrt(distSq);
        let force = repulsion / distSq;
        let fx = (dx / dist) * force;
        let fy = (dy / dist) * force;
        a.vx -= fx;
        a.vy -= fy;
        b.vx += fx;
        b.vy += fy;
      }
    }

    for (const e of edges) {
      const a = e.sourceNode;
      const b = e.targetNode;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = Math.sqrt(dx * dx + dy * dy) || 1;
      let diff = dist - springLen;
      let fx = (dx / dist) * diff * springK;
      let fy = (dy / dist) * diff * springK;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    for (const n of nodes) {
      if (n === draggingNode) continue;
      n.vx *= damping;
      n.vy *= damping;
      n.x += n.vx;
      n.y += n.vy;
    }
  }

  function draw() {
    if (!ctx || !canvas) return;
    const styles = getComputedStyle(document.documentElement);
    const nodeColor = styles.getPropertyValue('--graph-node').trim() || '#2563eb';
    const edgeColor = styles.getPropertyValue('--graph-edge').trim() || '#94a3b8';
    const textColor = styles.getPropertyValue('--text-primary').trim() || '#0f172a';

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2 + panX, canvas.height / 2 + panY);
    ctx.scale(zoom, zoom);

    // Draw edges
    for (const e of edges) {
      ctx.beginPath();
      ctx.moveTo(e.sourceNode.x, e.sourceNode.y);
      ctx.lineTo(e.targetNode.x, e.targetNode.y);
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = e.kind === 'link' ? 2 : 1.2;
      ctx.setLineDash(e.kind === 'link' ? [] : [5, 4]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw nodes
    for (const n of nodes) {
      const r = n.type === 'tag' ? 11 : 16;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = n.type === 'tag' ? n.color || '#059669' : nodeColor;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = textColor;
      ctx.font = n.type === 'tag' ? '600 11px Segoe UI' : '600 12px Segoe UI';
      ctx.textAlign = 'center';
      ctx.fillText(n.label.length > 26 ? n.label.slice(0, 26) + '…' : n.label, n.x, n.y + r + 15);
    }

    ctx.restore();
  }

  function loop() {
    stepPhysics();
    draw();
    animId = requestAnimationFrame(loop);
  }

  function stop() {
    if (animId) cancelAnimationFrame(animId);
    animId = null;
  }

  return { init, setData, resetView, resize, stop };
})();

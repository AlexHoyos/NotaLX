// Diálogos propios (Electron no soporta window.prompt y los confirm/alert nativos
// pueden dejar la ventana sin foco de teclado en Windows).
window.UI = (function () {
  function build(title, withInput, defaultValue, okLabel, options) {
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.style.zIndex = '100000';

      const box = document.createElement('div');
      box.className = 'modal-box';
      const h = document.createElement('h3');
      h.textContent = title;
      box.appendChild(h);

      let input = null;
      if (options) {
        input = document.createElement('select');
        for (const o of options) {
          const op = document.createElement('option');
          op.value = o.value;
          op.textContent = o.label;
          input.appendChild(op);
        }
        box.appendChild(input);
      } else if (withInput) {
        input = document.createElement('input');
        input.type = 'text';
        input.value = defaultValue || '';
        box.appendChild(input);
      }

      const actions = document.createElement('div');
      actions.className = 'modal-actions';
      const cancel = document.createElement('button');
      cancel.className = 'btn-ghost';
      cancel.textContent = 'Cancelar';
      const ok = document.createElement('button');
      ok.className = 'btn-primary';
      ok.textContent = okLabel || 'Aceptar';
      actions.append(cancel, ok);
      box.appendChild(actions);
      backdrop.appendChild(box);
      document.body.appendChild(backdrop);

      const prevFocus = document.activeElement;
      const done = (val) => {
        backdrop.remove();
        if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch { /* ignore */ } }
        resolve(val);
      };
      ok.onclick = () => done(withInput ? input.value.trim() : true);
      cancel.onclick = () => done(withInput ? null : false);
      backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) done(withInput ? null : false); });
      backdrop.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); ok.click(); }
        if (e.key === 'Escape') { e.preventDefault(); cancel.click(); }
      });

      const focusIt = () => { (input || ok).focus(); if (input && input.select) input.select(); };
      focusIt();
      requestAnimationFrame(focusIt);
      setTimeout(focusIt, 60);
    });
  }

  return {
    prompt: (title, defaultValue = '') => build(title, true, defaultValue),
    confirm: (message) => build(message, false, '', 'Aceptar'),
    choose: (title, options) => build(title, true, '', 'Elegir', options)
  };
})();

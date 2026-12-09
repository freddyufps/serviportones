(() => {
  'use strict';
  if (window.__ordersActionTrace84) return;

  const trace = window.__ordersActionTrace84 = {
    version: '2026-12-05.1',
    entries: [],
    sequence: 0,
    lastButton: null
  };
  const watchedMethods = [
    'viewOrderDetails',
    'openReportModal',
    'openOrderInvoiceNumber',
    'openEditTaskModal',
    'deleteTask',
    'toggleMaintenanceReminder',
    'renderTasks'
  ];
  const text = value => String(value ?? '').slice(0, 180);
  const cardInfo = card => {
    if (!card) return { taskId: '', connected: false };
    return { taskId: text(card.dataset.taskId), connected: card.isConnected };
  };

  function record(type, details = {}) {
    const entry = { n: ++trace.sequence, at: new Date().toLocaleTimeString('es-CO'), type, ...details };
    trace.entries.push(entry);
    if (trace.entries.length > 250) trace.entries.shift();
    console.info('[ORDEN-TRACE]', entry);
    paint();
    return entry;
  }

  function ensurePanel() {
    if (document.getElementById('orders-action-trace-panel')) return;
    const panel = document.createElement('aside');
    panel.id = 'orders-action-trace-panel';
    panel.setAttribute('aria-label', 'Diagnóstico temporal de botones de órdenes');
    panel.style.cssText = 'position:fixed;right:12px;bottom:12px;width:min(470px,calc(100vw - 24px));max-height:45vh;overflow:auto;z-index:2147483000;background:#101b2b;color:#edf4fc;border:1px solid #6da52c;border-radius:10px;padding:8px;font:12px/1.4 system-ui,sans-serif;box-shadow:0 8px 28px #0006;pointer-events:none';
    panel.innerHTML = '<div style="display:flex;align-items:center;gap:8px;position:sticky;top:0;background:#101b2b"><strong data-trace-summary style="flex:1">Traza temporal · botones Órdenes</strong><button type="button" data-trace="expand" style="pointer-events:auto">Ver</button><button type="button" data-trace="copy" style="pointer-events:auto">Copiar</button></div><div data-trace-details hidden><div data-trace-state>Esperando carga de la aplicación…</div><ol data-trace-list style="padding-left:24px;margin:5px 0 0"></ol></div>';
    panel.addEventListener('click', async event => {
      const action = event.target.closest('button')?.dataset.trace;
      if (action === 'expand') {
        const details = panel.querySelector('[data-trace-details]');
        details.hidden = !details.hidden;
        event.target.textContent = details.hidden ? 'Ver' : 'Ocultar';
        panel.style.pointerEvents = details.hidden ? 'none' : 'none';
        return;
      }
      if (action === 'copy') {
        const report = JSON.stringify({ version: trace.version, page: location.href, userRole: window.app?.currentUser?.role || '', entries: trace.entries }, null, 2);
        try { await navigator.clipboard.writeText(report); record('DIAGNÓSTICO COPIADO'); }
        catch (error) { record('NO SE PUDO COPIAR', { error: text(error?.message || error) }); }
      }
    });
    document.body.appendChild(panel);
  }

  function scanCards(reason) {
    const root = document.getElementById('tasks-container');
    if (!root) return;
    const cards = [...root.querySelectorAll('.order-card[data-task-id]')];
    const ids = cards.map(card => String(card.dataset.taskId || ''));
    const duplicates = [...new Set(ids.filter((id, index) => id && ids.indexOf(id) !== index))];
    const variants = {};
    cards.forEach(card => {
      const variant = [...card.classList].filter(name => name.startsWith('order-status-') || name.endsWith('-order-card-compact')).sort().join(' ') || 'base';
      variants[variant] = (variants[variant] || 0) + 1;
    });
    record('TARJETAS', { reason, count: cards.length, duplicates, variants, location: root.querySelector('.ng-kanban') ? 'tablero' : 'contenedor' });
  }

  function removeEyeTooltip(root = document) {
    root.querySelectorAll?.('#tasks-container .order-card-actions button[aria-label="Ver orden"][title]').forEach(button => button.removeAttribute('title'));
  }

  function paint() {
    const panel = document.getElementById('orders-action-trace-panel');
    if (!panel) return;
    const state = panel.querySelector('[data-trace-state]');
    const list = panel.querySelector('[data-trace-list]');
    const summary = panel.querySelector('[data-trace-summary]');
    if (state) state.textContent = `Vista: ${document.querySelector('#orders-view-navigation')?.dataset.currentView || '—'} · tarjetas: ${document.querySelectorAll('#tasks-container .order-card[data-task-id]').length} · clics trazados: ${trace.sequence}`;
    if (summary) summary.textContent = trace.entries.length ? `${trace.entries.at(-1).type}${trace.entries.at(-1).taskId ? ` · ${trace.entries.at(-1).taskId}` : ''}` : 'Traza temporal · botones Órdenes';
    if (list) list.innerHTML = trace.entries.slice(-10).map(entry => `<li style="margin:3px 0;color:${entry.type.includes('ERROR') || entry.type.includes('NO SE') ? '#ff9b9b' : '#e6f1dc'}"><b>${entry.at} · ${entry.type}</b>${entry.taskId ? ` · ${entry.taskId}` : ''}${entry.button ? ` · ${entry.button}` : ''}${entry.error ? ` · ${entry.error}` : ''}</li>`).join('');
  }

  function installMethodTraces() {
    const app = window.app;
    if (!app) return false;
    watchedMethods.forEach(name => {
      const original = app[name];
      if (typeof original !== 'function' || original.__ordersActionTrace84) return;
      const wrapped = function (...args) {
        const taskId = name === 'renderTasks' ? '' : text(args[0]);
        const cardBefore = taskId ? document.querySelector(`#tasks-container .order-card[data-task-id="${CSS.escape(taskId)}"]`) : null;
        const startedAt = performance.now();
        record('FUNCIÓN INICIA', { method: name, taskId, card: cardInfo(cardBefore) });
        try {
          const result = original.apply(this, args);
          if (result && typeof result.then === 'function') {
            return result.then(value => {
              record('FUNCIÓN TERMINA', { method: name, taskId, elapsedMs: Math.round(performance.now() - startedAt), card: cardInfo(cardBefore) });
              return value;
            }, error => {
              record('ERROR ASÍNCRONO', { method: name, taskId, elapsedMs: Math.round(performance.now() - startedAt), error: text(error?.stack || error) });
              throw error;
            });
          }
          record('FUNCIÓN TERMINA', { method: name, taskId, elapsedMs: Math.round(performance.now() - startedAt), card: cardInfo(cardBefore) });
          return result;
        } catch (error) {
          record('ERROR SÍNCRONO', { method: name, taskId, elapsedMs: Math.round(performance.now() - startedAt), error: text(error?.stack || error) });
          throw error;
        }
      };
      wrapped.__ordersActionTrace84 = true;
      app[name] = wrapped;
    });
    return true;
  }

  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('#tasks-container .order-card-actions button');
    if (!button) return;
    const card = button.closest('.order-card[data-task-id]');
    const detail = {
      button: text(button.getAttribute('aria-label') || button.title || button.innerText || button.className),
      taskId: text(card?.dataset.taskId),
      orderStatus: text((window.app?.tasks || []).find(task => String(task.id) === String(card?.dataset.taskId))?.status),
      cardClasses: card ? [...card.classList] : [],
      type: button.type || '(predeterminado submit)',
      inlineHandler: text(button.getAttribute('onclick')),
      connectedAtClick: button.isConnected,
      duplicateCardCount: card ? document.querySelectorAll(`#tasks-container .order-card[data-task-id="${CSS.escape(card.dataset.taskId)}"]`).length : 0,
      cardActions: card ? [...card.querySelectorAll('.order-card-actions button')].map(item => ({ label:text(item.getAttribute('aria-label') || item.title || item.innerText || item.className), type:item.type || '(predeterminado submit)', handler:text(item.getAttribute('onclick')), disabled:item.disabled })) : []
    };
    trace.lastButton = button;
    record('CLICK CAPTURADO', detail);
    setTimeout(() => record('CLICK DESPUÉS DE PROPAGARSE', {
      taskId: detail.taskId,
      button: detail.button,
      defaultPrevented: event.defaultPrevented,
      buttonStillConnected: button.isConnected,
      cardStillConnected: card?.isConnected ?? false
    }), 0);
  }, true);

  window.addEventListener('error', event => record('ERROR GLOBAL', { error: text(event.error?.stack || event.message), file: text(event.filename), line: event.lineno }));
  window.addEventListener('unhandledrejection', event => record('PROMESA SIN MANEJAR', { error: text(event.reason?.stack || event.reason) }));

  const attachCardObserver = () => {
    const root = document.getElementById('tasks-container');
    if (!root || root.dataset.ordersTraceObserver === '1') return;
    root.dataset.ordersTraceObserver = '1';
    removeEyeTooltip(root);
    new MutationObserver(records => {
      let added = 0, removed = 0;
      records.forEach(mutation => {
        mutation.addedNodes.forEach(node => { if (node.nodeType === 1) added += node.matches?.('.order-card') ? 1 : node.querySelectorAll?.('.order-card').length || 0; });
        mutation.removedNodes.forEach(node => { if (node.nodeType === 1) removed += node.matches?.('.order-card') ? 1 : node.querySelectorAll?.('.order-card').length || 0; });
      });
      if (added || removed) {
        removeEyeTooltip(root);
        record('CAMBIO DE TARJETAS', { added, removed, currentCount: root.querySelectorAll('.order-card[data-task-id]').length });
      }
    }).observe(root, { childList:true, subtree:true });
    scanCards('observer instalado');
  };

  function install() {
    ensurePanel();
    const dashboard = document.getElementById('view-dashboard');
    const panel = document.getElementById('orders-action-trace-panel');
    if (panel) panel.hidden = !window.app?.currentUser || Boolean(dashboard?.classList.contains('hidden'));
    installMethodTraces();
    attachCardObserver();
    if (window.app) {
      if (!trace.started) {
        trace.started = true;
        record('DIAGNÓSTICO INICIADO', { version:trace.version, page:location.href, role:window.app.currentUser?.role || '', script:document.querySelector('#orders-action-trace')?.src || '' });
        scanCards('inicio de diagnóstico');
      }
    }
  }

  Object.defineProperty(window, 'exportOrderActionTrace', { configurable:true, value:() => trace.entries.map(entry => JSON.stringify(entry)).join('\n') });
  install();
  setInterval(install, 600);
})();

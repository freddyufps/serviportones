(() => {
  'use strict';

  const STORAGE_KEY = 'serviportones.context.v1';
  const dashboard = () => document.getElementById('view-dashboard');
  const app = () => window.app;
  let restoring = false;
  let restoreStarted = false;
  let restoreMonitor = null;
  let restoreGeneration = 0;
  const revealRestoredPage = () => document.documentElement.classList.remove('context-restore-pending');

  const visible = element => Boolean(element && !element.hidden && !element.classList.contains('hidden') && getComputedStyle(element).display !== 'none');
  const readSaved = () => {
    try {
      const value = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      return value && value.version === 1 ? value : null;
    } catch (_) { return null; }
  };
  const writeSaved = value => {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...value, version: 1, savedAt: Date.now() })); }
    catch (_) { /* El contexto es una mejora opcional; no debe interrumpir la app. */ }
  };

  function currentView(instance) {
    if (!instance) return 'orders';
    if (instance.showDocumentControl) return 'consolidated';
    if (instance.clientsDirectoryOpen) return 'clients';
    if (instance.quoteArchiveInlineOpen) return 'quotes';
    if (instance.technicalReportsArchiveOpen) return 'reports';
    if (instance.showArchivedTasks) return 'orders-archive';
    if (visible(document.getElementById('reports-view-container'))) return 'reports';
    if (visible(document.getElementById('clients-view-container'))) return 'clients';
    if (visible(document.getElementById('quotes-view-container'))) return 'quotes';
    if (visible(document.getElementById('archived-documents-panel'))) return 'consolidated';
    return 'orders';
  }

  function readContext() {
    const instance = app();
    if (!instance?.currentUser || !visible(dashboard())) return null;
    const prior = readSaved();
    const username = String(instance.currentUser.username || instance.currentUser.fullName || '');
    if (prior?.username && username && prior.username !== username) {
      try { sessionStorage.removeItem(STORAGE_KEY); } catch (_) { /* ignore */ }
    }

    const root = document.getElementById('credits-module-root');
    const settingsOpen = visible(document.getElementById('modal-settings'));
    const creditsOpen = Boolean(root && !root.hidden);
    const overlay = settingsOpen ? 'settings' : creditsOpen ? 'credits' : '';
    const settingsCategory = instance.settingsActiveCategory || document.querySelector('#settings-workspace [data-settings-category].is-active')?.dataset.settingsCategory || 'account';
    const creditsTab = document.querySelector('#credits-module-root [data-credits-tab].is-active')?.dataset.creditsTab || 'credits';
    return {
      username,
      view: currentView(instance),
      overlay,
      settingsCategory,
      // Al restaurar la aplicación, Consolidado siempre inicia en la vista general.
      paymentTab: 'TODO',
      creditsTab
    };
  }

  function persistContext() {
    if (restoring) return;
    const context = readContext();
    if (context) writeSaved(context);
  }

  function cancelPendingSettingsRestore() {
    // La X del modal llama este hook desde app-07.js. Invalidar cualquier
    // restauración que ya haya leído el contexto y guardar inmediatamente el
    // overlay cerrado evita que una tarea pendiente vuelva a abrirlo.
    restoreGeneration++;
    restoring = false;
    const saved = readSaved();
    if (saved?.overlay === 'settings') writeSaved({ ...saved, overlay: '' });
    revealRestoredPage();
  }
  window.__spemCancelPendingSettingsRestore = cancelPendingSettingsRestore;

  function schedulePersist() {
    if (restoring) return;
    window.setTimeout(persistContext, 80);
  }

  async function openBaseView(context, instance) {
    switch (context.view) {
      case 'consolidated':
        await instance.openDocumentControl?.();
        if (instance.paymentActiveTab !== context.paymentTab) {
          instance.paymentActiveTab = context.paymentTab;
          const filter = document.getElementById('archived-documents-panel')?.querySelector('#payment-status-filter');
          if (filter) { filter.disabled = context.paymentTab === 'PAGADA'; if (context.paymentTab === 'PAGADA') filter.value = 'TODAS'; }
          instance.renderDocumentControlRecords?.();
        }
        break;
      case 'clients': await instance.openClientsDirectory?.(); break;
      case 'quotes': await instance.openQuotesArchive?.(); break;
      case 'reports': await instance.openTechnicalReportsArchive?.(); break;
      default: await instance.showActiveOrdersView?.(); break;
    }
  }

  function scrollModuleToStart(context) {
    const anchors = {
      consolidated: '#archived-documents-panel',
      clients: '#clients-view-container',
      quotes: '#quotes-view-container',
      reports: '#reports-view-container',
      orders: '#orders-view-title',
      'orders-archive': '#orders-view-title'
    };
    const anchor = document.querySelector(anchors[context.view] || anchors.orders);
    if (context.overlay === 'credits') {
      const root = document.getElementById('credits-module-root');
      if (root) {
        root.scrollTop = 0;
        root.querySelectorAll('*').forEach(node => { if (node.scrollHeight > node.clientHeight + 2) node.scrollTop = 0; });
      }
      return;
    }
    if (context.overlay === 'settings') {
      const modal = document.getElementById('modal-settings');
      modal?.querySelectorAll('*').forEach(node => { if (node.scrollHeight > node.clientHeight + 2) node.scrollTop = 0; });
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    const region = anchor?.closest('#archived-documents-panel, #clients-view-container, #quotes-view-container, #reports-view-container, main') || dashboard();
    [region, ...(region?.querySelectorAll('*') || [])].filter(Boolean).forEach(node => {
      if (node.scrollHeight > node.clientHeight + 2 || node.scrollWidth > node.clientWidth + 2) {
        node.scrollTop = 0;
        node.scrollLeft = 0;
      }
    });
  }

  async function restoreContext() {
    const context = readSaved();
    const instance = app();
    if (!context || !instance?.currentUser || !visible(dashboard()) || restoreStarted) return false;
    if (context.username && instance.currentUser.username && context.username !== instance.currentUser.username) {
      revealRestoredPage();
      return false;
    }
    const generationAtStart = restoreGeneration;
    restoreStarted = true;
    restoring = true;
    try {
      await openBaseView(context, instance);
      if (generationAtStart !== restoreGeneration) return false;
      if (context.overlay === 'settings') {
        instance.openSettingsModal?.();
        instance.showSettingsCategory?.(context.settingsCategory || 'account');
      } else if (context.overlay === 'credits') {
        document.getElementById('btn-nav-credits')?.click();
        const tab = document.querySelector(`#credits-module-root [data-credits-tab="${context.creditsTab === 'history' ? 'history' : 'credits'}"]`);
        tab?.click();
      }
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await new Promise(resolve => setTimeout(resolve, 160));
      scrollModuleToStart(context);
      return true;
    } catch (error) {
      console.warn('[CONTEXTO] No se pudo restaurar la vista anterior.', error);
      restoreStarted = false;
      return false;
    } finally {
      revealRestoredPage();
      setTimeout(() => { restoring = false; }, 250);
    }
  }

  function beginRestoreWhenReady() {
    if (restoreStarted || restoreMonitor) return;
    const startedAt = Date.now();
    restoreMonitor = setInterval(() => {
      if (restoreStarted || Date.now() - startedAt > 30000) {
        clearInterval(restoreMonitor);
        restoreMonitor = null;
        if (!restoreStarted) revealRestoredPage();
        return;
      }
      if (app()?.currentUser && visible(dashboard())) {
        clearInterval(restoreMonitor);
        restoreMonitor = null;
        setTimeout(() => { restoreContext(); }, 350);
      }
    }, 250);
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('click', event => {
    if (event.target?.closest?.('#btn-logout')) {
      try { sessionStorage.removeItem(STORAGE_KEY); } catch (_) { /* ignore */ }
      return;
    }
    schedulePersist();
  }, true);
  window.addEventListener('change', schedulePersist, true);
  window.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') schedulePersist(); }, true);
  window.addEventListener('pagehide', persistContext);
  window.addEventListener('beforeunload', persistContext);

  const dashboardNode = dashboard();
  if (dashboardNode) {
    new MutationObserver(() => {
      if (visible(dashboardNode)) beginRestoreWhenReady();
    }).observe(dashboardNode, { attributes: true, attributeFilter: ['class'] });
  }
  beginRestoreWhenReady();
})();

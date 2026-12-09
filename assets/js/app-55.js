(() => {
  'use strict';
  let quickQuoteReturnView = null;
  const readCurrentView = instance => {
    const reportHost = document.getElementById('reports-view-container');
    const reportsVisible = reportHost && !reportHost.classList.contains('hidden') && getComputedStyle(reportHost).display !== 'none';
    if (instance?.technicalReportsArchiveOpen || reportsVisible) return 'reports';
    if (instance?.showDocumentControl) return 'invoices';
    if (instance?.clientsDirectoryOpen) return 'clients';
    if (instance?.quoteArchiveInlineOpen) return 'quotes';
    if (instance?.showArchivedTasks) return 'archived';
    return 'active';
  };
  const setHostVisibility = (id, visible, display = 'block') => {
    const host = document.getElementById(id);
    if (!host) return;
    host.classList.toggle('hidden', !visible);
    if (visible && display === null) host.style.removeProperty('display');
    else host.style.setProperty('display', visible ? display : 'none', 'important');
  };
  if (!document.getElementById('exclusive-module-host-visibility-55')) {
    const style = document.createElement('style');
    style.id = 'exclusive-module-host-visibility-55';
    style.textContent = '#tasks-container.hidden,#clients-view-container.hidden,#quotes-view-container.hidden,#reports-view-container.hidden,#archived-documents-panel.hidden{display:none!important}';
    document.head.appendChild(style);
  }
  const selectQuotesView = () => {
    const nav = document.getElementById('orders-view-navigation');
    if (!nav) return;
    nav.dataset.currentView = 'quotes';
    nav.querySelectorAll('[data-order-view], #btn-archived-quotes').forEach(button => {
      const selected = button.id === 'btn-archived-quotes';
      button.classList.toggle('is-current', selected);
      button.setAttribute('aria-current', selected ? 'page' : 'false');
      button.setAttribute('aria-pressed', String(selected));
    });
  };
  const getQuoteArchiveMarkup = app => {
    const render = typeof app?.quoteArchiveMarkup === 'function' ? app.quoteArchiveMarkup : app?.constructor?.prototype?.quoteArchiveMarkup;
    return typeof render === 'function' ? render.call(app) : '';
  };
  const renderQuoteArchiveMain = app => {
    const host = document.getElementById('quotes-view-container');
    if (!host || !app) return false;
    const markup = getQuoteArchiveMarkup(app);
    if (!markup) return false;
    host.innerHTML = markup;
    host.classList.remove('hidden');
    host.style.setProperty('display', 'block', 'important');
    host.style.width = '100%';
    document.getElementById('empty-state')?.classList.add('hidden');
    document.getElementById('archived-documents-panel')?.classList.add('hidden');
    const title = document.getElementById('orders-view-title');
    if (title) title.textContent = 'Cotizaciones archivadas';
    const count = document.getElementById('filtered-count');
    if (count) { count.textContent = String((app.quotes || []).length); count.classList.add('hidden'); }
    document.getElementById('section-admin-audit-log')?.classList.add('hidden');
    selectQuotesView();
    if (window.lucide) window.lucide.createIcons();
    return true;
  };
  const openQuotesArchive = app => {
    if (!app || app.currentUser?.role !== 'admin') return false;
    app.stopPresenceRealtimeListener?.();
    app.closeQuotesArchiveInline?.();
    // The previous implementation also displayed this archive in a legacy modal.
    // app-43's cloud snapshot listener treats that modal as an active route and
    // reopens it asynchronously, competing with the single-page view below.
    document.getElementById('quotes-shell')?.classList.add('hidden');
    document.body.classList.remove('quotes-open');
    app.quotes = Array.isArray(app.quotes) ? app.quotes : [];
    app.quoteArchiveInlineOpen = true;
    app.clientsDirectoryOpen = false;
    app.showArchivedTasks = false;
    app.showDocumentControl = false;
    app.quoteConsolidationOpen = false;
    setHostVisibility('tasks-container', false);
    setHostVisibility('clients-view-container', false);
    setHostVisibility('reports-view-container', false);
    setHostVisibility('archived-documents-panel', false);
    setHostVisibility('quotes-view-container', true);
    selectQuotesView();
    // Render the inline route directly. Calling app.openQuotesArchive here can
    // hit the legacy own-property method from app-43.js, which opens the modal
    // on top of the already-rendered archive and creates the duplicate bubble.
    document.getElementById('quotes-shell')?.classList.add('hidden');
    document.body.classList.remove('quotes-open');
    return renderQuoteArchiveMain(app);
  };
  const bindQuotesArchive = () => {
    const button = document.getElementById('btn-archived-quotes');
    if (!button || button.dataset.quotesArchiveClickBound === '1') return;
    button.dataset.quotesArchiveClickBound = '1';
    button.addEventListener('click', event => {
      event.preventDefault();
      openQuotesArchive(window.app);
    });
  };
  bindQuotesArchive();
  new MutationObserver(bindQuotesArchive).observe(document.documentElement, { childList: true, subtree: true });
  const bindCreateQuote = () => {
    const button = document.getElementById('btn-create-quote');
    if (!button || button.dataset.createQuoteClickBound === '1') return;
    button.dataset.createQuoteClickBound = '1';
    button.removeAttribute('onclick');
    button.addEventListener('click', event => {
      event.preventDefault();
      const app = window.app;
      const openForm = typeof app?.openQuoteForm === 'function' ? app.openQuoteForm : app?.constructor?.prototype?.openQuoteForm;
      if (typeof openForm !== 'function') return;
      quickQuoteReturnView = readCurrentView(app);
      openForm.call(app);
    });
  };
  bindCreateQuote();
  new MutationObserver(bindCreateQuote).observe(document.documentElement, { childList: true, subtree: true });
  const install = () => {
    const app = window.app, proto = app?.constructor?.prototype;
    if (!app || !proto || app.__independentOrderViews55 || !app.__quoteModule44 || !app.__mobileClientModule47) return false;
    app.__independentOrderViews55 = true;
    const clearLegacyQuotesWindow = () => {
      document.getElementById('quotes-shell')?.classList.add('hidden');
      document.body.classList.remove('quotes-open');
    };
    const setView = (instance, view, closeLegacyQuotes = true) => {
      const needsTeamPresence = ['active', 'archived'].includes(view);
      if (needsTeamPresence) instance.startPresenceListenerForCurrentRole?.();
      else instance.stopPresenceRealtimeListener?.();
      // The reports module shares the legacy archived-orders navigation slot.
      // Every non-reports route must explicitly clear its active flag so late
      // Firestore/order renders cannot restore Reports over the selected view.
      if (view !== 'reports') instance.technicalReportsArchiveOpen = false;
      instance.showDocumentControl = view === 'invoices';
      instance.quoteArchiveInlineOpen = view === 'quotes';
      instance.clientsDirectoryOpen = view === 'clients';
      instance.showArchivedTasks = view === 'archived';
      instance.quoteConsolidationOpen = false;
      if (closeLegacyQuotes) clearLegacyQuotesWindow();
      setHostVisibility('tasks-container', ['active', 'archived'].includes(view), null);
      setHostVisibility('clients-view-container', view === 'clients');
      setHostVisibility('quotes-view-container', view === 'quotes');
      setHostVisibility('reports-view-container', view === 'reports');
      setHostVisibility('archived-documents-panel', view === 'invoices');
    };
    const syncNav = instance => {
      const nav = document.getElementById('orders-view-navigation');
      if (!nav) return;
      const reportsOpen = Boolean(instance.technicalReportsArchiveOpen && !instance.showDocumentControl && !instance.clientsDirectoryOpen && !instance.quoteArchiveInlineOpen && !instance.quoteConsolidationOpen && !instance.showArchivedTasks);
      const view = reportsOpen ? 'reports' : instance.showDocumentControl ? 'invoices' : instance.clientsDirectoryOpen ? 'clients' : instance.quoteArchiveInlineOpen ? 'quotes' : instance.showArchivedTasks ? 'archived' : 'active';
      nav.dataset.currentView = view;
      nav.querySelectorAll('[data-order-view], #btn-archived-quotes').forEach(button => {
        const key = button.dataset.orderView || (button.id === 'btn-archived-quotes' ? 'quotes' : '');
        const selected = key === view;
        button.classList.toggle('is-current', selected);
        button.setAttribute('aria-current', selected ? 'page' : 'false');
        button.setAttribute('aria-pressed', String(selected));
      });
      const quotes = nav.querySelector('#btn-archived-quotes');
      if (quotes) { quotes.classList.remove('hidden'); quotes.removeAttribute('aria-hidden'); quotes.tabIndex = 0; }
    };
    const restoreActiveView = instance => {
      const reports = Boolean(instance.technicalReportsArchiveOpen && !instance.showDocumentControl && !instance.clientsDirectoryOpen && !instance.quoteArchiveInlineOpen && !instance.quoteConsolidationOpen && !instance.showArchivedTasks);
      const view = instance.showDocumentControl ? 'invoices'
        : reports ? 'reports'
        : instance.clientsDirectoryOpen ? 'clients'
        : instance.quoteArchiveInlineOpen ? 'quotes'
        : instance.showArchivedTasks ? 'archived' : 'active';
      setHostVisibility('tasks-container', ['active', 'archived'].includes(view), null);
      setHostVisibility('clients-view-container', view === 'clients');
      setHostVisibility('quotes-view-container', view === 'quotes');
      setHostVisibility('reports-view-container', view === 'reports');
      setHostVisibility('archived-documents-panel', view === 'invoices');
      // #empty-state is a sibling of #tasks-container, not part of an order
      // view host. renderTasks() can unhide it during a background snapshot;
      // keep the generic Orders empty state out of every independent module.
      if (!['active', 'archived'].includes(view)) document.getElementById('empty-state')?.classList.add('hidden');
      const title = document.getElementById('orders-view-title');
      if (title) title.textContent = ({ active: 'Órdenes de trabajo', archived: 'Órdenes archivadas', clients: 'Clientes', quotes: 'Cotizaciones archivadas', reports: 'Informes realizados', invoices: 'Consolidado' })[view];
      const count = document.getElementById('filtered-count');
      count?.classList.toggle('hidden', ['clients', 'quotes', 'reports', 'invoices'].includes(view));
      syncNav(instance);
    };
    const originalCloseQuotes = app.closeQuotes;
    if (typeof originalCloseQuotes === 'function' && !originalCloseQuotes.__restoreQuickQuoteContext55) {
      const closeQuotesWithContext = function (...args) {
        const result = originalCloseQuotes.apply(this, args);
        const view = quickQuoteReturnView;
        if (view) {
          quickQuoteReturnView = null;
          this.technicalReportsArchiveOpen = view === 'reports';
          this.showDocumentControl = view === 'invoices';
          this.clientsDirectoryOpen = view === 'clients';
          this.quoteArchiveInlineOpen = view === 'quotes';
          this.showArchivedTasks = view === 'archived';
          this.quoteConsolidationOpen = false;
          restoreActiveView(this);
        }
        return result;
      };
      closeQuotesWithContext.__restoreQuickQuoteContext55 = true;
      app.closeQuotes = closeQuotesWithContext;
    }
    const wrapView = (method, view) => {
      const original = proto[method];
      if (typeof original !== 'function' || original.__exclusiveView55) return;
      const wrapped = function (...args) {
        setView(this, view);
        const result = original.apply(this, args);
        if (view === 'invoices') this.showArchivedTasks = false;
        syncNav(this);
        return result;
      };
      wrapped.__exclusiveView55 = true;
      proto[method] = wrapped;
    };
    wrapView('showActiveOrdersView', 'active');
    wrapView('showArchivedOrdersView', 'archived');
    wrapView('openQuotesArchive', 'quotes');
    wrapView('openDocumentControl', 'invoices');
    app.openQuotesArchive = () => openQuotesArchive(app);
    // app-47 copied its methods onto the app instance. Remove that stale copy
    // so every navigation path uses this single prototype implementation.
    delete app.openClientsDirectory;
    delete app.renderClientsDirectory;
    delete app.filterClientDirectory;
    proto.openClientsDirectory = function () {
      if (this.currentUser?.role !== 'admin') return;
      setView(this, 'clients');
      this.clientsDirectoryOpen = true;
      this.showDocumentControl = false;
      this.quoteArchiveInlineOpen = false;
      this.showArchivedTasks = false;
      document.getElementById('archived-documents-panel')?.classList.add('hidden');
      this.startClientDirectorySync?.();
      this.renderClientsDirectory();
      syncNav(this);
    };
    // Background order snapshots still invoke renderTasks(). Its legacy body
    // unhides #tasks-container, so restore only the already-active module after
    // that render; never navigate or rerender another module here.
    if (typeof app.renderTasks === 'function' && !app.renderTasks.__isolatedModuleHosts55) {
      const renderTasks = app.renderTasks;
      const wrappedRenderTasks = function (...args) {
        const result = renderTasks.apply(this, args);
        // A render can be intentionally deferred while the pointer is held on
        // an order control. Do not let view restoration change the active DOM
        // until the deferred render actually runs after the click.
        if (this.__orderCardRenderDeferred) return result;
        restoreActiveView(this);
        return result;
      };
      wrappedRenderTasks.__isolatedModuleHosts55 = true;
      app.renderTasks = wrappedRenderTasks;
    }
    syncNav(app);
    restoreActiveView(app);
    return true;
  };
  if (!install()) {
    const timer = setInterval(() => { if (install()) clearInterval(timer); }, 50);
    setTimeout(() => clearInterval(timer), 15000);
  }
})();

(() => {
  'use strict';
  if (window.__serviPortonesNextGenV2Local) return;
  window.__serviPortonesNextGenV2Local = true;

  const iconPaths = {
    warehouse:'<path d="M3 10 12 3l9 7"/><path d="M5 9v11h14V9"/><path d="M9 20v-6h6v6"/><path d="M3 20h18"/>',
    clipboard:'<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5.5V4h6v1.5M8 10h8M8 14h8M8 18h5"/>',
    quote:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6M9 16h6"/>',
    report:'<path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5M8 14l2.2 2.2L16 11"/>',
    ledger:'<path d="M4 5h16v14H4z"/><path d="M8 5v14M12 9h5M12 13h5M12 17h5"/>',
    users:'<circle cx="9" cy="8" r="3"/><path d="M3.5 20v-1.5A4.5 4.5 0 0 1 8 14h2a4 4 0 0 1 3 1.2M16 5.5a3 3 0 0 1 0 5.8M16 14h1a4 4 0 0 1 4 4v2"/>',
    credits:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M7 14h4"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.1 1.9-1.8 1.8-1.9-1.1a8 8 0 0 1-1.5.6L15 20h-6l-.4-2.2a8 8 0 0 1-1.5-.6l-1.9 1.1-1.8-1.8 1.1-1.9a8 8 0 0 1-.6-1.5L2 12.7v-1.4l1.9-.4a8 8 0 0 1 .6-1.5L3.4 7.5l1.8-1.8 1.9 1.1a8 8 0 0 1 1.5-.6L9 4h6l.4 2.2a8 8 0 0 1 1.5.6l1.9-1.1 1.8 1.8-1.1 1.9a8 8 0 0 1 .6 1.5l1.9.4v1.4l-1.9.4a8 8 0 0 1-.7 1.9Z"/>',
    personEdit:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 9-5.2M15 17l4-4 2 2-4 4-3 1z"/>',
    camera:'<path d="M4 7h3l1.5-2h7L17 7h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    sliders:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
    logout:'<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
    bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    pending:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/>',
    progress:'<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
    complete:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    arrow:'<path d="M7 17 17 7M8 7h9v9"/>',
    calendarCheck:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M9 15l2 2 4-4"/>'
  };
  const ngIcon = (key, className = '') => `<svg class="ng-icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[key] || iconPaths.clipboard}</svg>`;

  const iconFor = button => {
    const key = button.dataset.orderView;
    if (key === 'active') return 'clipboard';
    if (key === 'reports' || key === 'archived') return 'report';
    if (key === 'invoices') return 'ledger';
    if (key === 'clients') return 'users';
    if (button.id === 'btn-archived-quotes') return 'quote';
    return 'circle';
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const parseDate = value => {
    const raw = String(value || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return match ? `${match[3]}-${match[2].padStart(2,'0')}-${match[1].padStart(2,'0')}` : '';
  };
  const scheduleRefresh = () => {
    if (window.__serviPortonesNextGenPending) return;
    window.__serviPortonesNextGenPending = true;
    requestAnimationFrame(() => {
      window.__serviPortonesNextGenPending = false;
      refresh();
    });
  };

  function createWorkspace(main) {
    if (main.querySelector('.ng-workspace')) return main.querySelector('.ng-workspace');
    const originalChildren = Array.from(main.children);
    const workspace = document.createElement('div');
    workspace.className = 'ng-workspace';
    workspace.innerHTML = `
      <aside class="ng-sidebar" aria-label="Navegación principal">
        <div class="ng-sidebar-top"><div class="ng-brand-mark">${ngIcon('warehouse')}</div><div><b>ServiPortones</b><small>OPERACIONES</small></div></div>
        <div class="ng-nav-caption">OPERACIÓN</div><div class="ng-nav-host"></div>
        <section class="ng-quick-actions" aria-label="Acciones principales"><div class="ng-quick-caption">ACCIONES RÁPIDAS</div><div class="ng-quick-list"></div></section>
        <div class="ng-sidebar-spacer"></div>
        <div class="ng-admin-caption">ADMINISTRACIÓN</div><div class="ng-admin-host"></div>
      </aside>
      <div class="ng-content">
        <section class="ng-top-alerts" aria-label="Alertas financieras y de mantenimiento"></section>
        <div class="ng-heading"><div><span class="ng-eyebrow">SERVIPORTONES</span><h1>Centro de operaciones</h1><p>Órdenes, equipo y actividad del día en un solo lugar.</p></div><div class="ng-heading-actions"></div></div>
        <div class="ng-stage"></div>
      </div>
      <aside class="ng-rail" aria-label="Equipo de trabajo y agenda"><section class="ng-rail-alerts"></section><section class="ng-team-rail"></section><section class="ng-agenda"><header><span class="ng-rail-icon">${ngIcon('calendar')}</span><div><h2>Agenda de hoy</h2><p data-ng-agenda-date></p></div><span class="ng-agenda-count" data-ng-agenda-count>0</span></header><div class="ng-agenda-list" data-ng-agenda-list></div></section></aside>`;
    main.replaceChildren(workspace);
    const stage = workspace.querySelector('.ng-stage');
    originalChildren.forEach(child => stage.appendChild(child));
    return workspace;
  }

  // Size the fixed alert area to the content column and reserve its original space.
  function ensureAlertNavigationOffset(workspace) {
    if (workspace.__alertNavigationOffset) return;
    const sidebar = workspace.querySelector('.ng-sidebar');
    const content = workspace.querySelector('.ng-content');
    const alerts = workspace.querySelector('.ng-top-alerts');
    if (!sidebar || !content || !alerts) return;
    const update = () => {
      const rect = content.getBoundingClientRect();
      const height = alerts.getBoundingClientRect().height;
      const values = {
        '--ng-mobile-nav-height': Math.ceil(sidebar.getBoundingClientRect().height) + 'px',
        '--ng-alert-left': rect.left + 'px',
        '--ng-alert-width': rect.width + 'px',
        '--ng-alert-space': (height > 0 ? height + 10 : 0) + 'px'
      };
      Object.entries(values).forEach(([name, value]) => {
        if (workspace.style.getPropertyValue(name) !== value) workspace.style.setProperty(name, value);
      });
    };
    update();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(update);
      [sidebar, content, alerts].forEach(element => observer.observe(element));
      workspace.__alertNavigationOffset = observer;
    } else {
      window.addEventListener('resize', update);
      workspace.__alertNavigationOffset = true;
    }
  }
  function ensureProfileMenu() {
    const profile = document.getElementById('header-presence-profile');
    const name = document.getElementById('header-user-name');
    if (!profile || !name) return;
    profile.classList.add('ng-profile-anchor');
    let menu = document.getElementById('ng-profile-menu');
    if (!menu) {
      name.setAttribute('role','button'); name.tabIndex = 0; name.setAttribute('aria-haspopup','menu');
      menu = document.createElement('div'); menu.id = 'ng-profile-menu'; menu.className = 'ng-profile-menu'; menu.hidden = true; menu.setAttribute('role','menu');
      menu.style.setProperty('width','176px','important');
      menu.style.setProperty('min-width','176px','important');
      menu.style.setProperty('max-width','calc(100vw - 24px)','important');
      menu.innerHTML = `<div class="ng-profile-menu-head"><span class="ng-profile-menu-avatar"></span><span><small>ADMINISTRADOR ACTUAL</small><b data-ng-menu-name>Administrador</b></span></div><div class="ng-admin-switch-list" data-ng-admin-switch-list></div>`;
      profile.appendChild(menu);
      const toggle = () => {
        if (window.app?.currentUser?.role !== 'admin') return;
        menu.hidden = !menu.hidden; name.setAttribute('aria-expanded',String(!menu.hidden));
        if (!menu.hidden) syncProfileMenu();
      };
      profile.dataset.adminSwitchMenuReady = 'true';
      profile.addEventListener('click', event => {
        if (event.target.closest('#ng-profile-menu,#admin-presence-control')) return;
        event.stopPropagation(); toggle();
      });
      profile.querySelector('.seasonal-worker-avatar')?.addEventListener('click', event => {
        if (window.app?.currentUser?.role !== 'admin') return;
        event.stopImmediatePropagation(); toggle();
      }, true);
      name.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); } });
      menu.addEventListener('click', event => {
        const option = event.target.closest('[data-ng-admin-switch]');
        if (!option) return;
        menu.hidden = true;
        const app = window.app;
        app?.selectAdminIdentity?.(Number(option.dataset.ngAdminSwitch));
      });
      document.addEventListener('click', event => { if (!menu.hidden && !profile.contains(event.target)) { menu.hidden = true; name.setAttribute('aria-expanded','false'); } });
      document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) { menu.hidden = true; name.setAttribute('aria-expanded','false'); name.focus(); } });
    }
  }

  function syncProfileMenu() {
    const app = window.app; const menu = document.getElementById('ng-profile-menu');
    const name = app?.getCurrentDisplayName?.() || 'Administrador';
    const photo = app?.getCurrentDisplayPhoto?.() || '';
    const label = menu?.querySelector('[data-ng-menu-name]'); if (label && label.textContent !== name) label.textContent = name;
    const avatar = menu?.querySelector('.ng-profile-menu-avatar');
    if (avatar && avatar.dataset.photo !== photo) { avatar.dataset.photo = photo; avatar.innerHTML = photo ? `<img src="${esc(photo)}" alt="">` : esc(name.charAt(0).toUpperCase()); }
    const options = menu?.querySelector('[data-ng-admin-switch-list]');
    const names = Array.isArray(app?.adminIdentityNames) ? app.adminIdentityNames : [];
    const activeName = app?.activeAdminName || name;
    const otherIndex = names.findIndex(identity => identity !== activeName);
    if (options) {
      const otherName = names[otherIndex] || '';
      const otherPhoto = otherName ? (app?.adminIdentityPhotos?.[otherName] || '') : '';
      const signature = `${activeName}|${otherIndex}|${otherName}|${otherPhoto}`;
      if (options.dataset.switchSignature !== signature) {
        options.dataset.switchSignature = signature;
        options.innerHTML = otherIndex < 0 ? '<span class="ng-admin-switch-empty">No hay otro administrador configurado</span>' : `<button type="button" role="menuitem" class="ng-admin-switch-option" data-ng-admin-switch="${otherIndex}"><span class="ng-admin-switch-avatar">${otherPhoto ? `<img src="${esc(otherPhoto)}" alt="">` : esc(otherName.charAt(0).toUpperCase())}</span><span><small>Cambiar a</small><b>${esc(otherName)}</b></span>${ngIcon('arrow')}</button>`;
      }
    }
  }

  function decorateNavigation(workspace) {
    const nav = document.getElementById('orders-view-navigation');
    const navHost = workspace.querySelector('.ng-nav-host');
    const adminHost = workspace.querySelector('.ng-admin-host');
    if (nav && navHost && nav.parentElement !== navHost) navHost.appendChild(nav);
    if (nav) {
      nav.querySelectorAll('[data-order-view], #btn-archived-quotes').forEach(button => {
        const icon = iconFor(button);
        const image = button.querySelector('img.orders-action-artwork');
        if (image) image.replaceWith(document.createRange().createContextualFragment(ngIcon(icon)));
        else { const current = button.querySelector(':scope > i[data-lucide], :scope > svg:not(.ng-icon), :scope > span[aria-hidden="true"]'); if (current) current.replaceWith(document.createRange().createContextualFragment(ngIcon(icon))); }
        button.classList.add('ng-nav-item');
      });
      nav.querySelectorAll('.orders-main-access-group,.orders-clients-access-group').forEach(group => group.classList.add('ng-nav-group'));
    }
    const credits = document.getElementById('admin-finance-entry');
    const settings = document.getElementById('btn-nav-settings');
    if (credits && adminHost && credits.parentElement !== adminHost) adminHost.appendChild(credits);
    const creditButton = credits?.querySelector('.credits-nav-button');
    if (creditButton && !creditButton.dataset.ngDecorated) {
      const label = creditButton.querySelector('span')?.textContent?.trim() || 'Créditos';
      creditButton.innerHTML = `${ngIcon('credits')}<span>${esc(label)}</span>`;
      creditButton.dataset.ngDecorated = 'true';
    }
    if (settings && adminHost && settings.parentElement !== adminHost) {
      settings.classList.add('ng-settings-link'); settings.removeAttribute('data-tooltip'); settings.title = 'Configuración';
      if (!settings.dataset.ngDecorated) { settings.innerHTML = `${ngIcon('settings')}<span>Configuración</span>`; settings.dataset.ngDecorated = 'true'; }
      adminHost.appendChild(settings);
    }
    const isAdmin = window.app?.currentUser?.role === 'admin';
    workspace.querySelector('.ng-nav-caption').hidden = !isAdmin;
    workspace.querySelector('.ng-admin-caption').hidden = !isAdmin;
    return nav;
  }

  function syncQuickActions(workspace) {
    const host = workspace.querySelector('.ng-quick-list');
    if (!host) return;
    const sources = [
      ['btn-assign-order-filter','plus','Asignar orden'],
      ['btn-create-quote','quote','Crear cotización'],
      ['btn-create-report','report','Realizar informe']
    ];
    sources.forEach(([id,icon,label]) => {
      const source = document.getElementById(id);
      if (!source) return;
      source.classList.add('ng-action-source');
      let proxy = host.querySelector(`[data-ng-action="${id}"]`);
      if (!proxy) {
        proxy = document.createElement('button');
        proxy.type = 'button'; proxy.className = 'ng-quick-action'; proxy.dataset.ngAction = id;
        proxy.innerHTML = `${ngIcon(icon)}<span>${label}</span><span class="ng-quick-arrow">›</span>`;
        proxy.addEventListener('click', () => {
          const currentSource = document.getElementById(id);
          if (!currentSource || currentSource.classList.contains('hidden')) return;
          currentSource.click();
        });
        host.appendChild(proxy);
      }
      proxy.hidden = source.classList.contains('hidden') || window.app?.currentUser?.role !== 'admin';
      proxy.setAttribute('aria-hidden',String(proxy.hidden));
      proxy.tabIndex = proxy.hidden ? -1 : 0;
    });
    const section = host.closest('.ng-quick-actions');
    if (section) section.hidden = !Array.from(host.children).some(button => !button.hidden);
  }

  function ensureQuickActionObserver(workspace) {
    if (workspace.dataset.ngQuickActionObserver === 'true') return;
    workspace.dataset.ngQuickActionObserver = 'true';
    const dashboard = document.getElementById('view-dashboard');
    const toolbar = document.getElementById('orders-toolbar');
    if (dashboard) new MutationObserver(records => {
      if (records.some(record => record.type === 'attributes' && record.attributeName === 'class')) scheduleRefresh();
    }).observe(dashboard,{attributes:true,attributeFilter:['class']});
    if (toolbar) new MutationObserver(records => {
      const reportAdded = records.some(record => [...record.addedNodes].some(node =>
        node.nodeType === Node.ELEMENT_NODE && (node.id === 'btn-create-report' || node.querySelector?.('#btn-create-report'))
      ));
      if (reportAdded) scheduleRefresh();
    }).observe(toolbar,{childList:true,subtree:true});
  }

  function ensureCreationModalCoordination(app) {
    if (!app || app.__ngCreationModalCoordination) return;
    app.__ngCreationModalCoordination = true;
    ensureWorkerReportScrollLock(app);
    const closeReport = () => {
      document.getElementById('technical-report-form-modal')?.classList.add('hidden');
      document.getElementById('technical-signature-modal')?.classList.add('hidden');
    };
    const closeTask = () => app.closeTaskModal?.();
    const closeQuotes = () => {
      app.closeQuotes?.();
      app.closeQuotePreview?.();
    };
    const coordinate = (method, before) => {
      const original = app[method];
      if (typeof original !== 'function' || original.__ngCreationModalCoordinated) return;
      const wrapped = function (...args) {
        before();
        return original.apply(this,args);
      };
      wrapped.__ngCreationModalCoordinated = true;
      app[method] = wrapped;
    };
    coordinate('openQuoteForm',() => { closeTask(); closeReport(); });
    coordinate('openTechnicalReportForm',() => { closeQuotes(); closeTask(); });
    coordinate('openNewTaskModal',() => { closeQuotes(); closeReport(); });
  }

  function ensureWorkerReportScrollLock(app) {
    if (!app || app.__ngWorkerReportScrollLock) return;
    app.__ngWorkerReportScrollLock = true;
    const modal = document.getElementById('modal-report');
    if (!modal) return;

    let savedScroll = null;
    let savedStyles = null;
    const captureStyle = (element, property) => ({
      value: element.style.getPropertyValue(property),
      priority: element.style.getPropertyPriority(property)
    });
    const restoreStyle = (element, property, saved) => {
      if (!saved?.value) element.style.removeProperty(property);
      else element.style.setProperty(property, saved.value, saved.priority);
    };
    const unlock = () => {
      if (!savedScroll) return;
      const body = document.body;
      document.documentElement.classList.remove('ng-worker-report-scroll-locked');
      body.classList.remove('ng-worker-report-scroll-locked');
      ['position','top','left','right','width','overflow','overscroll-behavior'].forEach(property => {
        restoreStyle(body, property, savedStyles.body[property]);
      });
      restoreStyle(document.documentElement, 'overflow', savedStyles.html.overflow);
      const { x, y } = savedScroll;
      savedScroll = null;
      savedStyles = null;
      window.scrollTo(x, y);
    };
    const sync = () => {
      const shouldLock = window.matchMedia('(max-width: 760px)').matches &&
        app.currentUser?.role !== 'admin' && !modal.classList.contains('hidden');
      if (!shouldLock) { unlock(); return; }
      if (savedScroll) return;

      const body = document.body;
      savedScroll = { x: window.scrollX, y: window.scrollY };
      savedStyles = {
        body: Object.fromEntries(['position','top','left','right','width','overflow','overscroll-behavior'].map(property => [property, captureStyle(body, property)])),
        html: { overflow: captureStyle(document.documentElement, 'overflow') }
      };
      document.documentElement.classList.add('ng-worker-report-scroll-locked');
      body.classList.add('ng-worker-report-scroll-locked');
      body.style.setProperty('position', 'fixed', 'important');
      body.style.setProperty('top', `${-savedScroll.y}px`, 'important');
      body.style.setProperty('left', '0', 'important');
      body.style.setProperty('right', '0', 'important');
      body.style.setProperty('width', '100%', 'important');
      body.style.setProperty('overflow', 'hidden', 'important');
      body.style.setProperty('overscroll-behavior', 'none', 'important');
      document.documentElement.style.setProperty('overflow', 'hidden', 'important');
    };

    const wrap = (method, after) => {
      const original = app[method];
      if (typeof original !== 'function' || original.__ngWorkerReportScrollLockWrapped) return;
      const wrapped = function (...args) {
        const result = original.apply(this, args);
        after();
        return result;
      };
      wrapped.__ngWorkerReportScrollLockWrapped = true;
      app[method] = wrapped;
    };
    wrap('openReportModal', sync);
    wrap('closeReportModal', unlock);
    new MutationObserver(sync).observe(modal, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', sync, { passive: true });
    window.visualViewport?.addEventListener('resize', sync, { passive: true });
  }

  function placeDashboardElements(main, workspace) {
    const stage = workspace.querySelector('.ng-stage');
    const teamRail = workspace.querySelector('.ng-team-rail');
    const railAlerts = workspace.querySelector('.ng-rail-alerts');
    const topAlerts = workspace.querySelector('.ng-top-alerts');
    const banner = document.getElementById('dashboard-banner');
    const toolbar = document.getElementById('orders-toolbar');
    const monitor = document.getElementById('section-technicians-monitor');
    const ordersSection = document.querySelector('#tasks-container')?.closest('section');
    const auditLog = document.getElementById('section-admin-audit-log');
    ordersSection?.classList.add('ng-orders-section');
    if (banner && banner.parentElement !== stage) stage.appendChild(banner);
    if (toolbar && toolbar.parentElement !== stage) stage.appendChild(toolbar);
    if (ordersSection && ordersSection.parentElement !== stage) stage.appendChild(ordersSection);
    if (auditLog && auditLog.parentElement !== stage) stage.appendChild(auditLog);
    if (monitor && monitor.parentElement !== teamRail) teamRail.appendChild(monitor);
    const teamTitle = teamRail?.querySelector('h2');
    if (teamTitle && teamTitle.textContent.trim() !== 'Equipo de trabajo') teamTitle.textContent = 'Equipo de trabajo';
    ['credits-reminder-bar','maintenance-reminder-bar'].forEach(id => {
      const bar = document.getElementById(id);
      if (bar && bar.parentElement !== topAlerts) topAlerts.appendChild(bar);
    });
    const isAdmin = window.app?.currentUser?.role === 'admin';
    workspace.classList.toggle('ng-admin-view',isAdmin);
    workspace.classList.toggle('ng-worker-view',!isAdmin);
  }

  function makeKanban(workspace) {
    const container = document.getElementById('tasks-container');
    const count = document.getElementById('filtered-count');
    if (!container) return;
    const cards = Array.from(container.querySelectorAll(':scope > .order-card'));
    if (!container.querySelector('.ng-kanban')) {
      const board = document.createElement('div'); board.className = 'ng-kanban';
      board.innerHTML = `<section class="ng-lane ng-lane-done" data-lane="done"><header><span class="ng-lane-symbol">${ngIcon('complete')}</span><div><h3>Realizadas</h3><small>Servicio completado</small></div><b data-lane-count>0</b></header><div class="ng-lane-cards"></div></section>
        <section class="ng-lane ng-lane-pending" data-lane="pending"><header><span class="ng-lane-symbol">${ngIcon('pending')}</span><div><h3>Pendientes</h3><small>Por iniciar</small></div><b data-lane-count>0</b></header><div class="ng-lane-cards"></div></section>
        <section class="ng-lane ng-lane-progress" data-lane="progress"><header><span class="ng-lane-symbol">${ngIcon('progress')}</span><div><h3>En proceso</h3><small>Trabajo activo</small></div><b data-lane-count>0</b></header><div class="ng-lane-cards"></div></section>
        <section class="ng-lane ng-lane-free" data-lane="free"><header><span class="ng-lane-symbol">${ngIcon('users')}</span><div><h3>Libres</h3><small>Disponibles para tomar</small></div><b data-lane-count>0</b></header><div class="ng-lane-cards"></div></section>`;
      container.replaceChildren(board);
    }
    const board = container.querySelector('.ng-kanban');
    if (!board) return;
    const app = window.app;
    const tasksById = new Map((app?.tasks || []).map(task => [String(task.id),task]));
    const laneFor = card => {
      if (card.classList.contains('order-status-completed')) return 'done';
      const task = tasksById.get(String(card.dataset.taskId));
      if (task && app?.isTaskFree?.(task)) return 'free';
      return card.classList.contains('order-status-in-progress') ? 'progress' : 'pending';
    };
    // Keep the lane sequence stable without moving already-positioned lanes.
    // appendChild() detaches and reinserts an existing node; doing that on every
    // refresh can cancel a pointer sequence before the browser emits its click.
    const laneOrder = ['done','pending','progress','free'];
    const orderedLanes = laneOrder
      .map(key => board.querySelector(`[data-lane="${key}"]`))
      .filter(Boolean);
    const currentLaneAt = index => Array.from(board.children).filter(child => child.matches('.ng-lane'))[index] || null;
    if (orderedLanes.some((lane, index) => currentLaneAt(index) !== lane)) {
      orderedLanes.forEach((lane, index) => {
        const current = currentLaneAt(index);
        if (current !== lane) board.insertBefore(lane, current);
      });
    }
    const lists = Object.fromEntries(['pending','progress','free','done'].map(key => [key,board.querySelector(`[data-lane="${key}"] .ng-lane-cards`)]));
    cards.forEach(card => {
      const laneCards = lists[laneFor(card)];
      if (laneCards && card.parentElement !== laneCards) laneCards.appendChild(card);
    });
    const admin = window.app?.currentUser?.role === 'admin';
    const mobileWorker = !admin && window.matchMedia('(max-width: 760px)').matches;
    ['pending','progress','free','done'].forEach(key => {
      const lane = board.querySelector(`[data-lane="${key}"]`);
      const laneCards = lane?.querySelectorAll('.order-card').length || 0;
      const n = lane?.querySelector('[data-lane-count]'); const laneCount = String(laneCards); if (n && n.textContent !== laneCount) n.textContent = laneCount;
      lane?.classList.toggle('ng-worker-lane-hidden', mobileWorker && (key === 'done' || laneCards === 0));
    });
    const boardCount = String(board.querySelectorAll('.order-card').length); if (count && count.textContent !== boardCount) count.textContent = boardCount;
    board.classList.toggle('is-worker-board',!admin);
    const activeAlternative = Boolean(app?.clientsDirectoryOpen || app?.quoteArchiveInlineOpen || app?.technicalReportsArchiveOpen || app?.showDocumentControl);
    board.hidden = activeAlternative || Boolean(window.app?.showArchivedTasks);
    workspace.classList.toggle('ng-alt-view',activeAlternative || Boolean(window.app?.showArchivedTasks));
  }

  function ensureWorkerReportTouchGuard(app) {
    if (!app || app.__ngWorkerReportTouchGuard) return;
    app.__ngWorkerReportTouchGuard = true;
    let touchStart = null;
    const active = () => window.matchMedia('(max-width: 760px)').matches &&
      app.currentUser?.role !== 'admin' &&
      !document.getElementById('modal-report')?.classList.contains('hidden');
    document.addEventListener('touchstart', event => {
      if (!active() || event.touches.length !== 1) { touchStart = null; return; }
      const touch = event.touches[0];
      touchStart = { x: touch.clientX, y: touch.clientY, scrollable: event.target instanceof Element ? event.target.closest('#modal-report>div:first-child>div.overflow-y-auto') : null };
    }, { capture: true, passive: true });
    document.addEventListener('touchmove', event => {
      if (!active() || !touchStart || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - touchStart.x;
      const dy = touch.clientY - touchStart.y;
      if (Math.abs(dx) > Math.abs(dy) && touchStart.scrollable) return;
      if (!touchStart.scrollable) {
        event.preventDefault();
        return;
      }
      const scrollable = touchStart.scrollable;
      const atTop = scrollable.scrollTop <= 0;
      const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1;
      if ((atTop && dy > 0) || (atBottom && dy < 0)) event.preventDefault();
    }, { capture: true, passive: false });
    document.addEventListener('touchend', () => { touchStart = null; }, { capture: true, passive: true });
    document.addEventListener('touchcancel', () => { touchStart = null; }, { capture: true, passive: true });
  }

  function renderAgenda(workspace) {
    const app = window.app; if (!app) return;
    const list = workspace.querySelector('[data-ng-agenda-list]');
    const count = workspace.querySelector('[data-ng-agenda-count]');
    const dateLabel = workspace.querySelector('[data-ng-agenda-date]');
    if (!list) return;
    const now = new Date(); const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    const formattedDate = new Intl.DateTimeFormat('es-CO',{weekday:'long',day:'numeric',month:'long'}).format(now);
    if (dateLabel && dateLabel.textContent !== formattedDate) dateLabel.textContent = formattedDate;
    const isAdmin = app.currentUser?.role === 'admin';
    const myName = String(app.getCurrentDisplayName?.() || app.currentUser?.username || '').trim().toLocaleLowerCase();
    const tasks = (app.tasks || []).filter(task => {
      if (parseDate(task.date) !== today || task.archivedAt || task.invoiceInConsolidated === true) return false;
      if (isAdmin) return true;
      const hidden = app.isTaskHiddenFromWorkers?.(task);
      const free = app.isTaskFree?.(task);
      const assigned = String(task.assignedTo || '').trim().toLocaleLowerCase() === myName;
      return !hidden && (free || assigned) && task.status !== 'REALIZADA';
    }).slice(0,8);
    const agendaCount = String(tasks.length); if (count && count.textContent !== agendaCount) count.textContent = agendaCount;
    const agendaKey = `${today}|${tasks.map(task => `${task.id}:${task.client}:${task.status}:${task.instructions || ''}:${task.description || ''}:${task.serviceType || ''}`).join('|')}`;
    if (list.dataset.agendaKey !== agendaKey) {
      list.dataset.agendaKey = agendaKey;
      list.innerHTML = tasks.length ? tasks.map(task => {
        const description = [task.instructions, task.description, task.serviceType]
          .map(value => String(value || '').trim())
          .find(value => value && !['Servicio', 'Servicio sin especificar'].includes(value)) || '';
        const descriptionAttribute = description ? `data-ng-agenda-description="${esc(`${task.client || 'Cliente'}\n${description} · ${task.id}`)}" aria-label="${esc(`${task.client || 'Cliente'}: ${description}`)}"` : '';
        return `<button type="button" class="ng-agenda-item" data-ng-open-order="${esc(task.id)}" ${descriptionAttribute}><span class="ng-agenda-time">${ngIcon('clock')}<small>HOY</small></span><span class="ng-agenda-copy"><b>${esc(task.client || 'Cliente')}</b><small>${esc(task.serviceType || 'Servicio')} · ${esc(task.id)}</small></span>${ngIcon('arrow','ng-agenda-arrow')}</button>`;
      }).join('') : `<div class="ng-agenda-empty"><span>${ngIcon('calendarCheck')}</span><b>Sin órdenes para hoy</b><small>La agenda se arma con las órdenes registradas para esta fecha.</small></div>`;
    }
    if (list.dataset.nextGenAgenda !== 'true') {
      list.dataset.nextGenAgenda = 'true';
      const tooltip = document.createElement('div');
      tooltip.className = 'ng-agenda-description-tooltip';
      tooltip.hidden = true;
      tooltip.setAttribute('role', 'tooltip');
      document.body.appendChild(tooltip);
      const hideTooltip = () => { tooltip.hidden = true; };
      const showTooltip = row => {
        const description = row?.dataset.ngAgendaDescription;
        if (!description) { hideTooltip(); return; }
        tooltip.textContent = description;
        tooltip.hidden = false;
        const bounds = row.getBoundingClientRect();
        const width = Math.min(230, window.innerWidth - 24);
        const left = Math.max(12, Math.min(bounds.right - width, window.innerWidth - width - 12));
        tooltip.style.width = `${width}px`;
        tooltip.style.left = `${left}px`;
        tooltip.style.top = '0px';
        const tooltipHeight = tooltip.getBoundingClientRect().height;
        const below = bounds.bottom + 6;
        const top = below + tooltipHeight <= window.innerHeight - 10
          ? below
          : Math.max(10, bounds.top - tooltipHeight - 6);
        tooltip.style.top = `${top}px`;
      };
      list.addEventListener('pointerover', event => {
        if (event.pointerType === 'touch') return;
        const row = event.target instanceof Element ? event.target.closest('[data-ng-open-order]') : null;
        if (row && !row.contains(event.relatedTarget)) showTooltip(row);
      });
      list.addEventListener('pointerout', event => {
        const row = event.target instanceof Element ? event.target.closest('[data-ng-open-order]') : null;
        if (row && !row.contains(event.relatedTarget)) hideTooltip();
      });
      list.addEventListener('focusin', event => {
        const row = event.target instanceof Element ? event.target.closest('[data-ng-open-order]') : null;
        if (row) showTooltip(row);
      });
      list.addEventListener('focusout', event => {
        if (!list.contains(event.relatedTarget)) hideTooltip();
      });
      list.addEventListener('click', event => {
        const row = event.target instanceof Element ? event.target.closest('[data-ng-open-order]') : null;
        hideTooltip();
        if (row) window.app?.viewOrderDetails?.(row.dataset.ngOpenOrder);
      });
      window.addEventListener('resize', hideTooltip, { passive: true });
    }
  }

  function ensureRenderTasksHook(target) {
    if (!target || typeof target.renderTasks !== 'function') return;
    if (target.renderTasks.__nextGenV2LocalRenderTasks) return;
    const original = target.renderTasks;
    const wrapped = function (...args) {
      const result = original.apply(this,args);
      // app-05 defers the order render while a card is being pressed. Do not
      // let the Kanban refresh move those same cards before the browser emits
      // the click; moving the pressed target can cancel the synthesized click.
      if (this.__orderCardRenderDeferred) return result;
      scheduleRefresh();
      return result;
    };
    wrapped.__nextGenV2LocalRenderTasks = true;
    target.renderTasks = wrapped;
  }

  function ensureModuleScrollReset() {
    if (window.__serviPortonesModuleScrollResetV2) return;
    window.__serviPortonesModuleScrollResetV2 = true;
    const scrollToStart = () => {
      const scroll = () => {
        window.scrollTo(0, 0);
        if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
        document.body.scrollTop = 0;
      };
      requestAnimationFrame(() => requestAnimationFrame(scroll));
    };
    // Window capture runs before the older document-level handlers, including
    // the reports/client routes that stop propagation. Let their navigation
    // finish, then start the newly selected module at the top.
    window.addEventListener('click', event => {
      if (!(event.target instanceof Element)) return;
      const destination = event.target.closest(
        '#orders-view-navigation [data-order-view], #orders-view-navigation #btn-archived-quotes, #admin-finance-entry, #btn-nav-settings'
      );
      if (destination) { scheduleRefresh(); scrollToStart(); }
    }, true);
  }

  function refresh() {
    const dashboard = document.getElementById('view-dashboard');
    const main = dashboard?.querySelector('main');
    if (!main || dashboard.classList.contains('hidden')) return;
    const workspace = createWorkspace(main);
    ensureAlertNavigationOffset(workspace);
    ensureQuickActionObserver(workspace);
    const app = window.app;
    ensureCreationModalCoordination(app);
    const isOrdersHome = Boolean(app && !(
      app.showDocumentControl || app.clientsDirectoryOpen || app.quoteArchiveInlineOpen ||
      app.quoteConsolidationOpen || app.technicalReportsArchiveOpen || app.showArchivedTasks
    ));
    workspace.classList.toggle('ng-orders-home', isOrdersHome);
    const header = dashboard.querySelector(':scope > header');
    if (header) {
      const nextHeaderHeight = `${Math.round(header.getBoundingClientRect().height)}px`;
      if (dashboard.style.getPropertyValue('--ng-header-height') !== nextHeaderHeight) dashboard.style.setProperty('--ng-header-height',nextHeaderHeight);
    }
    decorateNavigation(workspace);
    syncQuickActions(workspace);
    placeDashboardElements(main,workspace);
    makeKanban(workspace);
    renderAgenda(workspace);
    ensureProfileMenu(); syncProfileMenu();
    // Avoid notifying the dashboard observer when the class is already present.
    if (!dashboard.classList.contains('ng-nextgen-ready')) dashboard.classList.add('ng-nextgen-ready');
  }

  function install() {
    if (!window.app || !document.getElementById('view-dashboard')) return false;
    // app-55/app-80 wrap renderTasks on the app instance. Keep this hook on
    // that final method so a Firestore refresh cannot restore the legacy list.
    ensureRenderTasksHook(window.app);
    ensureModuleScrollReset();
    ensureWorkerReportTouchGuard(window.app);
    const dashboard = document.getElementById('view-dashboard');
    // Keep authentication completely on the published path. The local layout
    // must not wrap renderTasks or attach observers until login has succeeded.
    if (dashboard.classList.contains('hidden')) return false;
    refresh();
    return true;
  }
  function waitForDashboard() {
    if (install()) return;
    const dashboard = document.getElementById('view-dashboard');
    if (!dashboard || typeof MutationObserver !== 'function') return;
    const observer = new MutationObserver(() => {
      if (!dashboard.classList.contains('hidden') && install()) observer.disconnect();
    });
    observer.observe(dashboard, { attributes: true, attributeFilter: ['class'] });
    if (!dashboard.classList.contains('hidden') && install()) observer.disconnect();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForDashboard, { once: true });
  } else {
    waitForDashboard();
  }
})();

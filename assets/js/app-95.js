(() => {
  'use strict';

  // Menú independiente para cambiar el responsable desde la tarjeta.
  // No reemplaza botones ni modifica el despachador existente de Órdenes.
  if (window.__orderAssigneeQuickMenu95) return;
  const root = document.getElementById('tasks-container');
  if (!root) return;
  window.__orderAssigneeQuickMenu95 = true;

  let menu = null;
  let anchor = null;
  let saving = false;

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const closeMenu = () => {
    if (anchor) anchor.setAttribute('aria-expanded', 'false');
    menu?.remove();
    menu = null;
    anchor = null;
  };

  const restoreLocalTasks = app => {
    try { window.localStorage.setItem('portonpro_tasks_v4', JSON.stringify(app.tasks)); } catch (_) {}
  };

  const activeWorkers = app => {
    const unique = new Map();
    (Array.isArray(app?.workers) ? app.workers : []).forEach(worker => {
      if (!worker || worker.active === false || worker.deleted === true || worker.deletedAt) return;
      const name = String(worker.fullName || worker.username || '').trim();
      if (!name) return;
      const key = String(worker.id || worker.username || name).trim().toLocaleLowerCase();
      if (!unique.has(key)) unique.set(key, { id: String(worker.id || ''), name });
    });
    return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  };

  const positionMenu = (element, trigger) => {
    const bounds = trigger.getBoundingClientRect();
    const width = Math.min(230, window.innerWidth - 16);
    element.style.width = `${width}px`;
    element.style.left = `${Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8))}px`;
    element.style.top = '8px';
    const height = element.getBoundingClientRect().height;
    const below = bounds.bottom + 5;
    element.style.top = `${below + height <= window.innerHeight - 8 ? below : Math.max(8, bounds.top - height - 5)}px`;
  };

  const openMenu = trigger => {
    const app = window.app;
    if (!app || app.currentUser?.role !== 'admin') return;
    if (anchor === trigger && menu) return closeMenu();
    closeMenu();
    anchor = trigger;
    anchor.setAttribute('aria-expanded', 'true');
    const card = trigger.closest('.order-card[data-task-id]');
    if (!card) return closeMenu();
    const taskId = String(card.dataset.taskId || '');
    const task = (app.tasks || []).find(item => String(item?.id) === taskId);
    if (!task) return closeMenu();

    const assignedName = String(task.assignedTo || '').trim().toLocaleLowerCase();
    const selectedWorkerId = String(task.assignedWorkerId || '');
    const options = [
      ...activeWorkers(app).map(worker => ({ value: worker.id ? `worker:${worker.id}` : `name:${worker.name}`, label: worker.name, kind: 'worker' })),
      { value: 'LIBRE', label: 'Libre - Disponible', kind: 'free' },
      { value: 'NO_VISIBLE_WORKERS', label: 'No visible', kind: 'hidden' }
    ];
    menu = document.createElement('div');
    menu.className = 'order-assignee-quick-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', `Cambiar responsable de ${taskId}`);
    menu.dataset.taskId = taskId;
    menu.innerHTML = options.map(option => {
      const selected = option.kind === 'free'
        ? app.isTaskFree?.(task) === true
        : option.kind === 'hidden'
          ? app.isTaskHiddenFromWorkers?.(task) === true
          : option.value.startsWith('worker:')
            ? selectedWorkerId === option.value.slice(7) || (!selectedWorkerId && assignedName === option.label.toLocaleLowerCase())
            : assignedName === option.label.toLocaleLowerCase();
      const avatar = option.kind === 'worker' ? option.label.trim().charAt(0).toLocaleUpperCase() : option.kind === 'free' ? '•' : '◌';
      return `<button type="button" role="menuitemradio" aria-checked="${selected}" class="order-assignee-quick-option${selected ? ' is-current' : ''}" data-assignee-kind="${option.kind}" data-assignee-choice="${escapeHtml(option.value)}"><span class="order-assignee-avatar" aria-hidden="true">${escapeHtml(avatar)}</span><span class="order-assignee-label">${escapeHtml(option.label)}</span>${selected ? '<span class="order-assignee-selected" aria-hidden="true"><i></i><b>✓</b></span>' : ''}</button>`;
    }).join('');
    document.body.appendChild(menu);
    menu.addEventListener('click', event => {
      const option = event.target instanceof Element ? event.target.closest('[data-assignee-choice]') : null;
      if (!option || !menu?.contains(option)) return;
      event.preventDefault();
      event.stopPropagation();
      updateAssignment(menu.dataset.taskId, option.dataset.assigneeChoice || '');
    });
    positionMenu(menu, trigger);
    menu.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
  };

  const updateAssignment = async (taskId, value) => {
    const app = window.app;
    if (!app || app.currentUser?.role !== 'admin' || saving) return;
    const task = (app.tasks || []).find(item => String(item?.id) === String(taskId));
    if (!task) return closeMenu();
    const previousTasks = app.tasks.map(item => ({ ...item }));
    const previousAssignee = String(task.assignedTo || '').trim();
    let nextAssignee = value;
    let worker = null;
    if (value.startsWith('worker:')) {
      const workerId = value.slice(7);
      worker = activeWorkers(app).find(item => item.id === workerId) || null;
    } else if (value.startsWith('name:')) {
      const workerName = value.slice(5);
      worker = activeWorkers(app).find(item => item.name === workerName) || null;
    }
    if ((value.startsWith('worker:') || value.startsWith('name:')) && !worker) {
      closeMenu();
      app.showToast?.('Ese trabajador ya no está activo. Abre nuevamente el menú.', 'info');
      return;
    }
    if (worker) nextAssignee = worker.name;
    if (previousAssignee === nextAssignee
      && Boolean(task.hiddenFromWorkers) === (nextAssignee === 'NO_VISIBLE_WORKERS')) return closeMenu();

    task.assignedTo = nextAssignee;
    task.hiddenFromWorkers = nextAssignee === 'NO_VISIBLE_WORKERS';
    task.assignedWorkerId = worker?.id || '';
    if (previousAssignee !== String(task.assignedTo || '').trim()) {
      delete task.claimedFromFree;
      delete task.claimedByWorkerId;
      delete task.claimedByWorkerName;
      delete task.assignedAt;
    }

    saving = true;
    closeMenu();
    try {
      const result = await app.saveTasks(true);
      if (!result?.ok) {
        app.tasks = previousTasks;
        restoreLocalTasks(app);
        app.renderTasks?.();
        return;
      }
      app.renderTasks?.();
      app.showToast?.(`Responsable actualizado: ${nextAssignee === 'LIBRE' ? 'Libre - Disponible' : nextAssignee === 'NO_VISIBLE_WORKERS' ? 'No visible' : nextAssignee}.`, 'success');
    } catch (error) {
      console.error('[ÓRDENES] No se pudo cambiar el responsable desde la tarjeta:', error);
      app.tasks = previousTasks;
      restoreLocalTasks(app);
      app.renderTasks?.();
      app.showToast?.('No se pudo actualizar el responsable. Inténtalo nuevamente.', 'error');
    } finally {
      saving = false;
    }
  };

  const decorateTriggers = () => {
    if (window.app?.currentUser?.role === 'admin') {
      root.querySelectorAll('.order-card[data-task-id]').forEach(card => {
        const selectors = [
          '.order-card-identity-actions .admin-order-technician-copy > strong',
          '.order-card-identity-actions > .admin-order-hidden-worker-label',
          '.order-card-identity-actions > .admin-order-free-label'
        ];
        card.querySelectorAll(selectors.join(',')).forEach(trigger => {
          const technicianBadge = trigger.closest('.admin-order-technician-inline');
          technicianBadge?.removeAttribute('title');
          technicianBadge?.querySelector('.admin-order-technician-avatar')?.removeAttribute('title');
          if (trigger.dataset.orderAssigneeTrigger !== 'true') {
            trigger.dataset.orderAssigneeTrigger = 'true';
            trigger.tabIndex = 0;
            trigger.setAttribute('role', 'button');
            trigger.setAttribute('aria-haspopup', 'menu');
            trigger.setAttribute('aria-expanded', 'false');
            trigger.setAttribute('aria-label', `Cambiar responsable de ${card.dataset.taskId}`);
          }
        });
      });
    }
    decorateOrderActionTooltips();
    stripWorkerTooltipLabels();
  };

  const decorateOrderActionTooltips = () => {
    const labels = [
      ['.admin-order-card-compact button[data-order-action="view"]', 'Ver orden'],
      ['.admin-order-card-compact .order-card-report-button', 'Registrar'],
      ['.admin-order-card-compact button[data-order-action="invoice"]', 'Gestión FE'],
      ['.admin-order-card-compact button[data-order-action="edit"]', 'Editar'],
      ['.admin-order-card-compact button[data-order-action="delete"]', 'Eliminar']
    ];
    labels.forEach(([selector, label]) => root.querySelectorAll(selector).forEach(button => {
      if (button.dataset.tooltipLabel !== label) button.dataset.tooltipLabel = label;
      if (button.dataset.professionalTooltip !== 'true') button.dataset.professionalTooltip = 'true';
      if (button.hasAttribute('title')) button.removeAttribute('title');
    }));
  };

  const stripWorkerTooltipLabels = () => {
    root.querySelectorAll('[data-order-assignee-trigger="true"], .admin-order-technician-inline, .admin-order-technician-avatar').forEach(element => {
      element.removeAttribute('title');
      element.removeAttribute('data-professional-tooltip');
      delete element.dataset.tooltipLabel;
    });
  };

  root.addEventListener('click', event => {
    const trigger = event.target instanceof Element ? event.target.closest('[data-order-assignee-trigger="true"]') : null;
    if (trigger && root.contains(trigger)) {
      event.preventDefault();
      event.stopPropagation();
      openMenu(trigger);
      return;
    }
  });

  root.addEventListener('keydown', event => {
    const trigger = event.target instanceof Element ? event.target.closest('[data-order-assignee-trigger="true"]') : null;
    if (trigger && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openMenu(trigger);
    }
  });

  window.addEventListener('click', event => {
    if (!menu) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target && (menu.contains(target) || target.closest('[data-order-assignee-trigger="true"]'))) return;
    closeMenu();
  }, true);

  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !menu) return;
    event.preventDefault();
    const previousAnchor = anchor;
    closeMenu();
    previousAnchor?.focus({ preventScroll: true });
  });

  window.addEventListener('resize', () => { if (menu && anchor) positionMenu(menu, anchor); }, { passive: true });
  window.addEventListener('scroll', () => { if (menu && anchor) positionMenu(menu, anchor); }, { passive: true, capture: true });

  decorateTriggers();
  new MutationObserver(records => {
    decorateTriggers();
  }).observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['title', 'data-professional-tooltip', 'data-tooltip-label']
  });
})();

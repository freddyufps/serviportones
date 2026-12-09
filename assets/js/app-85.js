(() => {
  'use strict';

  // Delegate from window capture so order actions are handled before any
  // document-level capture/bubble router can consume the click. Cards may be
  // re-rendered or moved between Kanban lanes, so resolve the live target.
  if (window.__serviPortonesOrderActions85) return;
  const root = document.getElementById('tasks-container');
  if (!root) return;
  window.__serviPortonesOrderActions85 = true;

  const getTask = id => (window.app?.tasks || []).find(item => String(item?.id) === String(id));
  const safelyRun = (action, id, operation) => {
    try {
      const result = operation();
      if (result && typeof result.then === 'function') {
        result.catch(error => {
          console.error(`[ÓRDENES] Falló ${action} de ${id}`, error);
          window.app?.showToast?.('No se pudo completar la acción. Inténtalo nuevamente.', 'error');
        });
      }
    } catch (error) {
      console.error(`[ÓRDENES] Falló ${action} de ${id}`, error);
      window.app?.showToast?.('No se pudo completar la acción. Inténtalo nuevamente.', 'error');
    }
  };

  const findButton = target => {
    const button = target instanceof Element ? target.closest('#tasks-container button[data-order-action]') : null;
    return button && root.contains(button) ? button : null;
  };
  const dispatch = (button, action = button?.dataset.orderAction, id = '') => {
    const app = window.app;
    if (!app || !button || !action) return;
    id ||= button.dataset.orderId || button.closest('.order-card[data-task-id]')?.dataset.taskId || '';
    const task = getTask(id);
    switch (action) {
      case 'view':
        safelyRun(action, id, () => typeof app.viewOrderDetails === 'function'
          ? app.viewOrderDetails(id)
          : app.openPaymentOrderPreview?.(id));
        return;
      case 'report': safelyRun(action, id, () => app.openReportModal?.(id)); return;
      case 'take': safelyRun(action, id, () => app.takeFreeOrder?.(id)); return;
      case 'start': safelyRun(action, id, () => app.startTaskWork?.(id, button)); return;
      case 'release': safelyRun(action, id, () => app.releaseFreeOrder?.(id)); return;
      case 'invoice': safelyRun(action, id, () => app.openOrderInvoiceNumber?.(id)); return;
      case 'unarchive': safelyRun(action, id, () => app.unarchiveCompletedTask?.(id)); return;
      case 'edit': safelyRun(action, id, () => app.openEditTaskModal?.(id)); return;
      case 'delete': safelyRun(action, id, () => app.deleteTask?.(id)); return;
      case 'expand': safelyRun(action, id, () => app.toggleWorkerOrderCard?.(button)); return;
      case 'waze': safelyRun(action, id, () => app.openWazeNavigation?.(task?.address || task?.serviceLocation || '')); return;
      case 'maps': safelyRun(action, id, () => app.openGoogleMapsNavigation?.(task?.address || task?.serviceLocation || '')); return;
    }
  };

  // Use the browser's single canonical activation event. Dispatching from
  // pointerup opens overlays before the browser synthesizes click; that click
  // can then land on the new overlay and close it immediately. The task module
  // defers card replacement through the native click, so this delegated handler
  // receives the same event for mouse, touch, and keyboard activation.
  window.addEventListener('click', event => {
    const button = findButton(event.target);
    if (!button || button.disabled || event.button !== 0) return;

    event.preventDefault();
    event.stopPropagation();
    dispatch(button);
  }, true);
})();

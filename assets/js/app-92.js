(() => {
  'use strict';

  function closeQuickActionWindows() {
    const instance = window.app;
    instance?.closeTaskModal?.();
    instance?.closeReportModal?.();
    instance?.closeQuotes?.();
    instance?.closeQuotePreview?.();

    [
      'modal-task-form',
      'modal-report',
      'quotes-shell',
      'quote-preview-shell',
      'technical-report-form-modal',
      'technical-signature-modal'
    ].forEach(id => document.getElementById(id)?.classList.add('hidden'));

    document.body.classList.remove('quotes-open');
  }

  window.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const target = event.target;
    const employeeBubble = document.getElementById('employee-create-card');
    const employeeEditBubble = document.getElementById('employee-edit-bubble');
    const insideEmployeeBubble = target.closest('#employee-create-card .employee-edit-bubble-card, #employee-edit-bubble .employee-edit-bubble-card');
    if (employeeBubble && !insideEmployeeBubble) window.app?.closeCreateWorkerCard?.();
    if (employeeEditBubble && !insideEmployeeBubble) window.app?.closeEmployeeEditBubble?.();
    const settings = document.getElementById('modal-settings');
    if (settings && !settings.classList.contains('hidden') && !target.closest('#modal-settings, #employee-create-card .employee-edit-bubble-card, #employee-edit-bubble .employee-edit-bubble-card')) {
      window.app?.closeSettingsModal?.();
      settings.classList.add('hidden');
    }
    const credits = document.getElementById('credits-module-root');
    if (credits && !credits.hidden && !target.closest('#credits-module-root')) {
      credits.querySelector('.credits-close-button')?.click();
    }
    if (!target.closest(
      '#btn-nav-settings, #btn-nav-credits, #btn-nav-advances, .ng-quick-action, ' +
      '#orders-view-navigation [data-order-view], ' +
      '#orders-view-navigation #btn-archived-quotes'
    )) return;
    closeQuickActionWindows();
  }, true);
})();

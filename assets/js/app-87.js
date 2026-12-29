(() => {
  'use strict';

  // Visual feedback only: never prevent, stop, or dispatch the original click.
  const actionSelectors = [
    '#payment-table-area .payment-view-order-button',
    '#payment-table-area .payment-edit-order-button',
    '#payment-table-area .payment-edit-button',
    '#payment-table-area .payment-internal-note-action',
    '#archived-documents-panel .payment-view-order-button',
    '#archived-documents-panel .payment-edit-order-button',
    '#archived-documents-panel .payment-edit-button',
    '#archived-documents-panel .payment-internal-note-action'
  ];
  const actions = actionSelectors.join(',');
  const selectedActions = actionSelectors.map(selector => `${selector}.is-selected`).join(',');
  const tooltipSelectors = [
    ...actionSelectors,
    '#payment-table-area .maintenance-reminder-action',
    '#archived-documents-panel .maintenance-reminder-action'
  ];
  const tooltipTargets = tooltipSelectors.join(',');
  const tooltip = document.createElement('div');
  tooltip.className = 'payment-action-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.hidden = true;
  document.body.appendChild(tooltip);
  let activeButton = null;
  let waitForDialog = null;
  let dialogObserver = null;
  let clearTimer = 0;

  const clearSelection = () => {
    clearTimeout(clearTimer);
    waitForDialog?.disconnect();
    dialogObserver?.disconnect();
    waitForDialog = null;
    dialogObserver = null;
    document.querySelectorAll(selectedActions).forEach(button => {
      button.classList.remove('is-selected');
      button.classList.add('is-dismissed');
      requestAnimationFrame(() => {
        if (!button.isConnected) return;
        if (!button.matches(':hover')) button.classList.remove('is-dismissed');
      });
    });
    activeButton = null;
  };

  const hideTooltip = button => {
    tooltip.hidden = true;
    if (button?.dataset.spActionTooltip) {
      button.setAttribute('title', button.dataset.spActionTooltip);
      delete button.dataset.spActionTooltip;
    }
  };

  const isDialogDismissal = target => target instanceof Element && (
    Boolean(target.closest('#payment-order-preview [data-order-preview-close], #payment-internal-note-dialog [data-note-close], #payment-invoice-dialog [data-invoice-close], #payment-value-dialog [data-value-close], #payment-deposit-dialog [data-deposit-close], #modal-task-form button[onclick*="closeTaskModal"]')) ||
    ['#payment-order-preview', '#payment-internal-note-dialog', '#payment-invoice-dialog', '#payment-value-dialog', '#payment-deposit-dialog', '#modal-task-form'].some(selector => target === document.querySelector(selector))
  );

  window.addEventListener('pointerover', event => {
    const button = event.target instanceof Element ? event.target.closest(tooltipTargets) : null;
    if (!button || (event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) return;
    const label = button.dataset.spActionTooltip || button.getAttribute('title');
    if (!label) return;
    button.dataset.spActionTooltip = label;
    button.removeAttribute('title');
    tooltip.textContent = label;
    tooltip.hidden = false;
    const rect = button.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - tooltip.offsetWidth - 8, rect.left + rect.width / 2 - tooltip.offsetWidth / 2));
    const top = rect.bottom + tooltip.offsetHeight + 8 <= window.innerHeight
      ? rect.bottom + 8
      : Math.max(8, rect.top - tooltip.offsetHeight - 8);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(8, top)}px`;
  }, true);

  window.addEventListener('pointerout', event => {
    const button = event.target instanceof Element ? event.target.closest(tooltipTargets) : null;
    if (!button || (event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) return;
    hideTooltip(button);
    button.classList.remove('is-dismissed');
  }, true);

  const dialogFor = button => {
    if (button.matches('.payment-view-order-button')) return '#payment-order-preview';
    if (button.matches('.payment-internal-note-action')) return '#payment-internal-note-dialog';
    if (button.matches('.payment-edit-order-button')) return '#modal-task-form';
    if (button.hasAttribute('data-payment-deposit-edit')) return '#payment-deposit-dialog';
    if (button.hasAttribute('data-payment-value-edit')) return '#payment-value-dialog';
    if (button.hasAttribute('data-payment-edit')) return '#payment-invoice-dialog';
    return null;
  };

  const watchDialog = (button, selector) => {
    let opened = false;
    const attach = dialog => {
      if (!dialog || activeButton !== button) return false;
      waitForDialog?.disconnect();
      waitForDialog = null;
      opened = !dialog.classList.contains('hidden');
      dialogObserver = new MutationObserver(() => {
        if (!dialog.isConnected) { clearSelection(); return; }
        if (!dialog.classList.contains('hidden')) opened = true;
        else if (opened) clearSelection();
      });
      dialogObserver.observe(dialog, { attributes: true, attributeFilter: ['class'] });
      return true;
    };

    if (attach(document.querySelector(selector))) return;
    waitForDialog = new MutationObserver(() => {
      if (attach(document.querySelector(selector))) return;
    });
    waitForDialog.observe(document.body, { childList: true, subtree: true });
    clearTimer = setTimeout(() => {
      if (activeButton === button && !opened) clearSelection();
    }, 1500);
  };

  window.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest(actions) : null;
    if (!button) {
      hideTooltip();
      if (activeButton && (isDialogDismissal(event.target) || (event.target instanceof Element && event.target.closest('button')))) clearSelection();
      return;
    }
    if (button.disabled) return;
    hideTooltip(button);
    clearSelection();
    button.classList.remove('is-dismissed');
    button.classList.add('is-selected');
    const selector = dialogFor(button);
    if (selector) {
      activeButton = button;
      watchDialog(button, selector);
    }
  }, true);

  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && activeButton) clearSelection();
  }, true);

  window.addEventListener('pagehide', clearSelection);
})();

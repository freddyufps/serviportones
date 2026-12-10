(function () {
  if (typeof PortonProApp === 'undefined' || PortonProApp.prototype.__documentControlInstalled) return;
  PortonProApp.prototype.__documentControlInstalled = true;

  const paymentTableInteraction = { pointerDown: false, pendingRender: false, releaseTimer: null, instance: null };
  const finishPaymentTablePointerInteraction = () => {
    clearTimeout(paymentTableInteraction.releaseTimer);
    // Let the browser deliver the click synthesized after pointerup before a
    // Firestore refresh replaces the row that received pointerdown.
    paymentTableInteraction.releaseTimer = setTimeout(() => {
      paymentTableInteraction.pointerDown = false;
      if (!paymentTableInteraction.pendingRender) return;
      paymentTableInteraction.pendingRender = false;
      const instance = paymentTableInteraction.instance || window.app;
      paymentTableInteraction.instance = null;
      instance?.renderDocumentControlRecords?.();
    }, 80);
  };
  document.addEventListener('pointerdown', event => {
    if (!event.target?.closest?.('#archived-documents-panel #payment-table-area button')) return;
    clearTimeout(paymentTableInteraction.releaseTimer);
    paymentTableInteraction.pointerDown = true;
  }, true);
  document.addEventListener('pointerup', () => {
    if (paymentTableInteraction.pointerDown) finishPaymentTablePointerInteraction();
  }, true);
  document.addEventListener('pointercancel', () => {
    if (paymentTableInteraction.pointerDown) finishPaymentTablePointerInteraction();
  }, true);

  const DAY = 86400000;
  const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]);
  const hasInvoice = task => Boolean(String(task?.invoiceNumber || '').trim());
  const completionTime = task => {
    const numeric = Number(task?.completedAtMs || 0);
    if (numeric > 0) return numeric;
    const due = Number(task?.paymentDueAt || 0);
    if (due > 0) return due - 30 * DAY;
    const display = String(task?.completedAt || '');
    const match = display.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (match) return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1])).getTime();
    const iso = String(task?.date || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date(iso + 'T12:00:00').getTime();
    return 0;
  };
  const dateLabel = task => {
    const stamp = completionTime(task);
    return stamp ? new Intl.DateTimeFormat('es-CO', { day:'2-digit', month:'2-digit', year:'numeric' }).format(new Date(stamp)) : '—';
  };
  const dateMonth = task => {
    const stamp = completionTime(task);
    if (stamp) { const d = new Date(stamp); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; }
    return String(task?.date || '').slice(0, 7);
  };
  const statusOf = task => { const saved = String(task?.paymentStatus || '').toUpperCase(); return ['PAGADA', 'PENDIENTE', 'GARANTIA'].includes(saved) ? saved : hasInvoice(task) ? 'PAGADA' : 'PENDIENTE'; };
  const balanceOf = task => statusOf(task) !== 'PENDIENTE' ? 0 : Math.max(0, (Number(task?.workValue) || 0) - depositOf(task));
  const currencyLabel = value => value === null || value === undefined || value === '' ? '—' : new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(Number(value) || 0);
  const depositRecordValue = value => {
    if (value && typeof value === 'object') {
      for (const key of ['amount', 'value', 'depositAmount', 'abono', 'valor', 'paid']) {
        if (value[key] !== undefined) return depositRecordValue(value[key]);
      }
      return 0;
    }
    const direct = Number(value);
    if (Number.isFinite(direct)) return Math.max(0, direct);
    const parsed = Number(String(value ?? '').replace(/[^\d-]/g, ''));
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  };
  const depositHistoryOf = task => {
    for (const key of ['depositHistory', 'paymentHistory', 'payments', 'abonos', 'historialAbonos']) {
      if (Array.isArray(task?.[key]) && task[key].length) return task[key];
    }
    return [];
  };
  const depositOf = task => {
    const direct = Math.max(...['depositAmount', 'deposit', 'advanceAmount', 'abono'].map(key => depositRecordValue(task?.[key])));
    if (direct > 0) return direct;
    return depositHistoryOf(task).reduce((sum, entry) => sum + depositRecordValue(entry), 0);
  };
  const isZeroAmount = value => {
    if (value === null || value === undefined || String(value).trim() === '') return true;
    const direct = Number(value);
    if (Number.isFinite(direct)) return direct === 0;
    const normalized = String(value).replace(/[^\d-]/g, '');
    return normalized !== '' && Number(normalized) === 0;
  };
  const hasZeroFinancials = task => {
    // El dato determinante es el valor total guardado. El campo de factura puede
    // contener notas como “No se hizo factura”, que no representan un cobro.
    const savedBalance = ['balance', 'pendingBalance', 'balanceDue', 'saldo', 'saldoPendiente'].every(key => isZeroAmount(task?.[key]));
    const workValueIsSet = task?.workValue !== null && task?.workValue !== undefined && String(task.workValue).trim() !== '';
    return workValueIsSet && isZeroAmount(task.workValue) && depositOf(task) === 0 && balanceOf(task) === 0 && savedBalance;
  };
  const depositDateLabel = task => {
    const history = depositHistoryOf(task);
    let historyDate = '';
    for (let index = history.length - 1; index >= 0 && !historyDate; index--) {
      const entry = history[index];
      historyDate = entry && typeof entry === 'object' ? (entry.date || entry.depositDate || entry.paymentDate || entry.fecha || '') : '';
    }
    const value = task?.depositDate || task?.abonoDate || task?.advanceDate || historyDate || task?.createdAtMs || task?.createdAt || '';
    let date = null;
    if (value && typeof value.toDate === 'function') date = value.toDate();
    else if (typeof value === 'number' || /^\d+$/.test(String(value))) date = new Date(Number(value));
    else if (value) date = new Date(String(value).length === 10 ? `${value}T12:00:00` : value);
    if ((!date || !Number.isFinite(date.getTime())) && task?.date) date = new Date(`${task.date}T12:00:00`);
    return date && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'2-digit',year:'numeric'}).format(date) : '—';
  };
  const paymentId = task => 'pago_' + encodeURIComponent(String(task?.id || ''));
  let paymentClickDelegationInstalled = false;
  const installPaymentClickDelegation = () => {
    if (paymentClickDelegationInstalled) return;
    paymentClickDelegationInstalled = true;
    document.addEventListener('click', async event => {
      const trigger = event.target instanceof Element
        ? event.target.closest('#archived-documents-panel [data-payment-tab], #archived-documents-panel [data-payment-edit], #archived-documents-panel [data-payment-value-edit], #archived-documents-panel [data-payment-deposit-edit], #archived-documents-panel [data-payment-view], #archived-documents-panel [data-payment-order-edit], #archived-documents-panel [data-maintenance-reminder-toggle], #archived-documents-panel [data-payment-status-toggle], #archived-documents-panel [data-payment-back], #archived-documents-panel [data-payment-order]')
        : null;
      if (!trigger) return;
      const app = window.app;
      if (!app) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const panel = document.getElementById('archived-documents-panel');
      try {
        if (trigger.matches('[data-payment-tab]')) {
          const nextTab = ['TODO', 'PAGADA', 'GARANTIA'].includes(trigger.dataset.paymentTab) ? trigger.dataset.paymentTab : 'PENDIENTE';
          app.paymentActiveTab = nextTab;
          const dueFilter = panel?.querySelector('#payment-status-filter');
          if (dueFilter) { dueFilter.disabled = nextTab === 'PAGADA' || nextTab === 'GARANTIA'; if (dueFilter.disabled) dueFilter.value = 'TODAS'; }
          app.renderDocumentControlRecords();
          return;
        }
        if (trigger.matches('[data-payment-edit]')) return app.openOrderInvoiceNumber(trigger.dataset.paymentEdit);
        if (trigger.matches('[data-payment-value-edit]')) return app.openOrderPaymentValue(trigger.dataset.paymentValueEdit);
        if (trigger.matches('[data-payment-deposit-edit]')) return app.openOrderDeposit(trigger.dataset.paymentDepositEdit);
        if (trigger.matches('[data-payment-view]')) return app.openPaymentOrderPreview(trigger.dataset.paymentView);
        if (trigger.matches('[data-payment-order-edit]')) return app.openEditTaskModal(trigger.dataset.paymentOrderEdit);
        if (trigger.matches('[data-maintenance-reminder-toggle]')) return app.toggleMaintenanceReminder?.(app, trigger);
        if (trigger.matches('[data-payment-back]')) { app.showDocumentControl = false; app.renderTasks(); return; }
        if (trigger.matches('[data-payment-order]')) return app.openOrderInvoiceNumber(trigger.dataset.paymentOrder);
        if (trigger.matches('[data-payment-status-toggle]')) {
          if (trigger.disabled) return;
          trigger.disabled = true;
          let saved = false;
          try {
            const taskId = trigger.closest('.payment-status-editor')?.dataset.taskId;
            let nextStatus = trigger.dataset.nextStatus;
            const task = (app.tasks || []).find(item => String(item.id) === String(taskId));
            const currentStatus = task ? statusOf(task) : null;
            const markingAsPaid = currentStatus === 'PENDIENTE' && nextStatus === 'PAGADA';
            const qualifyingForGuarantee = markingAsPaid && task && hasZeroFinancials(task);
            const reopeningPaidAccount = currentStatus === 'PAGADA' && nextStatus === 'PENDIENTE';
            const reopeningGuarantee = currentStatus === 'GARANTIA' && nextStatus === 'PENDIENTE';
            if (qualifyingForGuarantee) {
              if (typeof app.showSystemConfirm !== 'function') {
                app.showToast('No se pudo abrir la confirmación. Inténtalo nuevamente.', 'error');
                return;
              }
              const moveToGuarantee = await app.showSystemConfirm(
                'Esta orden no presenta valores financieros asociados. ¿Desea moverla al área de garantía para futuros seguimientos de mantenimiento y servicio?',
                { title: 'Ingreso a Garantía', confirmText: 'Sí, mover a Garantía', cancelText: 'No, dejar Pagada', icon: 'warning', variant: 'info' }
              );
              nextStatus = moveToGuarantee ? 'GARANTIA' : 'PAGADA';
            } else if (markingAsPaid || reopeningPaidAccount || reopeningGuarantee) {
              if (typeof app.showSystemConfirm !== 'function') {
                app.showToast('No se pudo abrir la confirmación. Inténtalo nuevamente.', 'error');
                return;
              }
              const confirmed = await app.showSystemConfirm(
                reopeningGuarantee
                  ? '¿Desea regresar esta orden del área de Garantía a Pendiente?'
                  : markingAsPaid
                  ? 'Está a punto de marcar esta cuenta como PAGADA. El saldo pendiente pasará automáticamente a $0. ¿Desea continuar?'
                  : 'Esta cuenta se encuentra marcada como PAGADA. Está a punto de reactivar una deuda pendiente. ¿Está seguro de continuar?',
                reopeningGuarantee
                  ? { title: 'Regresar a Pendiente', confirmText: 'Sí, volver a Pendiente', cancelText: 'No', icon: 'warning', variant: 'danger' }
                  : markingAsPaid
                  ? { title: 'Confirmar pago', confirmText: 'Confirmar pago', cancelText: 'Cancelar', icon: 'success', variant: 'success' }
                  : { title: 'Confirmar reapertura', confirmText: 'Volver a Pendiente', cancelText: 'Cancelar', icon: 'warning', variant: 'danger' }
              );
              if (!confirmed) return;
            }
            saved = await app.saveOrderPaymentStatus(taskId, nextStatus);
            if (saved) {
              if (app.paymentActiveTab !== 'TODO') app.paymentActiveTab = nextStatus === 'PAGADA' ? 'PAGADA' : nextStatus === 'GARANTIA' ? 'GARANTIA' : 'PENDIENTE';
              const dueFilter = panel?.querySelector('#payment-status-filter');
              if (dueFilter) { dueFilter.value = 'TODAS'; dueFilter.disabled = app.paymentActiveTab === 'PAGADA' || app.paymentActiveTab === 'GARANTIA'; }
              app.renderDocumentControlRecords();
            }
          } finally {
            if (!saved && trigger.isConnected) trigger.disabled = false;
          }
        }
      } catch (error) {
        console.error('[CONSOLIDADO] No se pudo completar la acción', error);
        app.showToast?.('No se pudo completar la acción. Inténtalo nuevamente.', 'error');
      }
    }, true);
  };

  PortonProApp.prototype.ensureDocumentControlPanel = function () {
    let panel = document.getElementById('archived-documents-panel');
    if (!panel) {
      const tasks = document.getElementById('tasks-container');
      if (!tasks) return null;
      panel = document.createElement('div');
      panel.id = 'archived-documents-panel';
      panel.className = 'hidden';
      tasks.insertAdjacentElement('afterend', panel);
    }
    installPaymentClickDelegation();
    if (panel.dataset.ready === 'true') return panel;
    panel.dataset.ready = 'true';
    panel.innerHTML = `
      <section class="payment-console">
        <header class="payment-console-header">
          <div class="payment-console-heading-icon"><i data-lucide="receipt-text"></i></div>
          <div class="payment-console-heading"><h3>Consolidado</h3><p>Órdenes realizadas y seguimiento de pago a 30 días</p></div>
        </header>
        <div class="payment-console-content">
          <div class="payment-summary" aria-label="Resumen de pagos">
            <article><span>Órdenes realizadas</span><b id="payment-total">0</b></article>
            <article><span>Pendientes de pago</span><b id="payment-pending">0</b></article>
            <article><span>Pagadas</span><b id="payment-paid">0</b></article>
            <article class="payment-guarantee-stat"><span>En garantía</span><b id="payment-guarantee-total">0</b></article>
            <article><span>Valor registrado</span><b id="payment-value-total">$ 0</b></article>
            <article><span>💰 Abonos registrados</span><b id="payment-deposit-total">$ 0</b></article>
            <article class="payment-overdue-stat"><span>Vencidas · +30 días</span><b id="payment-overdue-count">0</b></article>
          </div>
          <section id="payment-alerts" class="payment-alerts" aria-live="polite"></section>
          <div class="payment-tabs" role="tablist" aria-label="Estado del pago">
            <button type="button" class="payment-tab is-active" role="tab" aria-selected="true" aria-controls="payment-table-area" data-payment-tab="TODO"><span>Todo</span><b id="payment-tab-all-count">0</b></button>
            <button type="button" class="payment-tab" role="tab" aria-selected="false" aria-controls="payment-table-area" data-payment-tab="PENDIENTE"><span>Pendientes</span><b id="payment-tab-pending-count">0</b></button>
            <button type="button" class="payment-tab" role="tab" aria-selected="false" aria-controls="payment-table-area" data-payment-tab="PAGADA"><span>Pagadas</span><b id="payment-tab-paid-count">0</b></button>
            <button type="button" class="payment-tab payment-tab-guarantee" role="tab" aria-selected="false" aria-controls="payment-table-area" data-payment-tab="GARANTIA"><span>Garantía</span><b id="payment-tab-guarantee-count">0</b></button>
          </div>
          <div class="payment-tools">
            <label class="payment-search"><i data-lucide="search"></i><input id="payment-search" type="search" placeholder="Buscar cliente, orden o factura FE…" autocomplete="off"></label>
            <label class="payment-filter"><span>Vencimiento</span><select id="payment-status-filter"><option value="TODAS">Todos</option><option value="VENCIDA">Vencida · +30 días</option></select></label>
            <label class="payment-filter"><span>Mes realizado</span><input id="payment-month-filter" type="month"></label>
          </div>
          <p id="payment-results-count" class="payment-results-count"></p>
          <div id="payment-table-area"></div>
        </div>
      </section>`;
    panel.addEventListener('click', async event => {
      const paymentTab = event.target.closest('[data-payment-tab]');
      if (paymentTab) {
        const nextTab = ['TODO', 'PAGADA', 'GARANTIA'].includes(paymentTab.dataset.paymentTab) ? paymentTab.dataset.paymentTab : 'PENDIENTE';
        if (this.paymentActiveTab !== nextTab) {
          this.paymentActiveTab = nextTab;
          const overdueFilter = panel.querySelector('#payment-status-filter');
          if (overdueFilter) {
            overdueFilter.disabled = nextTab === 'PAGADA' || nextTab === 'GARANTIA';
            if (overdueFilter.disabled) overdueFilter.value = 'TODAS';
          }
          this.renderDocumentControlRecords();
        }
        return;
      }
      const editInvoice = event.target.closest('[data-payment-edit]');
      if (editInvoice) { this.openOrderInvoiceNumber(editInvoice.dataset.paymentEdit); return; }
      const editValue = event.target.closest('[data-payment-value-edit]');
      if (editValue) { this.openOrderPaymentValue(editValue.dataset.paymentValueEdit); return; }
      const editDeposit = event.target.closest('[data-payment-deposit-edit]');
      if (editDeposit) { this.openOrderDeposit(editDeposit.dataset.paymentDepositEdit); return; }
      const viewOrder = event.target.closest('[data-payment-view]');
      if (viewOrder) { this.openPaymentOrderPreview(viewOrder.dataset.paymentView); return; }
      const editOrder = event.target.closest('[data-payment-order-edit]');
      if (editOrder) { this.openEditTaskModal(editOrder.dataset.paymentOrderEdit); return; }
      const maintenanceToggle = event.target.closest('[data-maintenance-reminder-toggle]');
      if (maintenanceToggle) { this.toggleMaintenanceReminder?.(this, maintenanceToggle); return; }
      const toggleStatus = event.target.closest('[data-payment-status-toggle]');
      if (toggleStatus) {
        if (toggleStatus.disabled) return;
        toggleStatus.disabled = true;
        let saved = false;
        try {
          const taskId = toggleStatus.closest('.payment-status-editor')?.dataset.taskId;
          const nextStatus = toggleStatus.dataset.nextStatus;
          const task = (this.tasks || []).find(item => String(item.id) === String(taskId));
          const currentStatus = task ? statusOf(task) : null;
          const markingAsPaid = currentStatus === 'PENDIENTE' && nextStatus === 'PAGADA';
          const reopeningPaidAccount = currentStatus === 'PAGADA' && nextStatus === 'PENDIENTE';
          if (markingAsPaid || reopeningPaidAccount) {
            if (typeof this.showSystemConfirm !== 'function') {
              this.showToast('No se pudo abrir la confirmación. Inténtalo nuevamente.', 'error');
              return;
            }
            const confirmed = await this.showSystemConfirm(
              markingAsPaid
                ? 'Está a punto de marcar esta cuenta como PAGADA. El saldo pendiente pasará automáticamente a $0. ¿Desea continuar?'
                : 'Esta cuenta se encuentra marcada como PAGADA. Está a punto de reactivar una deuda pendiente. ¿Está seguro de continuar?',
              markingAsPaid
                ? { title: 'Confirmar pago', confirmText: 'Confirmar pago', cancelText: 'Cancelar', icon: 'success', variant: 'success' }
                : { title: 'Confirmar reapertura', confirmText: 'Volver a Pendiente', cancelText: 'Cancelar', icon: 'warning', variant: 'danger' }
            );
            if (!confirmed) return;
          }
          saved = await this.saveOrderPaymentStatus(taskId, nextStatus);
          if (saved) {
            // Follow the order to the tab that now owns its payment status.
            if (this.paymentActiveTab !== 'TODO') this.paymentActiveTab = nextStatus === 'PAGADA' ? 'PAGADA' : nextStatus === 'GARANTIA' ? 'GARANTIA' : 'PENDIENTE';
            const dueFilter = panel.querySelector('#payment-status-filter');
            if (dueFilter) { dueFilter.value = 'TODAS'; dueFilter.disabled = this.paymentActiveTab === 'PAGADA' || this.paymentActiveTab === 'GARANTIA'; }
            this.renderDocumentControlRecords();
          }
        } catch (error) {
          console.warn('[CONSOLIDADO] No se pudo cambiar el estado de pago', error);
          this.showToast('No se pudo cambiar el estado de pago. Inténtalo nuevamente.', 'error');
        } finally {
          if (!saved && toggleStatus.isConnected) toggleStatus.disabled = false;
        }
        return;
      }
      if (event.target.closest('[data-payment-back]')) {
        this.showDocumentControl = false;
        this.renderTasks();
        return;
      }
      const overdueOrder = event.target.closest('[data-payment-order]');
      if (overdueOrder) this.openOrderInvoiceNumber(overdueOrder.dataset.paymentOrder);
    });
    ['payment-search','payment-status-filter','payment-month-filter'].forEach(id => {
      const input = panel.querySelector('#' + id);
      input?.addEventListener(id === 'payment-search' ? 'input' : 'change', () => this.renderDocumentControlRecords());
    }, true);
    const viewportQuery = window.matchMedia?.('(max-width: 700px)');
    if (viewportQuery) {
      panel.dataset.paymentViewportMode = viewportQuery.matches ? 'mobile' : 'desktop';
      const onViewportChange = event => {
        const mode = event.matches ? 'mobile' : 'desktop';
        if (panel.dataset.paymentViewportMode === mode) return;
        panel.dataset.paymentViewportMode = mode;
        this.renderDocumentControlRecords();
      };
      if (viewportQuery.addEventListener) viewportQuery.addEventListener('change', onViewportChange);
      else viewportQuery.addListener(onViewportChange);
    }
    return panel;
  };

  PortonProApp.prototype.openDocumentControl = function () {
    if (this.currentUser?.role !== 'admin') return this.showToast('Esta sección está disponible para el administrador.', 'error');
    this.showArchivedTasks = true;
    this.showDocumentControl = true;
    this.paymentActiveTab = 'TODO';
    const panel = this.ensureDocumentControlPanel();
    const overdueFilter = panel?.querySelector('#payment-status-filter');
    if (overdueFilter) { overdueFilter.value = 'TODAS'; overdueFilter.disabled = false; }
    this.renderTasks();
    // renderTasks() already renders the consolidated rows and their icons.
  };

  PortonProApp.prototype.closeDocumentControl = function () {
    this.showDocumentControl = false;
    this.renderTasks();
  };

  PortonProApp.prototype.renderDocumentControlRecords = function () {
    const panel = this.ensureDocumentControlPanel();
    if (!panel) return;
    if (paymentTableInteraction.pointerDown) {
      paymentTableInteraction.pendingRender = true;
      paymentTableInteraction.instance = this;
      return;
    }
    // Conserva las órdenes archivadas existentes y agrega las facturas de Gestión FE
    // sin obligar a archivar la orden de trabajo.
    const now = Date.now();
    const isMobile = window.matchMedia?.('(max-width: 700px)')?.matches === true;
    const activeTab = ['TODO', 'PAGADA', 'GARANTIA'].includes(this.paymentActiveTab) ? this.paymentActiveTab : 'PENDIENTE';
    const consolidatedTasks = (this.tasks || []).filter(task => task?.status === 'REALIZADA' && (Boolean(task.archivedAt) || task.invoiceInConsolidated === true));
    const waitingForInitialTasks = Boolean(window.db) && this.isTasksInitialLoad === true;
    if (this.currentUser?.role === 'admin' && !waitingForInitialTasks && consolidatedTasks.length && !this.zeroValueGuaranteeMigrationDone && !this.zeroValueGuaranteeMigrationFailed && !this.zeroValueGuaranteeMigrationScheduled && !this.zeroValueGuaranteeMigrationInFlight) {
      const legacyZeroRows = consolidatedTasks.filter(task => statusOf(task) !== 'GARANTIA' && hasZeroFinancials(task));
      if (!legacyZeroRows.length) this.zeroValueGuaranteeMigrationDone = true;
      else {
        const legacyIds = new Set(legacyZeroRows.map(task => String(task.id)));
        this.zeroValueGuaranteeMigrationScheduled = true;
        const migrateLegacyRows = () => {
          this.zeroValueGuaranteeMigrationScheduled = false;
          if (this.currentUser?.role !== 'admin' || this.zeroValueGuaranteeMigrationFailed) return;
          const rowsToMigrate = (this.tasks || []).filter(task => legacyIds.has(String(task?.id)) && statusOf(task) !== 'GARANTIA' && hasZeroFinancials(task));
          if (!rowsToMigrate.length) { this.zeroValueGuaranteeMigrationDone = true; return; }
          const previous = rowsToMigrate.map(task => ({ task, paymentStatus: task.paymentStatus, paymentDate: task.paymentDate }));
          rowsToMigrate.forEach(task => { task.paymentStatus = 'GARANTIA'; delete task.paymentDate; });
          this.zeroValueGuaranteeMigrationInFlight = true;
          Promise.resolve().then(() => this.saveTasks(true)).then(result => {
          if (!result?.ok) {
            previous.forEach(({ task, paymentStatus, paymentDate }) => {
              if (paymentStatus === undefined) delete task.paymentStatus; else task.paymentStatus = paymentStatus;
              if (paymentDate === undefined) delete task.paymentDate; else task.paymentDate = paymentDate;
            });
            this.zeroValueGuaranteeMigrationFailed = true;
          } else {
            this.zeroValueGuaranteeMigrationDone = true;
            if (this.paymentActiveTab === 'PENDIENTE') this.paymentActiveTab = 'GARANTIA';
            this.showToast?.(`${rowsToMigrate.length} orden${rowsToMigrate.length === 1 ? '' : 'es'} sin valores financieros ${rowsToMigrate.length === 1 ? 'pasó' : 'pasaron'} a Garantía.`, 'success');
          }
        }).catch(error => {
          console.error('[CONSOLIDADO] No se pudo guardar la migración a Garantía', error);
          previous.forEach(({ task, paymentStatus, paymentDate }) => {
            if (paymentStatus === undefined) delete task.paymentStatus; else task.paymentStatus = paymentStatus;
            if (paymentDate === undefined) delete task.paymentDate; else task.paymentDate = paymentDate;
          });
          this.zeroValueGuaranteeMigrationFailed = true;
        }).finally(() => {
          this.zeroValueGuaranteeMigrationInFlight = false;
          this.renderDocumentControlRecords();
        });
        };
        if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(migrateLegacyRows, { timeout: 2500 });
        else window.setTimeout(migrateLegacyRows, 300);
      }
    }
    const paymentDateFormatter = new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const completed = (this.tasks || [])
      .filter(task => task?.status === 'REALIZADA' && (Boolean(task.archivedAt) || task.invoiceInConsolidated === true))
      .map(task => {
        const status = statusOf(task);
        const finishedAt = completionTime(task);
        const deposit = depositOf(task);
        return {
          task, status, finishedAt, deposit,
          balance: status !== 'PENDIENTE' ? 0 : Math.max(0, (Number(task.workValue) || 0) - deposit),
          overdue: status === 'PENDIENTE' && finishedAt > 0 && now >= finishedAt + 30 * DAY,
          month: dateMonth(task),
          date: finishedAt ? paymentDateFormatter.format(new Date(finishedAt)) : '—',
          depositDate: deposit > 0 ? depositDateLabel(task) : '—',
          searchText: `${task.id || ''} ${task.client || ''} ${task.invoiceNumber || ''} ${status === 'PAGADA' ? 'pagada pagadas' : status === 'GARANTIA' ? 'garantia garantía garantias garantías' : 'pendiente pendientes'}`.toLocaleLowerCase('es')
        };
      });
    const pending = completed.filter(record => record.status === 'PENDIENTE');
    const paid = completed.filter(record => record.status === 'PAGADA');
    const guaranteed = completed.filter(record => record.status === 'GARANTIA');
    const overdue = completed.filter(record => record.overdue);
    const search = (panel.querySelector('#payment-search')?.value || '').trim().toLocaleLowerCase('es');
    const dueFilter = panel.querySelector('#payment-status-filter')?.value || 'TODAS';
    const month = panel.querySelector('#payment-month-filter')?.value || '';
    const tableArea = panel.querySelector('#payment-table-area');
    const overdueFilter = panel.querySelector('#payment-status-filter');
    if (overdueFilter) overdueFilter.disabled = activeTab === 'PAGADA' || activeTab === 'GARANTIA';
    panel.querySelectorAll('[data-payment-tab]').forEach(button => {
      const selected = button.dataset.paymentTab === activeTab;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-selected', String(selected));
    });
    const set = (id, value) => { const el = panel.querySelector('#' + id); if (el) el.textContent = String(value); };
    set('payment-tab-all-count', completed.length);
    set('payment-tab-pending-count', pending.length);
    set('payment-tab-paid-count', paid.length);
    set('payment-tab-guarantee-count', guaranteed.length);
    set('payment-guarantee-total', guaranteed.length);
    // Keep only the active tab and the current viewport's layout in the DOM.
    // Reuse that DOM when its visible data and filters have not changed.
    const renderSignature = JSON.stringify({
      search, dueFilter, month, activeTab, isMobile,
      records: completed.map(({ task, status, finishedAt, deposit, balance, overdue: isOverdue, depositDate }) => [
        task.id, task.client, task.status, task.archivedAt, task.invoiceInConsolidated,
        status, finishedAt, task.completedAt, task.date, task.invoiceNumber, task.workValue,
        deposit, balance, depositDate, isOverdue,
        task.maintenanceReminder?.enabled, task.maintenanceReminder?.dueAt
      ]),
      notes: Object.entries(this.paymentInternalNotesByTask || {}).map(([id, note]) => [id, note?.status, note?.title, note?.body])
    });
    set('payment-total', completed.length);
    set('payment-pending', pending.length);
    set('payment-paid', paid.length);
    set('payment-value-total', currencyLabel(completed.reduce((sum, record) => sum + (Number(record.task.workValue) || 0), 0)));
    set('payment-deposit-total', currencyLabel(completed.reduce((sum, record) => sum + record.deposit, 0)));
    set('payment-overdue-count', overdue.length);
    const alerts = panel.querySelector('#payment-alerts');
    if (alerts) {
      const alertSignature = JSON.stringify(overdue.map(({ task, date }) => [task.id, task.client, date]));
      const alertMarkupMissing = !alerts.querySelector('.payment-alert-heading') || (overdue.length > 0 && !alerts.querySelector('.payment-alert-list'));
      if (alerts.dataset.paymentAlertSignature !== alertSignature || alertMarkupMissing) {
        alerts.innerHTML = overdue.length
          ? `<div class="payment-alert-heading"><span class="payment-alert-icon"><i data-lucide="bell-ring"></i></span><div><b>Pagos · ${overdue.length} pago${overdue.length === 1 ? '' : 's'} vencido${overdue.length === 1 ? '' : 's'}</b><p>Órdenes realizadas hace 30 días o más pendientes de pago.</p></div></div><div class="payment-alert-list">${overdue.map(({ task, date }) => `<button type="button" data-payment-order="${safe(task.id)}" data-sp-action="payment-overdue-invoice" data-sp-order-id="${safe(task.id)}"><b>${safe(task.client || 'Cliente')}</b><span>${safe(task.id)} · ${safe(date)}</span></button>`).join('')}</div>`
          : `<div class="payment-alert-heading is-clear"><span class="payment-alert-icon"><i data-lucide="badge-check"></i></span><div><b>Pagos al día</b><p>No hay órdenes vencidas pendientes de pago.</p></div></div>`;
        alerts.dataset.paymentAlertSignature = alertSignature;
        if (window.lucide) lucide.createIcons({ root: alerts });
      }
    }
    if (tableArea?.dataset.consolidatedRenderSignature === renderSignature) return;
    const tabRecords = activeTab === 'TODO' ? completed : completed.filter(record => record.status === activeTab);
    const filtered = tabRecords.filter(({ searchText, overdue: isOverdue, month: recordMonth }) => {
      return (!search || searchText.includes(search)) && (!month || recordMonth === month) && (dueFilter !== 'VENCIDA' || isOverdue);
    }).sort((a, b) => b.finishedAt - a.finishedAt);
    const resultLabel = activeTab === 'TODO' ? 'registros' : activeTab === 'PAGADA' ? 'pagadas' : activeTab === 'GARANTIA' ? 'en garantía' : 'pendientes';
    set('payment-results-count', `${filtered.length} de ${tabRecords.length} ${resultLabel}`);
    if (!filtered.length) {
      const emptyTitle = tabRecords.length ? 'No hay órdenes con esos filtros' : activeTab === 'TODO' ? 'No hay registros en el consolidado' : activeTab === 'PAGADA' ? 'No hay órdenes pagadas' : activeTab === 'GARANTIA' ? 'No hay órdenes en garantía' : 'No hay pagos pendientes';
      const emptyDescription = tabRecords.length ? 'Prueba cambiando la búsqueda o los filtros.' : activeTab === 'TODO' ? 'Las órdenes realizadas aparecerán aquí cuando se agreguen al consolidado.' : activeTab === 'PAGADA' ? 'Las órdenes aparecerán aquí cuando su pago sea marcado como pagado.' : activeTab === 'GARANTIA' ? 'Las órdenes sin valores financieros aparecerán aquí para futuros seguimientos.' : 'Las órdenes pendientes aparecerán aquí para su seguimiento.';
      tableArea.innerHTML = `<div class="payment-empty-state"><i data-lucide="file-check-2"></i><b>${emptyTitle}</b><span>${emptyDescription}</span></div>`;
      tableArea.dataset.consolidatedRenderSignature = renderSignature;
      if (window.lucide) lucide.createIcons({ root: tableArea });
      return;
    }
    const statusEditor = record => {
      const { task, status: current, overdue: overdueNow } = record;
      const guarantee = current === 'GARANTIA';
      const label = guarantee ? 'Garantía' : current === 'PAGADA' ? 'Pagada' : 'Pendiente';
      const next = current === 'PAGADA' || guarantee ? 'PENDIENTE' : 'PAGADA';
      const nextLabel = guarantee ? 'regresar a pendiente' : current === 'PAGADA' ? 'pendiente' : 'pagada';
      return `<div class="payment-status-editor" data-task-id="${safe(task.id)}"><button type="button" class="payment-status-select payment-status-toggle ${guarantee ? 'is-garantia' : current === 'PAGADA' ? 'is-pagada' : 'is-pendiente'}" data-payment-status-toggle data-sp-action="payment-status" data-sp-order-id="${safe(task.id)}" data-next-status="${next}" aria-label="${guarantee ? 'Regresar orden de Garantía a Pendiente' : `Cambiar estado de pago a ${nextLabel}`}">${label}</button>${overdueNow ? '<small>+30 días</small>' : ''}</div>`;
    };
    const rows = isMobile ? '' : filtered.map(record => {
      const { task, status, deposit, balance, date, depositDate } = record;
      const invoice = String(task.invoiceNumber || '').replace(/^FE-/i, '');
      return `<tr><td>${safe(date)}</td><td><b>${safe(task.client || '—')}</b><small>${safe(task.id || '')}</small></td><td>${safe(depositDate)}</td><td><div class="payment-value-editor"><span class="payment-value-cell">${safe(currencyLabel(deposit))}</span><button type="button" class="payment-edit-button" data-payment-deposit-edit="${safe(task.id)}" data-sp-action="payment-deposit" data-sp-order-id="${safe(task.id)}" title="Editar abono" aria-label="Editar abono de ${safe(task.id)}"><i data-lucide="pencil"></i></button></div></td><td><div class="payment-invoice-display"><span>${invoice ? 'FE-' + safe(invoice) : 'Sin FE registrada'}</span><button type="button" class="payment-edit-button" data-payment-edit="${safe(task.id)}" data-sp-action="payment-invoice" data-sp-order-id="${safe(task.id)}" title="Editar factura" aria-label="Editar factura"><i data-lucide="pencil"></i></button></div></td><td><div class="payment-value-editor"><span class="payment-value-cell">${safe(currencyLabel(task.workValue))}</span><button type="button" class="payment-edit-button" data-payment-value-edit="${safe(task.id)}" data-sp-action="payment-value" data-sp-order-id="${safe(task.id)}" title="Editar valor" aria-label="Editar valor de ${safe(task.id)}"><i data-lucide="pencil"></i></button></div></td><td><span class="payment-balance-value${status === 'PAGADA' ? ' is-paid' : ''}">${safe(currencyLabel(balance))}</span></td><td>${statusEditor(record)}</td><td><div class="payment-order-actions"><button type="button" class="payment-view-order-button" data-payment-view="${safe(task.id)}" data-sp-action="payment-view" data-sp-order-id="${safe(task.id)}" title="Ver orden completa" aria-label="Ver orden completa ${safe(task.id)}"><i data-lucide="eye"></i></button><button type="button" class="payment-edit-order-button" data-payment-order-edit="${safe(task.id)}" data-sp-action="payment-edit-order" data-sp-order-id="${safe(task.id)}" title="Editar orden" aria-label="Editar orden ${safe(task.id)}"><i data-lucide="pencil"></i><span>Editar</span></button></div></td></tr>`;
    }).join('');
    const cards = isMobile ? filtered.map(record => {
      const { task, status, deposit, balance, date, depositDate } = record;
      const invoice = String(task.invoiceNumber || '').replace(/^FE-/i, '');
      return `<article class="payment-mobile-card"><div class="payment-mobile-top"><span>${safe(date)} · ${safe(task.id)}</span></div><b>${safe(task.client || '—')}</b><div class="payment-mobile-financials"><span>📅 Fecha abono<b>${safe(depositDate)}</b></span><span>💰 Abono<div class="payment-mobile-deposit-value"><b>${safe(currencyLabel(deposit))}</b><button type="button" class="payment-edit-button" data-payment-deposit-edit="${safe(task.id)}" data-sp-action="payment-deposit" data-sp-order-id="${safe(task.id)}" title="Editar abono" aria-label="Editar abono de ${safe(task.id)}"><i data-lucide="pencil"></i></button></div></span><span>Saldo pendiente<b class="payment-balance-value${status === 'PAGADA' ? ' is-paid' : ''}">${safe(currencyLabel(balance))}</b></span></div><div class="payment-mobile-document-row"><div class="payment-invoice-display"><span>${invoice ? 'FE-' + safe(invoice) : 'Sin FE registrada'}</span><button type="button" class="payment-edit-button" data-payment-edit="${safe(task.id)}" data-sp-action="payment-invoice" data-sp-order-id="${safe(task.id)}" title="Editar factura y valor" aria-label="Editar factura y valor"><i data-lucide="pencil"></i></button></div><div class="payment-value-editor"><span class="payment-value-cell">${safe(currencyLabel(task.workValue))}</span><button type="button" class="payment-edit-button" data-payment-value-edit="${safe(task.id)}" data-sp-action="payment-value" data-sp-order-id="${safe(task.id)}" title="Editar valor" aria-label="Editar valor de ${safe(task.id)}"><i data-lucide="pencil"></i></button></div></div>${statusEditor(record)}<div class="payment-order-actions payment-order-actions-mobile"><button type="button" class="payment-view-order-button payment-view-order-mobile" data-payment-view="${safe(task.id)}" data-sp-action="payment-view" data-sp-order-id="${safe(task.id)}" title="Ver orden completa" aria-label="Ver orden completa ${safe(task.id)}"><i data-lucide="eye"></i><span>Ver orden completa</span></button><button type="button" class="payment-edit-order-button payment-edit-order-mobile" data-payment-order-edit="${safe(task.id)}" data-sp-action="payment-order-edit" data-sp-order-id="${safe(task.id)}" title="Editar orden" aria-label="Editar orden ${safe(task.id)}"><i data-lucide="pencil"></i><span>Editar orden</span></button></div></article>`;
    }).join('') : '';
    tableArea.innerHTML = isMobile
      ? `<div class="payment-mobile-list">${cards}</div>`
      : `<div class="payment-table-wrap"><table class="payment-table"><thead><tr><th>Fecha</th><th>Cliente / orden</th><th>Fecha abono</th><th>Abono</th><th>Factura</th><th>Valor</th><th>Saldo pendiente</th><th>Pago<br>Estado</th><th>Acciones</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    tableArea.dataset.consolidatedRenderSignature = renderSignature;
    if (window.lucide) lucide.createIcons({ root: tableArea });
  };

  PortonProApp.prototype.openPaymentOrderPreview = function (id) {
    if (this.currentUser?.role !== 'admin') return this.showToast('Esta vista está disponible para el administrador.', 'error');
    const task = (this.tasks || []).find(item => String(item.id) === String(id));
    if (!task) return this.showToast('No se encontró la orden seleccionada.', 'error');
    let dialog = document.getElementById('payment-order-preview');
    if (!dialog) {
      dialog = document.createElement('div');
      dialog.id = 'payment-order-preview'; dialog.className = 'payment-order-preview hidden'; document.body.appendChild(dialog);
      dialog.addEventListener('click', event => { if (event.target === dialog || event.target.closest('[data-order-preview-close]')) dialog.classList.add('hidden'); });
      document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dialog.classList.contains('hidden')) dialog.classList.add('hidden'); });
    }
    dialog.dataset.taskId = String(task.id);
    dialog.style.setProperty('backdrop-filter', 'none', 'important');
    dialog.innerHTML = '<article class="payment-order-preview-card" role="dialog" aria-modal="true"><header class="payment-order-preview-header"><div class="payment-order-preview-brand"><div><span>ORDEN DE SERVICIO</span><h2>' + safe(task.id) + '</h2></div></div><button type="button" data-order-preview-close aria-label="Cerrar">×</button></header><div class="payment-order-preview-body" aria-live="polite"><p>Abriendo detalles…</p></div></article>';
    dialog.classList.remove('hidden');
    requestAnimationFrame(() => {
    if (!dialog.isConnected || dialog.classList.contains('hidden') || dialog.dataset.taskId !== String(task.id)) return;
    const hasInfo = value => {
      if (value === null || value === undefined) return false;
      const text = String(value).trim();
      return !!text && !['—', '-', 'n/a', 'no especificado', 'no especificada', 'sin fe registrada', 'sin informe registrado'].includes(text.toLocaleLowerCase('es'));
    };
    const line = (label, value) => '<div class="payment-order-preview-field"><span>' + safe(label) + '</span><b>' + safe(value) + '</b></div>';
    const optionalLine = (label, value) => hasInfo(value) ? line(label, value) : '';
    const statusNames = {PENDIENTE:'⏳ Pendiente',EN_PROCESO:'En proceso',REALIZADA:'Realizada',NO_REALIZADA:'⏳ Pendiente'};
    const payStatus = statusOf(task), invoice = String(task.invoiceNumber || '').replace(/^FE-/i, '');
    const adminContact = task.administrator || task.adminContact || task.contact || task.contactName || '';
    const report = task.report || {}, performed = task.completedWork || task.workDone || report.description || report.details || task.reportText || '';
    const observations = task.observations || task.workObservations || report.observations || '';
    const address = String(task.address || '');
    const isMapUrl = /^https?:\/\//i.test(address.trim()) || /^(?:www\.)?maps?\.app\.goo\.gl\//i.test(address.trim());
    const addressDisplay = isMapUrl ? '<span class="payment-order-preview-location-link">📍 Ubicación compartida</span>' : safe(address);
    const mapHref = address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address) : '';
    const wazeHref = address ? 'https://waze.com/ul?q=' + encodeURIComponent(address) + '&navigate=yes' : '';
    const isTechnicianHidden = task.hiddenFromWorkers === true || String(task.assignedTo || '').trim().toUpperCase() === 'NO_VISIBLE_WORKERS';
    const technicianName = isTechnicianHidden ? 'No visible' : task.assignedTo;
    const techUser = isTechnicianHidden ? null : this.getTaskTechnician?.(task) || (this.users || []).find(user => (user.fullName || user.username) === task.assignedTo);
    const technicianPhoto = techUser?.photo || '';
    const technicianField = hasInfo(task.assignedTo)
      ? '<section class="payment-order-preview-tech-profile' + (isTechnicianHidden ? ' is-technician-hidden' : '') + '"><div class="payment-order-preview-tech-avatar">' + (isTechnicianHidden ? '<img src="assets/media/no-visible-technician.png" alt="">' : technicianPhoto ? '<img src="' + safe(technicianPhoto) + '" alt="">' : '<span>' + safe(String(task.assignedTo).trim().charAt(0).toLocaleUpperCase('es')) + '</span>') + '</div><div><small>TÉCNICO RESPONSABLE</small><h3>' + safe(technicianName) + '</h3></div></section>'
      : '';
    const adminContactCard = hasInfo(adminContact)
      ? '<section class="payment-order-preview-additional-card"><small>ADMINISTRADOR / CONTACTO</small><p>' + safe(adminContact) + '</p></section>'
      : '';
    const depositAmount = depositOf(task);
    const depositHistory = depositHistoryOf(task).filter(entry => {
      const date = entry && typeof entry === 'object' ? entry.date || entry.depositDate || entry.paymentDate || entry.fecha || '' : '';
      return depositRecordValue(entry) > 0 || hasInfo(date);
    });
    const findings = Array.isArray(task.fieldFindings) ? task.fieldFindings.filter(item => hasInfo(item?.text || item)) : [];
    const dateFields = [optionalLine('Programada', task.date), optionalLine('Realizada', task.completedAt || dateLabel(task))].filter(Boolean).join('');
    const serviceFields = [hasInfo(task.serviceType) ? '<div class="payment-order-preview-service-primary"><b>' + safe(task.serviceType) + '</b></div>' : '', optionalLine('Equipo / motor', task.equipment)].filter(Boolean).join('');
    const trackingFields = [dateFields, optionalLine('Prioridad', task.priority)].filter(Boolean).join('');
    const financeFields = [optionalLine('Valor del trabajo', task.workValue), optionalLine('Factura', invoice ? 'FE-' + invoice : ''), optionalLine('Abono', depositAmount > 0 ? currencyLabel(depositAmount) : ''), optionalLine('Fecha del abono', depositAmount > 0 ? depositDateLabel(task) : '')].filter(Boolean).join('');
    const hasFinancialInfo = !!financeFields;
    const overviewClass = 'payment-order-preview-overview' + (!technicianField ? ' is-no-technician' : '') + (!trackingFields ? ' is-no-tracking' : '');
    const phoneField = hasInfo(task.phone)
      ? '<div><small>TELÉFONO CONTACTO</small><h3>' + safe(task.phone) + '</h3></div>'
      : '';
    const routeLinks = wazeHref
      ? '<div class="payment-order-preview-routes"><a class="payment-route-waze" href="' + safe(wazeHref) + '" target="_blank" rel="noopener noreferrer"><img src="assets/media/media-1.png" alt="" aria-hidden="true"> Waze</a><a class="payment-route-maps" href="' + safe(mapHref) + '" target="_blank" rel="noopener noreferrer"><img src="assets/media/media-2.png" alt="" aria-hidden="true"> Maps</a></div>'
      : '';
    const addressDisplayBlock = isMapUrl
      ? '<div class="payment-order-preview-shared-location"><p>' + addressDisplay + '</p>' + routeLinks + '</div>'
      : '<p>' + addressDisplay + '</p>' + routeLinks;
    const addressSection = hasInfo(address)
      ? '<section class="payment-order-preview-section payment-order-preview-address"><h3>DIRECCIÓN</h3>' + addressDisplayBlock + '</section>'
      : '';
    const workText = hasInfo(performed) ? performed : observations;
    const workSection = hasInfo(workText)
      ? '<section class="payment-order-preview-section is-work-done"><div class="payment-order-preview-section-card"><h3>Trabajo realizado</h3><p>' + safe(workText) + '</p>' + (hasInfo(observations) && hasInfo(performed) ? '<div class="payment-order-preview-observations"><b>Observaciones</b><p>' + safe(observations) + '</p></div>' : '') + '</div></section>'
      : '';
    dialog.innerHTML = '<article class="payment-order-preview-card" role="dialog" aria-modal="true" aria-labelledby="payment-order-preview-title">' +
      '<header class="payment-order-preview-header"><div class="payment-order-preview-brand"><img src="assets/media/media-3.jpg" alt="ServiPortones Eléctricos Martínez"><div><span>ORDEN DE SERVICIO</span><h2 id="payment-order-preview-title">' + safe(task.id) + '</h2></div></div><div class="payment-order-preview-header-actions"><span class="payment-order-preview-status">' + safe(statusNames[task.status] || task.status || 'Pendiente') + '</span><button type="button" data-order-preview-close aria-label="Cerrar">×</button></div></header>' +
      '<div class="payment-order-preview-body"><section class="payment-order-preview-client' + (phoneField ? '' : ' is-no-phone') + '"><div class="payment-order-preview-client-main"><small>CLIENTE / PREDIO</small><h3>' + safe(task.client || 'Cliente') + '</h3></div>' + phoneField + '<span class="payment-order-preview-payment ' + (payStatus === 'GARANTIA' ? 'is-guarantee' : payStatus === 'PAGADA' ? 'is-paid' : 'is-pending') + '">' + (payStatus === 'GARANTIA' ? 'Garantía' : payStatus === 'PAGADA' ? 'Pagada' : 'Pendiente de pago') + '</span></section>' +
      '<div class="' + overviewClass + '">' + technicianField + (trackingFields ? '<section class="payment-order-preview-date-group"><div class="payment-order-preview-group-heading"><span>SEGUIMIENTO DE LA ORDEN</span></div><div class="payment-order-preview-date-values">' + trackingFields + '</div></section>' : '') + '</div>' + adminContactCard +
      (hasFinancialInfo ? '<section class="payment-order-preview-finance"><div class="payment-order-preview-group-heading"><span>RESUMEN FINANCIERO</span></div><div class="payment-order-preview-finance-values">' + financeFields + '</div></section>' : '') +
      (depositHistory.length ? '<section class="payment-order-preview-section payment-order-preview-deposit-history"><h3>Historial de abonos</h3><ul>' + depositHistory.map((entry,index) => { const amountValue=depositRecordValue(entry); const dateValue=entry&&typeof entry==='object'?(entry.date||entry.depositDate||entry.paymentDate||entry.fecha||''):''; return '<li>Abono '+(index+1)+': '+(amountValue > 0 ? safe(currencyLabel(amountValue)) : '')+(dateValue ? (amountValue > 0 ? ' · ' : '')+safe(dateValue) : '')+'</li>'; }).join('') + '</ul></section>' : '') +
       (findings.length ? '<section class="payment-order-preview-section"><h3>Novedades encontradas</h3><ul>' + findings.map(item => '<li>' + safe(item.text || item) + '</li>').join('') + '</ul></section>' : '') +
       (serviceFields ? '<section class="payment-order-preview-section is-service"><div class="payment-order-preview-section-card"><h3>Servicio</h3><div class="payment-order-preview-service-values">' + serviceFields + '</div></div></section>' : '') +
       workSection + addressSection +
      '</div>' +
      '<footer class="payment-order-preview-footer"><span>ServiPortones Eléctricos Martínez · Control de servicio</span><button type="button" data-order-preview-close>Cerrar</button></footer></article>';
    dialog.querySelector('.payment-order-preview-card')?.style.setProperty('animation', 'none', 'important');
    });
  };

  PortonProApp.prototype.ensureInvoiceEditor = function () {
    let dialog = document.getElementById('payment-invoice-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('div');
    dialog.id = 'payment-invoice-dialog';
    dialog.className = 'payment-invoice-dialog hidden';
    dialog.innerHTML = `<section class="payment-invoice-dialog-card" role="dialog" aria-modal="true" aria-labelledby="payment-invoice-title">
      <header><div><span class="payment-invoice-dialog-icon"><i data-lucide="receipt-text"></i></span><div><h3 id="payment-invoice-title">Factura de la orden</h3><p id="payment-invoice-subtitle"></p></div></div><button type="button" data-invoice-close aria-label="Cerrar">×</button></header>
      <label for="payment-invoice-number">Número de factura (opcional)</label><div class="payment-invoice-dialog-field"><span>FE-</span><input id="payment-invoice-number" type="text" maxlength="40" autocomplete="off" placeholder="Puedes dejarlo vacío"></div><label for="payment-invoice-value" class="payment-invoice-value-label">Valor a cobrar</label><div class="payment-invoice-dialog-field"><span>$</span><input id="payment-invoice-value" type="number" min="0" step="1000" inputmode="decimal" placeholder="Valor del trabajo"></div><small class="payment-invoice-dialog-note">Al guardar, la orden queda pendiente hasta que cambies el estado del pago en el consolidado.</small>
      <footer><button type="button" class="payment-invoice-cancel" data-invoice-close>Cancelar</button><button type="button" class="payment-invoice-confirm" data-invoice-save>Guardar factura</button></footer>
    </section>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('[data-invoice-close]')) {
        dialog.classList.add('hidden');
        return;
      }
      if (event.target.closest('[data-invoice-save]')) this.saveOrderInvoiceNumber(dialog.dataset.taskId, dialog.querySelector('#payment-invoice-number')?.value, dialog.querySelector('#payment-invoice-value')?.value);
    });
    ['#payment-invoice-number','#payment-invoice-value'].forEach(selector => dialog.querySelector(selector)?.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); dialog.querySelector('[data-invoice-save]')?.click(); }
    }));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !dialog.classList.contains('hidden')) dialog.classList.add('hidden');
    });
    return dialog;
  };

  PortonProApp.prototype.openOrderInvoiceNumber = function (id) {
    if (this.currentUser?.role !== 'admin') return;
    const task = (this.tasks || []).find(item => String(item.id) === String(id));
    if (!task || task.status !== 'REALIZADA') return this.showToast('La factura FE se habilita al realizar la orden.', 'info');
    const dialog = this.ensureInvoiceEditor();
    dialog.dataset.taskId = String(task.id);
    dialog.querySelector('#payment-invoice-subtitle').textContent = `${task.client || 'Cliente'} · Orden ${task.id}`;
    const field = dialog.querySelector('#payment-invoice-number');
    field.value = String(task.invoiceNumber || '').replace(/^FE-/i, '');
    dialog.querySelector('[data-invoice-save]').textContent = 'Guardar factura y valor';
    dialog.querySelector('#payment-invoice-value').value = task.workValue ?? '';
    dialog.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
    setTimeout(() => dialog.querySelector('#payment-invoice-number')?.focus(), 40);
  };
  PortonProApp.prototype.ensurePaymentValueEditor = function () {
    let dialog = document.getElementById('payment-value-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('div');
    dialog.id = 'payment-value-dialog';
    dialog.className = 'payment-invoice-dialog hidden';
    dialog.innerHTML = `<section class="payment-invoice-dialog-card" role="dialog" aria-modal="true" aria-labelledby="payment-value-title"><header><div><span class="payment-invoice-dialog-icon"><i data-lucide="banknote"></i></span><div><h3 id="payment-value-title">Editar valor de factura</h3><p id="payment-value-subtitle"></p></div></div><button type="button" data-value-close aria-label="Cerrar">×</button></header><label for="payment-value-input">Valor de la factura</label><div class="payment-invoice-dialog-field"><span>$</span><input id="payment-value-input" type="number" min="0" step="1000" inputmode="decimal" placeholder="Valor cobrado"></div><small class="payment-invoice-dialog-note">El cambio se guardará en el consolidado de pagos.</small><footer><button type="button" class="payment-invoice-cancel" data-value-close>Cancelar</button><button type="button" class="payment-invoice-confirm" data-value-save>Guardar valor</button></footer></section>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('[data-value-close]')) { dialog.classList.add('hidden'); return; }
      if (event.target.closest('[data-value-save]')) this.saveOrderPaymentValue(dialog.dataset.taskId, dialog.querySelector('#payment-value-input')?.value);
    });
    dialog.querySelector('#payment-value-input')?.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); dialog.querySelector('[data-value-save]')?.click(); } });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dialog.classList.contains('hidden')) dialog.classList.add('hidden'); });
    return dialog;
  };
  PortonProApp.prototype.openOrderPaymentValue = function (id) {
    if (this.currentUser?.role !== 'admin') return;
    const task = (this.tasks || []).find(item => String(item.id) === String(id));
    if (!task || task.status !== 'REALIZADA') return;
    const dialog = this.ensurePaymentValueEditor();
    dialog.dataset.taskId = String(task.id);
    dialog.querySelector('#payment-value-subtitle').textContent = `${task.client || 'Cliente'} · Orden ${task.id}`;
    dialog.querySelector('#payment-value-input').value = task.workValue ?? '';
    dialog.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
    setTimeout(() => dialog.querySelector('#payment-value-input')?.focus(), 40);
  };
  PortonProApp.prototype.ensureDepositEditor = function () {
    let dialog = document.getElementById('payment-deposit-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('div');
    dialog.id = 'payment-deposit-dialog';
    dialog.className = 'payment-invoice-dialog hidden';
    dialog.innerHTML = `<section class="payment-invoice-dialog-card" role="dialog" aria-modal="true" aria-labelledby="payment-deposit-title"><header><div><span class="payment-invoice-dialog-icon"><i data-lucide="hand-coins"></i></span><div><h3 id="payment-deposit-title">Editar abono</h3><p id="payment-deposit-subtitle"></p></div></div><button type="button" data-deposit-close aria-label="Cerrar">×</button></header><label for="payment-deposit-input">Valor del abono</label><div class="payment-invoice-dialog-field"><span>$</span><input id="payment-deposit-input" type="number" min="0" step="1" inputmode="numeric" placeholder="0"></div><label for="payment-deposit-date" class="payment-deposit-date-label">Fecha del abono</label><div class="payment-invoice-dialog-field"><input id="payment-deposit-date" type="date"></div><small class="payment-invoice-dialog-note">El importe y la fecha se guardan en la orden seleccionada. Si el abono es cero, la fecha queda vacía.</small><footer><button type="button" class="payment-invoice-cancel" data-deposit-close>Cancelar</button><button type="button" class="payment-invoice-confirm" data-deposit-save>Guardar abono</button></footer></section>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('[data-deposit-close]')) { dialog.classList.add('hidden'); return; }
      if (event.target.closest('[data-deposit-save]')) this.saveOrderDeposit(dialog.dataset.taskId, dialog.querySelector('#payment-deposit-input')?.value, dialog.querySelector('#payment-deposit-date')?.value);
    });
    ['#payment-deposit-input','#payment-deposit-date'].forEach(selector => dialog.querySelector(selector)?.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); dialog.querySelector('[data-deposit-save]')?.click(); } }));
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dialog.classList.contains('hidden')) dialog.classList.add('hidden'); });
    return dialog;
  };
  PortonProApp.prototype.openOrderDeposit = function (id) {
    if (this.currentUser?.role !== 'admin') return;
    const task = (this.tasks || []).find(item => String(item.id) === String(id));
    if (!task || task.status !== 'REALIZADA') return;
    const dialog = this.ensureDepositEditor();
    dialog.dataset.taskId = String(task.id);
    dialog.querySelector('#payment-deposit-subtitle').textContent = `${task.client || 'Cliente'} · Orden ${task.id}`;
    dialog.querySelector('#payment-deposit-input').value = task.depositAmount ?? 0;
    const storedDate = String(task.depositDate || '');
    const createdDate = depositDateLabel(task);
    const dateInput = dialog.querySelector('#payment-deposit-date');
    dateInput.value = /^\d{4}-\d{2}-\d{2}$/.test(storedDate) ? storedDate : (createdDate === '—' ? '' : createdDate.split('/').reverse().join('-'));
    dialog.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
    setTimeout(() => dialog.querySelector('#payment-deposit-input')?.focus(), 40);
  };
  PortonProApp.prototype.saveOrderDeposit = async function (id, rawAmount, rawDate) {
    if (this.currentUser?.role !== 'admin') { this.showToast('Solo el administrador puede cambiar el abono.', 'error'); return false; }
    if (!window.db || !navigator.onLine) { this.showToast('Conéctate a internet para guardar el abono.', 'error'); return false; }
    const task = (this.tasks || []).find(item => String(item.id) === String(id));
    if (!task || task.status !== 'REALIZADA') return false;
    const amountText = String(rawAmount ?? '').trim();
    const amount = amountText === '' ? 0 : Number(amountText);
    if (amountText !== '' && (!Number.isFinite(amount) || amount < 0)) { this.showToast('Escribe un valor de abono válido.', 'error'); return false; }
    const date = String(rawDate ?? '').trim();
    if (amount > 0 && !/^\d{4}-\d{2}-\d{2}$/.test(date)) { this.showToast('Selecciona la fecha del abono.', 'error'); return false; }
    const previous = { depositAmount: task.depositAmount, depositDate: task.depositDate };
    task.depositAmount = amount;
    task.depositDate = amount > 0 ? date : null;
    const saved = await this.saveTasks(true);
    if (!saved?.ok) {
      Object.keys(previous).forEach(key => previous[key] === undefined ? delete task[key] : task[key] = previous[key]);
      this.showToast('No se pudo guardar el abono. Inténtalo de nuevo.', 'error');
      return false;
    }
    document.getElementById('payment-deposit-dialog')?.classList.add('hidden');
    this.updateStats?.();
    this.renderTasks();
    this.showToast('Abono y fecha actualizados.', 'success');
    return true;
  };
  PortonProApp.prototype.saveOrderPaymentValue = async function (id, rawValue) {
    if (this.currentUser?.role !== 'admin') { this.showToast('Solo el administrador puede cambiar el valor.', 'error'); return false; }
    if (!window.db || !navigator.onLine) { this.showToast('Conéctate a internet para guardar el valor.', 'error'); return false; }
    const task = (this.tasks || []).find(item => String(item.id) === String(id));
    if (!task || task.status !== 'REALIZADA') return false;
    const text = String(rawValue ?? '').trim();
    const value = text === '' ? null : Number(text);
    if (text !== '' && (!Number.isFinite(value) || value < 0)) { this.showToast('Escribe un valor válido.', 'error'); return false; }
    const previous = task.workValue;
    task.workValue = value;
    const saved = await this.saveTasks(true);
    if (!saved?.ok) {
      if (previous === undefined) delete task.workValue; else task.workValue = previous;
      this.showToast('No se pudo guardar el valor. Inténtalo de nuevo.', 'error');
      return false;
    }
    document.getElementById('payment-value-dialog')?.classList.add('hidden');
    this.updateStats?.();
    this.renderTasks();
    this.showToast('Valor de factura actualizado.', 'success');
    return true;
  };
  PortonProApp.prototype.saveOrderInvoiceNumber = async function (id, rawNumber, rawValue) {
    if (this.currentUser?.role !== 'admin') return this.showToast('Solo el administrador puede registrar facturas.', 'error');
    if (!window.db || !navigator.onLine) return this.showToast('Conéctate a internet para guardar la factura.', 'error');
    const task = (this.tasks || []).find(item => String(item.id) === String(id));
    if (!task || task.status !== 'REALIZADA') return this.showToast('Solo puedes facturar órdenes realizadas.', 'error');
    const number = String(rawNumber ?? '').trim().replace(/^FE-/i, '').trim();
    const valueText = String(rawValue ?? '').trim();
    const workValue = valueText === '' ? null : Number(valueText);
    if (valueText !== '' && (!Number.isFinite(workValue) || workValue < 0)) return this.showToast('Escribe un valor válido para el trabajo.', 'error');
    const previous = { invoiceNumber: task.invoiceNumber, paymentStatus: task.paymentStatus, invoiceIssuedAt: task.invoiceIssuedAt, paymentDate: task.paymentDate, workValue: task.workValue, invoiceInConsolidated: task.invoiceInConsolidated };
    task.invoiceNumber = number;
    task.paymentStatus = 'PENDIENTE';
    task.workValue = workValue;
    task.invoiceInConsolidated = Boolean(number);
    if (number) {
      task.invoiceIssuedAt = task.invoiceIssuedAt || Date.now();
      delete task.paymentDate;
    } else {
      delete task.invoiceIssuedAt;
      delete task.paymentDate;
    }
    const saved = await this.saveTasks(true);
    if (!saved?.ok) {
      Object.keys(previous).forEach(key => previous[key] === undefined ? delete task[key] : task[key] = previous[key]);
      return;
    }
    const alertRef = window.db.collection('notificaciones').doc(paymentId(task));
    if (completionTime(task) && Date.now() >= completionTime(task) + 30 * DAY) {
      alertRef.set({ category:'Pagos', type:'payment_overdue', title:'Pagos', taskId:String(task.id), client:String(task.client || ''), details:`${task.client || 'Cliente'} · ${task.id} sigue pendiente de pago.`, timestamp:Date.now(), time:this.formatTime(new Date()), read:false, resolved:false }, { merge:true }).catch(error => console.warn('[PAGOS] No se pudo reactivar el aviso', error));
    } else {
      alertRef.set({ resolved:true, resolvedAt:Date.now() }, { merge:true }).catch(error => console.warn('[PAGOS] No se pudo cerrar el aviso', error));
    }
    document.getElementById('payment-invoice-dialog')?.classList.add('hidden');
    this.updateStats?.();
    this.renderTasks();
    this.showToast('Gestión FE guardada · factura enviada al consolidado.', 'success');
  };

  PortonProApp.prototype.saveOrderPaymentStatus = async function (id, nextStatus) {
    if (this.currentUser?.role !== 'admin') { this.showToast('Solo el administrador puede cambiar el estado del pago.', 'error'); return false; }
    if (!window.db || !navigator.onLine) { this.showToast('Conéctate a internet para guardar el estado del pago.', 'error'); return false; }
    const task = (this.tasks || []).find(item => String(item.id) === String(id));
    if (!task || task.status !== 'REALIZADA') { this.showToast('Solo puedes actualizar pagos de órdenes realizadas.', 'error'); return false; }
    const status = ['PAGADA', 'GARANTIA'].includes(String(nextStatus).toUpperCase()) ? String(nextStatus).toUpperCase() : 'PENDIENTE';
    const previous = { paymentStatus:task.paymentStatus, paymentDate:task.paymentDate };
    task.paymentStatus = status;
    if (status === 'PAGADA') task.paymentDate = Date.now();
    else delete task.paymentDate;
    const saved = await this.saveTasks(true);
    if (!saved?.ok) {
      Object.keys(previous).forEach(key => previous[key] === undefined ? delete task[key] : task[key] = previous[key]);
      this.showToast('No se pudo guardar el estado del pago. Inténtalo de nuevo.', 'error');
      return false;
    }
    const alertRef = window.db.collection('notificaciones').doc(paymentId(task));
    if (status !== 'PENDIENTE') {
      alertRef.set({ resolved:true, resolvedAt:Date.now() }, { merge:true }).catch(error => console.warn('[PAGOS] No se pudo cerrar el aviso', error));
    } else if (completionTime(task) && Date.now() >= completionTime(task) + 30 * DAY) {
      alertRef.set({ category:'Pagos', type:'payment_overdue', title:'Pagos', taskId:String(task.id), client:String(task.client || ''), details:`${task.client || 'Cliente'} · ${task.id} sigue pendiente de pago.`, timestamp:Date.now(), time:this.formatTime(new Date()), read:false, resolved:false }, { merge:true }).catch(error => console.warn('[PAGOS] No se pudo reactivar el aviso', error));
    }
    this.updateStats?.();
    this.renderTasks();
    this.showToast(status === 'PAGADA' ? 'Pago marcado como pagado.' : status === 'GARANTIA' ? 'Orden movida a Garantía.' : 'Pago marcado como pendiente.', 'success');
    return true;
  };

  PortonProApp.prototype.ensurePaymentNotificationScheduler = function () {
    if (this.paymentNotificationTimer) return;
    const run = () => {
      if (this.currentUser?.role === 'admin' && window.db && navigator.onLine) this.syncPaymentNotifications();
    };
    run();
    this.paymentNotificationTimer = window.setInterval(run, 30 * 60 * 1000);
  };

  PortonProApp.prototype.syncPaymentNotifications = async function () {
    if (this.paymentNotificationSync) return this.paymentNotificationSync;
    const due = (this.tasks || []).filter(task => task?.status === 'REALIZADA' && statusOf(task) === 'PENDIENTE' && completionTime(task) && Date.now() >= completionTime(task) + 30 * DAY);
    this.paymentNotificationSync = Promise.all(due.map(async task => {
      const ref = window.db.collection('notificaciones').doc(paymentId(task));
      try {
        const created = await window.db.runTransaction(async tx => {
          const snap = await tx.get(ref);
          if (snap.exists) return false;
          tx.set(ref, { category:'Pagos', type:'payment_overdue', title:'Pagos', taskId:String(task.id), client:String(task.client || ''), details:`${task.client || 'Cliente'} · ${task.id} lleva 30 días o más pendiente de pago.`, timestamp:Date.now(), time:this.formatTime(new Date()), read:false, resolved:false });
          return true;
        });
        if (created && this.currentUser?.role === 'admin') this.showPopupNotification({ title:'Pagos', subtitle:`${task.client || 'Cliente'} · ${task.id}`, details:'Orden realizada hace 30 días o más pendiente de pago.', type:'payment', icon:'💳', onClick:() => this.openDocumentControl() });
      } catch (error) { console.warn('[PAGOS] No se pudo guardar el aviso de vencimiento', error); }
    })).finally(() => { this.paymentNotificationSync = null; });
    return this.paymentNotificationSync;
  };

  // En los campos de acceso, coloca el cursor al final al tocar para permitir borrar o continuar escribiendo sin un segundo toque.
  const moveLoginCaretToEnd = input => {
    if (!input || !input.matches('#login-username, #login-password')) return;
    requestAnimationFrame(() => {
      if (!input.isConnected || document.activeElement !== input) return;
      const end = input.value.length;
      try { input.setSelectionRange(end, end); } catch (_) {}
    });
  };
  document.addEventListener('focusin', event => moveLoginCaretToEnd(event.target), true);
  document.addEventListener('click', event => moveLoginCaretToEnd(event.target), true);
  const syncLoginThemeMark = () => {
    const mark = document.querySelector('.login-santa-hat');
    if (!mark) return;
    const sources = {
      'theme-christmas': 'assets/media/santa-hat-3d.svg?v=20261028-hat-svg-mirror-11',
      'theme-halloween': 'assets/media/halloween-avatar.svg?v=20261028-halloween-glow-1',
      'theme-easter': 'assets/media/easter-login-mark.svg?v=20261028-theme-mark-1',
      'theme-holy-week': 'assets/media/holy-week-login-mark.svg?v=20261028-theme-mark-1'
    };
    const activeTheme = Object.keys(sources).find(theme => document.body.classList.contains(theme));
    if (activeTheme && !mark.getAttribute('src')?.includes(sources[activeTheme].split('?')[0])) mark.setAttribute('src', sources[activeTheme]);
  };
  syncLoginThemeMark();
  new MutationObserver(syncLoginThemeMark).observe(document.body, { attributes:true, attributeFilter:['class'] });
})();


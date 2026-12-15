/* Añade la cotización de origen al visor existente de una orden. */
(() => {
  'use strict';

  if (window.__spOrderSourceQuote112) return;
  window.__spOrderSourceQuote112 = true;

  const exactQuoteFor = (app, task) => {
    const quotes = Array.isArray(app?.quotes) ? app.quotes : [];
    const byId = id => quotes.find(quote => String(quote?.id ?? '') === String(id ?? '')) || null;

    // The direct source id saved when an order is created is authoritative.
    const sourceId = String(task?.sourceQuoteId || '').trim();
    if (sourceId) return byId(sourceId);

    // Legacy links are accepted only when stored references identify one quote.
    const orderId = String(task?.id ?? '');
    const candidateIds = new Set();
    (Array.isArray(task?.quoteIds) ? task.quoteIds : []).forEach(id => {
      if (byId(id)) candidateIds.add(String(id));
    });
    quotes.forEach(quote => {
      if ((Array.isArray(quote?.orderIds) && quote.orderIds.map(String).includes(orderId)) || String(quote?.orderId || '') === orderId) {
        if (quote?.id != null) candidateIds.add(String(quote.id));
      }
    });
    return candidateIds.size === 1 ? byId([...candidateIds][0]) : null;
  };

  const addOriginSection = app => {
    const dialog = document.getElementById('payment-order-preview');
    const body = dialog?.querySelector('.payment-order-preview-body');
    if (!dialog || dialog.classList.contains('hidden') || !body) return;

    const taskId = String(dialog.dataset.taskId || '');
    const task = (Array.isArray(app?.tasks) ? app.tasks : []).find(item => String(item?.id ?? '') === taskId);
    const quote = exactQuoteFor(app, task);
    if (!quote || quote.id == null) {
      body.querySelector('.payment-order-preview-source-quote')?.remove();
      return;
    }

    let section = body.querySelector('.payment-order-preview-source-quote');
    if (!section) {
      section = document.createElement('section');
      section.className = 'payment-order-preview-section payment-order-preview-source-quote';
      const heading = document.createElement('h3');
      heading.textContent = 'Cotización de origen';
      const button = document.createElement('a');
      button.href = '#';
      button.className = 'payment-order-preview-source-quote-link';
      button.setAttribute('aria-label', 'Abrir cotización de origen');
      button.innerHTML = '<span></span> <span aria-hidden="true">↗</span>';
      button.addEventListener('click', event => {
        event.preventDefault();
        const currentApp = window.app;
        const quoteId = button.dataset.quoteId;
        const source = (Array.isArray(currentApp?.quotes) ? currentApp.quotes : []).find(item => String(item?.id ?? '') === quoteId);
        if (source && typeof currentApp.showQuotePreview === 'function') currentApp.showQuotePreview(source);
        else currentApp?.showToast?.('No se encontró la cotización de origen de esta orden.', 'error');
      });
      section.append(heading, button);
    }

    const quoteNumber = String(quote.number || quote.id).trim();
    const link = section.querySelector('.payment-order-preview-source-quote-link');
    link.dataset.quoteId = String(quote.id);
    link.setAttribute('aria-label', `Abrir cotización ${quoteNumber}`);
    link.title = `Abrir cotización ${quoteNumber}`;
    link.querySelector('span')?.replaceChildren(document.createTextNode(`Cotización N.º ${quoteNumber}`));

    // Keep the requested placement after the financial summary, without changing
    // the order preview's existing controls or close behavior.
    const finance = body.querySelector('.payment-order-preview-finance');
    const anchor = finance || body.querySelector('.payment-order-preview-deposit-history, .payment-order-preview-section, .payment-order-preview-evidence');
    if (anchor) anchor.insertAdjacentElement('afterend', section);
    else body.appendChild(section);
  };

  const install = () => {
    // PortonProApp is declared in a classic script's global lexical scope, so it
    // is not guaranteed to be exposed as window.PortonProApp. Use the live
    // application's prototype instead; this also ensures we wrap the class
    // that actually owns the open method.
    const prototype = window.app && Object.getPrototypeOf(window.app);
    if (!prototype || typeof prototype.openPaymentOrderPreview !== 'function' || prototype.openPaymentOrderPreview.__sourceQuote112) return false;
    const original = prototype.openPaymentOrderPreview;
    const wrapped = function (id, ...args) {
      const result = original.call(this, id, ...args);
      const app = this;
      requestAnimationFrame(() => addOriginSection(app));
      return result;
    };
    wrapped.__sourceQuote112 = true;
    prototype.openPaymentOrderPreview = wrapped;
    return true;
  };

  if (!install()) {
    let attempts = 0;
    const timer = window.setInterval(() => {
      if (install() || ++attempts >= 100) window.clearInterval(timer);
    }, 50);
  }
})();

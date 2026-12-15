/* Marca visualmente el número de orden cuando existe una cotización de origen verificable. */
(() => {
  'use strict';

  if (window.__spConsolidatedQuoteOrderBadge113) return;
  window.__spConsolidatedQuoteOrderBadge113 = true;

  const findSourceQuote = (app, task) => {
    const quotes = Array.isArray(app?.quotes) ? app.quotes : [];
    const byId = id => quotes.find(quote => String(quote?.id ?? '') === String(id ?? '')) || null;

    const sourceId = String(task?.sourceQuoteId || '').trim();
    if (sourceId) return byId(sourceId);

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

  const taskForOrder = (app, id) => (Array.isArray(app?.tasks) ? app.tasks : [])
    .find(task => String(task?.id ?? '') === String(id ?? '')) || null;

  const decorateOrderNumbers = app => {
    const area = document.querySelector('#archived-documents-panel #payment-table-area');
    if (!area) return;

    area.querySelectorAll('.payment-table tbody tr').forEach(row => {
      const number = row.querySelector('td:nth-child(2) small');
      if (!number) return;
      const id = number.textContent.trim();
      const quote = findSourceQuote(app, taskForOrder(app, id));
      number.classList.toggle('payment-source-quote-order-number', Boolean(quote));
    });

    area.querySelectorAll('.payment-mobile-card').forEach(card => {
      const top = card.querySelector('.payment-mobile-top > span');
      if (!top) return;
      const id = card.querySelector('[data-payment-view]')?.getAttribute('data-payment-view');
      if (!id) return;
      const quote = findSourceQuote(app, taskForOrder(app, id));
      const currentBadge = top.querySelector('.payment-source-quote-order-number');
      if (!quote) {
        if (currentBadge) {
          const original = currentBadge.textContent;
          currentBadge.replaceWith(document.createTextNode(original));
        }
        return;
      }
      if (currentBadge) return;

      const originalText = top.textContent;
      if (!originalText.endsWith(id)) return;
      const prefix = originalText.slice(0, -id.length).replace(/\s+$/, '');
      top.replaceChildren(document.createTextNode(`${prefix} `));
      const badge = document.createElement('span');
      badge.className = 'payment-source-quote-order-number';
      badge.textContent = id;
      top.appendChild(badge);
    });
  };

  const install = () => {
    const prototype = window.app && Object.getPrototypeOf(window.app);
    if (!prototype || typeof prototype.renderDocumentControlRecords !== 'function' || prototype.renderDocumentControlRecords.__quoteBadge113) return false;
    const original = prototype.renderDocumentControlRecords;
    const wrapped = function (...args) {
      const result = original.apply(this, args);
      decorateOrderNumbers(this);
      return result;
    };
    wrapped.__quoteBadge113 = true;
    prototype.renderDocumentControlRecords = wrapped;
    decorateOrderNumbers(window.app);
    return true;
  };

  if (!install()) {
    let attempts = 0;
    const timer = window.setInterval(() => {
      if (install() || ++attempts >= 100) window.clearInterval(timer);
    }, 50);
  }
})();

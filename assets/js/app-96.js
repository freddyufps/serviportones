(() => {
  'use strict';

  // Adds a source reference only to the Detalle cells in Bitácora Operativa.
  const install = () => {
    const app = window.app;
    const prototype = app?.constructor?.prototype;
    if (!prototype || typeof prototype.renderAdminAuditLog !== 'function') return false;
    if (prototype.__auditLogSourceReference96) return true;

    const original = prototype.renderAdminAuditLog;
    const auditStatuses = new Set(['REALIZADA', 'NO_REALIZADA', 'EN_PROCESO']);

    const auditRecords = instance => {
      const orders = (Array.isArray(instance.tasks) ? instance.tasks : [])
        .filter(task => task && (task.completedAt || auditStatuses.has(String(task.status || '').toUpperCase())))
        .map(task => ({ ...task, auditSourceKind: 'order', auditSourceReference: task.id }));
      const reports = (Array.isArray(instance.technicalReports) ? instance.technicalReports : [])
        .filter(report => report && (report.createdAt || report.updatedAt || report.inspectionDate || report.body))
        .map(report => ({
          auditDate: report.createdAt || report.updatedAt || report.inspectionDate,
          completedAt: null,
          completedAtMs: null,
          date: null,
          assignedTo: report.auditActorName || 'Administrador',
          client: report.client || '—',
          status: report.status || 'Realizado',
          observations: report.body || '—',
          evidence: Array.isArray(report.evidence) ? report.evidence : [],
          auditSourceKind: 'report',
          auditSourceReference: String(report.number || String(report.id || '').match(/INF-\d+/i)?.[0] || 'Sin número')
        }));
      const reportsAndOrders = [...orders, ...reports];
      const now = new Date();
      const currentWeekStart = instance.startOfAuditWeek(now);
      const currentWeekKey = instance.auditWeekKey(currentWeekStart);
      return reportsAndOrders.map(record => {
        const recordDate = instance.parseAuditLogDate(record.auditDate)
          || instance.parseAuditLogDate(record.completedAt)
          || instance.parseAuditLogDate(record.completedAtMs)
          || instance.parseAuditLogDate(record.date)
          || now;
        let weekStart = instance.startOfAuditWeek(recordDate);
        if (weekStart > currentWeekStart) weekStart = currentWeekStart;
        return { record, recordDate, weekStart, weekKey: instance.auditWeekKey(weekStart) };
      }).sort((a, b) => b.recordDate.getTime() - a.recordDate.getTime());
    };

    const addReferences = (body, records) => {
      if (!body) return;
      const rows = [...body.querySelectorAll('tr')].filter(row => row.children.length === 6);
      rows.forEach((row, index) => {
        const source = records[index]?.record;
        const detail = row.children[4];
        if (!source || !detail) return;
        if (source.auditSourceKind === 'report' && row.children[1]) {
          row.children[1].textContent = source.assignedTo || 'Administrador';
        }
        const label = source.auditSourceKind === 'report'
          ? 'Informe - ' + source.auditSourceReference
          : 'Orden - ' + (source.auditSourceReference || '—');
        const description = detail.textContent;
        const heading = document.createElement('div');
        heading.className = 'audit-log-source-reference';
        heading.textContent = label;
        const bodyText = document.createElement('div');
        bodyText.className = 'audit-log-source-description';
        bodyText.textContent = description;
        detail.replaceChildren(heading, bodyText);
      });
    };

    prototype.renderAdminAuditLog = function (...args) {
      const result = original.apply(this, args);
      const records = auditRecords(this);
      const now = new Date();
      const currentWeekKey = this.auditWeekKey(this.startOfAuditWeek(now));
      const currentRecords = records.filter(item => item.weekKey === currentWeekKey);
      const historyRecords = records.filter(item => item.weekKey === String(this.auditLogSelectedWeek || ''));
      addReferences(document.getElementById('audit-log-tbody'), currentRecords);
      addReferences(document.getElementById('audit-log-history-tbody'), historyRecords);
      return result;
    };
    prototype.renderAdminAuditLog.__auditLogSourceReference96 = true;
    prototype.__auditLogSourceReference96 = true;
    return true;
  };

  if (!install()) {
    document.addEventListener('DOMContentLoaded', () => {
      if (!install()) {
        const timer = window.setInterval(() => {
          if (install()) window.clearInterval(timer);
        }, 100);
        window.setTimeout(() => window.clearInterval(timer), 10000);
      }
    }, { once: true });
  }
})();

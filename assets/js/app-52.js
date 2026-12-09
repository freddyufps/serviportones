(() => {
  'use strict';
  const norm = value => String(value ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const timer = setInterval(() => {
    const instance = window.app;
    const AppClass = instance?.constructor;
    if (!instance || !AppClass?.prototype || !instance.__mobileClientModule47 || instance.__clientSearchStable52) return;
    clearInterval(timer);
    const proto = AppClass.prototype;
    instance.__clientSearchStable52 = true;
    instance.clientDirectorySearchValue = instance.clientDirectorySearchValue || '';
    instance.clientDirectoryLetter = String(instance.clientDirectoryLetter || '').toUpperCase();
    const CLIENT_LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#'];
    const clientLetter = client => {
      const first = norm(client?.name || '').charAt(0);
      return /^[a-z]$/.test(first) ? first.toUpperCase() : '#';
    };
    const matchingClients = (app, term) => (Array.isArray(app.clientDirectory) ? app.clientDirectory : [])
      .slice().sort((a,b) => String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity:'base' }))
      .filter(client => !term || [client.name,client.condo,client.documentNumber,client.address,client.email,client.phone,client.administrator].some(value => norm(value).includes(term)));

    const renderPageControls = (root, clients, letter, searching) => {
      const counts = new Map(CLIENT_LETTERS.map(key => [key,0]));
      clients.forEach(client => counts.set(clientLetter(client),(counts.get(clientLetter(client)) || 0) + 1));
      root.querySelectorAll('.clients-pagination').forEach(nav => {
        nav.hidden = clients.length === 0 || searching;
        nav.innerHTML = '';
        if (!clients.length) return;
        CLIENT_LETTERS.forEach(key => {
          const button = document.createElement('button');
          const count = counts.get(key) || 0;
          button.type = 'button'; button.className = 'clients-page-number'; button.dataset.clientLetter = key;
          button.textContent = key; button.title = `${key === '#' ? 'Otros' : key}: ${count} clientes`;
          button.setAttribute('aria-label',`${key === '#' ? 'Otros' : 'Letra ' + key}: ${count} clientes`);
          button.disabled = count === 0;
          if (key === letter) { button.classList.add('is-current'); button.setAttribute('aria-current','page'); }
          nav.appendChild(button);
        });
      });
    };

    const renderDirectoryLetter = function (root) {
      if (!root) return;
      const term = norm(root.querySelector('#clients-search')?.value ?? this.clientDirectorySearchValue ?? '');
      root.dataset.clientSearchSignature = term;
      const matches = matchingClients(this,term);
      const available = CLIENT_LETTERS.filter(key => matches.some(client => clientLetter(client) === key));
      if (!term && !available.includes(this.clientDirectoryLetter)) this.clientDirectoryLetter = available[0] || '';
      const letterClients = term ? matches : matches.filter(client => clientLetter(client) === this.clientDirectoryLetter);
      const records = (Array.isArray(this.clientDirectory) ? this.clientDirectory : []).slice()
        .sort((a,b) => String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity:'base' }));
      const indexById = new Map(records.map((client,index) => [String(client.id),index + 1]));
      const list = root.querySelector('.clients-list');
      const renderKey = `${root.dataset.clientDataSignature || ''}|${term}|${this.clientDirectoryLetter}`;
      if (list && root.dataset.clientRenderKey !== renderKey) {
        list.innerHTML = letterClients.length
          ? allCardsMarkup.call(this,letterClients,indexById)
          : `<div class="clients-empty clients-search-empty">${term ? 'No se encontraron clientes con esa búsqueda.' : 'No hay clientes en esta letra.'}</div>`;
        root.dataset.clientRenderKey = renderKey;
        if (window.lucide) window.lucide.createIcons({ root:list });
      }
      const top = root.querySelector('.clients-pagination-top');
      const bottom = root.querySelector('.clients-pagination-bottom');
      const range = matches.length
        ? (term ? `${matches.length} resultados · búsqueda en todas las letras` : `${this.clientDirectoryLetter === '#' ? 'Otros' : this.clientDirectoryLetter} · ${letterClients.length} clientes · ${records.length} en total`)
        : (term ? 'No se encontraron clientes' : '0 clientes');
      [top, bottom].forEach(nav => { if (nav) nav.setAttribute('aria-label',range); });
      const count = root.querySelector('.clients-count');
      if (count) count.textContent = range;
      renderPageControls(root,matches,this.clientDirectoryLetter,Boolean(term));
    };

    const ensurePaginationBars = root => {
      const count = root.querySelector('.clients-count');
      const list = root.querySelector('.clients-list');
      if (!count || !list) return;
      let top = root.querySelector('.clients-pagination-top');
      if (!top) { top = document.createElement('nav'); top.className = 'clients-pagination clients-pagination-top'; count.insertAdjacentElement('afterend',top); }
      let bottom = root.querySelector('.clients-pagination-bottom');
      if (!bottom) { bottom = document.createElement('nav'); bottom.className = 'clients-pagination clients-pagination-bottom'; list.insertAdjacentElement('afterend',bottom); }
    };

    const dataSignature = function () {
      return JSON.stringify((this.clientDirectory || []).map(c => [c.id,c.name,c.condo,c.documentNumber,c.address,c.email,c.phone,c.administrator]));
    };
    const allCardsMarkup = function (clients,indexById) {
      return clients.map(c => '<article class="client-card" data-client-search="'+esc([c.name,c.condo,c.documentNumber,c.address,c.email,c.phone,c.administrator].filter(Boolean).join(' '))+'"><small class="client-index">Cliente '+(indexById.get(String(c.id))||'')+'</small><b>'+esc(c.name)+'</b>'+(c.condo?'<span>Condominio: '+esc(c.condo)+'</span>':'')+(c.documentNumber?'<span>Documento: '+esc(c.documentNumber)+'</span>':'')+(c.address?'<span>Dirección: '+esc(c.address)+'</span>':'')+(c.phone?'<span>Teléfono: '+esc(c.phone)+'</span>':'')+(c.email?'<span>Correo: '+esc(c.email)+'</span>':'')+'<div class="client-card-actions"><button type="button" data-client-edit="'+esc(c.id)+'"><i data-lucide="pencil"></i><span>Editar</span></button><button type="button" data-client-delete="'+esc(c.id)+'" aria-label="Eliminar '+esc(c.name)+'"><i data-lucide="trash-2"></i><span>Eliminar</span></button></div></article>').join('');
    };
    proto.renderClientsDirectory = function () {
      if (!this.clientsDirectoryOpen) return;
      const host = document.getElementById('clients-view-container');
      if (!host) return;
      this.ensureClientDirectoryActions?.();
      let root = document.getElementById('clients-directory');
      if (!root) {
        host.classList.remove('hidden');
        host.innerHTML = '<section id="clients-directory"><div class="clients-head"><div><h3>Directorio de clientes</h3><p>Contactos centralizados para órdenes y cotizaciones.</p></div><div class="clients-actions clients-header-actions"><button type="button" onclick="app.exportClientsDirectory()">Exportar CSV</button><button class="primary" type="button" onclick="app.showClientEditor()">＋ Agregar cliente</button></div></div><div class="clients-tools"><input id="clients-search" type="search" name="client-directory-search-query" role="searchbox" aria-autocomplete="none" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" inputmode="search" data-form-type="other" data-lpignore="true" data-1p-ignore="true" placeholder="Buscar por nombre, documento, condominio o contacto…"><button type="button" onclick="app.pickClientsImport()">Importar Excel</button></div><div class="clients-count"></div><div class="clients-list"></div></section>';
        root = document.getElementById('clients-directory');
      }
      if (!root) return;
      const input = root.querySelector('#clients-search');
      if (input) {
        input.type = 'text';
        input.setAttribute('inputmode','search');
        input.setAttribute('enterkeyhint','search');
        input.setAttribute('autocomplete','off');
        input.setAttribute('autocorrect','off');
        input.setAttribute('spellcheck','false');
        input.value = this.clientDirectorySearchValue ?? input.value;
      }
      const records = Array.isArray(this.clientDirectory) ? this.clientDirectory : [];
      const version = Number(this.clientDirectorySnapshotVersion || 0);
      // Keep a cheap identity/version check for ordinary module switches. The
      // full directory signature is only needed after the actual data changes.
      const dataChanged = root._clientDirectoryDataRef !== records
        || root._clientDirectoryVersion !== version
        || root._clientDirectoryLength !== records.length;
      const signature = dataChanged ? dataSignature.call(this) : root.dataset.clientDataSignature;
      if (dataChanged) {
        root._clientDirectoryDataRef = records;
        root._clientDirectoryVersion = version;
        root._clientDirectoryLength = records.length;
      }
      root.dataset.clientDataSignature = signature || dataSignature.call(this);
      const title = document.getElementById('orders-view-title');
      if (title) title.textContent = 'Clientes';
      document.getElementById('section-admin-audit-log')?.classList.add('hidden');
      this.ensureClientsNav?.();
      ensurePaginationBars(root);
      renderDirectoryLetter.call(this,root);
    };

    proto.filterClientDirectory = function () {
      const root = document.getElementById('clients-directory');
      const input = root?.querySelector('#clients-search');
      const hadSearch = Boolean(root?.dataset.clientSearchSignature);
      if (input) this.clientDirectorySearchValue = input.value;
      const hasSearch = Boolean(norm(this.clientDirectorySearchValue || ''));
      if (!hadSearch && hasSearch) this.clientDirectoryBrowseLetter = this.clientDirectoryLetter;
      if (hadSearch && !hasSearch) this.clientDirectoryLetter = this.clientDirectoryBrowseLetter || '';
      if (root) renderDirectoryLetter.call(this,root);
    };

    if (!document.documentElement.dataset.clientPaginationRouter52) {
      document.documentElement.dataset.clientPaginationRouter52 = 'true';
      document.addEventListener('click', event => {
        const button = event.target instanceof Element ? event.target.closest('#clients-directory [data-client-letter]') : null;
        if (!button || button.disabled) return;
        const root = document.getElementById('clients-directory');
        if (!root || !window.app?.clientsDirectoryOpen) return;
        event.preventDefault();
        window.app.clientDirectoryLetter = button.dataset.clientLetter;
        renderDirectoryLetter.call(window.app,root);
        root.scrollIntoView({ behavior:'smooth', block:'start' });
      });
    }

  }, 40);
})();


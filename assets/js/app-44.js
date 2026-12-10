(() => {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const newestQuotes = list => (Array.isArray(list) ? list : []).map((quote,index) => {
    const sequence = String(quote?.number || '').match(/^COT\s*[-#]?\s*(\d+)$/i);
    const stamp = Date.parse(quote?.createdAt || quote?.updatedAt || quote?.date || '') || 0;
    return { quote, index, sequence:sequence ? Number(sequence[1]) : null, stamp };
  }).sort((a,b) => {
    if (a.sequence !== null && b.sequence !== null && a.sequence !== b.sequence) return b.sequence - a.sequence;
    if (a.stamp && b.stamp && a.stamp !== b.stamp) return b.stamp - a.stamp;
    if (a.sequence !== null && b.sequence === null) return -1;
    if (b.sequence !== null && a.sequence === null) return 1;
    return a.index - b.index;
  }).map(entry => entry.quote);
  const quoteRenderSignature = quote => JSON.stringify([
    quote?.number,quote?.client,quote?.condo,quote?.date,quote?.advisor,quote?.total
  ]);
  const dbOpen = () => new Promise((resolve,reject) => { const r=indexedDB.open('serviportones_quote_handles',1); r.onupgradeneeded=()=>r.result.createObjectStore('handles'); r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error); });
  const getDir = async () => { const db=await dbOpen(); return new Promise((resolve,reject)=>{ const r=db.transaction('handles').objectStore('handles').get('export'); r.onsuccess=()=>{db.close();resolve(r.result)}; r.onerror=()=>{db.close();reject(r.error)}; }); };
  const putDir = async h => { const db=await dbOpen(); return new Promise((resolve,reject)=>{ const tx=db.transaction('handles','readwrite'); tx.objectStore('handles').put(h,'export'); tx.oncomplete=()=>{db.close();resolve()}; tx.onerror=()=>{db.close();reject(tx.error)}; }); };
  const clearDir = async () => { const db=await dbOpen(); return new Promise((resolve,reject)=>{ const tx=db.transaction('handles','readwrite'); tx.objectStore('handles').delete('export'); tx.oncomplete=()=>{db.close();resolve()}; tx.onerror=()=>{db.close();reject(tx.error)}; }); };
  const patch = {
    async restoreQuoteDirectory(){ try { if(!window.indexedDB||!window.showDirectoryPicker)return; this.quoteDirectoryHandle=await getDir(); if(this.quoteDirectoryHandle){this.quoteSettings=this.quoteSettings||{};this.quoteSettings.directoryName=this.quoteDirectoryHandle.name;const e=document.getElementById('quote-directory-label');if(e)e.textContent=this.quoteDirectoryHandle.name;} } catch(e){console.info('[COTIZACIONES] No se restauró la carpeta',e);} },
    async chooseQuoteDirectory(){ if(this.currentUser?.role!=='admin')return this.showToast('Acceso reservado al Administrador.','error');if(!window.isSecureContext||!window.showDirectoryPicker)return this.showToast('Este navegador no permite elegir carpetas. Los PDF se guardarán en la ubicación configurada en Descargas.','info'); try { const h=await window.showDirectoryPicker({id:'serviportones-quotes',mode:'readwrite'});this.quoteDirectoryHandle=h;this.quoteSettings=this.quoteSettings||{};this.quoteSettings.directoryName=h.name;localStorage.setItem('spem_quote_settings_v1',JSON.stringify(this.quoteSettings));const label=document.getElementById('quote-directory-label');if(label)label.textContent=h.name;try{await putDir(h);this.showToast('Carpeta guardada para futuras cotizaciones.','success')}catch(storageError){console.warn('[COTIZACIONES] Carpeta disponible en esta sesión, pero no se pudo persistir.',storageError);this.showToast('Carpeta seleccionada para esta sesión; no se pudo guardar la preferencia.','info')} } catch(e){if(e.name!=='AbortError')this.showToast('No se pudo elegir la carpeta. Revisa los permisos del navegador.','error');} },
    async resetQuoteDirectory(){ if(this.currentUser?.role!=='admin')return this.showToast('Acceso reservado al Administrador.','error');try { if(window.indexedDB)await clearDir();this.quoteDirectoryHandle=null;this.quoteSettings=this.quoteSettings||{};delete this.quoteSettings.directoryName;localStorage.setItem('spem_quote_settings_v1',JSON.stringify(this.quoteSettings));const label=document.getElementById('quote-directory-label');if(label)label.textContent='Usar ubicación de Descargas del navegador';this.showToast('Se restableció la carpeta de descargas.','success'); } catch(e){console.error('[COTIZACIONES] No se pudo restablecer la carpeta.',e);this.showToast('No se pudo restablecer la carpeta.','error');} },
    quoteSummaryMarkup(){ const quotes=this.quotes||[],value=quotes.reduce((sum,q)=>sum+(Number(q.total)||0),0),clients=new Set(quotes.map(q=>String(q.client||'').trim().toLocaleLowerCase('es')).filter(Boolean)).size,now=new Date(),month=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`,money=n=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(Number(n)||0),stat=(label,amount)=>'<article><span>'+label+'</span><b>'+amount+'</b></article>'; return '<section class="payment-summary quotes-summary" aria-label="Resumen de cotizaciones">'+stat('Cotizaciones registradas',quotes.length)+stat('Valor total cotizado',money(value))+stat('Clientes con propuesta',clients)+stat('Promedio por propuesta',money(quotes.length?value/quotes.length:0))+stat('Cotizaciones de este mes',quotes.filter(q=>String(q.date||'').startsWith(month)).length)+'</section><div class="quotes-visible-count" id="quotes-visible-count"></div>'; },
    quoteArchiveMarkup(){ const quotes=newestQuotes(this.quotes),values=k=>[...new Set(quotes.map(q=>q[k]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')),opts=(a,label)=>'<option value="">'+label+'</option>'+a.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join(''),rows=quotes.map(q=>this.quoteRow(q).replace(/class=(['"])quote-archive-row\1/, 'class="quote-archive-row" data-quote-id="'+esc(q.id)+'" data-quote-render-signature="'+esc(quoteRenderSignature(q))+'"')).join(''),empty=rows?'':'<div class="quotes-empty" id="quotes-empty-state"><span>✦</span><b>Aún no hay cotizaciones</b><p>Las propuestas guardadas aparecerán aquí.</p></div>'; return '<div class="quotes-archive"><div class="quotes-archive-heading"><div><span class="quote-form-kicker">ARCHIVO COMERCIAL</span><h3>Cotizaciones Archivadas</h3><p>Consulta y administra tus propuestas.</p></div><button onclick="app.openQuoteForm()">＋ Nueva cotización</button></div>'+this.quoteSummaryMarkup()+'<div class="quotes-filters"><input id="quotes-search" type="search" name="quote-archive-search-query" role="searchbox" aria-autocomplete="none" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" inputmode="search" data-form-type="other" data-lpignore="true" data-1p-ignore="true" placeholder="Buscar cliente, número o condominio" aria-label="Buscar cotizaciones archivadas"><input id="quotes-month" type="month" onchange="app.filterQuotes()"><select id="quotes-client" onchange="app.filterQuotes()">'+opts(values('client'),'Todos los clientes')+'</select><select id="quotes-condo" onchange="app.filterQuotes()">'+opts(values('condo'),'Todos los condominios')+'</select><select id="quotes-advisor" onchange="app.filterQuotes()">'+opts(values('advisor'),'Todos los asesores')+'</select></div><div id="quotes-archive-list">'+rows+empty+'<div class="quotes-empty hidden" id="quotes-no-results"><span>⌕</span><b>Sin resultados para esos filtros</b><p>Prueba cambiando la búsqueda o los filtros.</p></div></div></div>'; },
    updateQuoteArchiveSummary(){ const root=document.querySelector('#quotes-view-container .quotes-archive, #quotes-shell:not(.hidden) .quotes-archive'); if(!root)return; const values=this.quoteSummaryMarkup().match(/<article>[\s\S]*?<\/article>/g)||[]; root.querySelector('.quotes-summary')?.replaceChildren(...values.map(html=>{const template=document.createElement('template');template.innerHTML=html;return template.content.firstElementChild})); },
    refreshQuoteArchiveRows(force=false){
      if(!this.quoteArchiveInlineOpen)return;
      const root=document.querySelector('#quotes-view-container .quotes-archive');
      if(!root)return;
      const search=root.querySelector('#quotes-search');
      if(!force&&search&&document.activeElement===search){this.quoteArchiveRowsRefreshPending=true;return}
      const list=root.querySelector('#quotes-archive-list');
      if(!list)return;

      const oldRows=[...list.querySelectorAll('.quote-archive-row[data-quote-id]')];
      const existing=new Map(oldRows.map(row=>[row.dataset.quoteId,row]));
      const nextRows=[];
      for(const quote of newestQuotes(this.quotes)){
        const id=String(quote?.id??'');
        const signature=quoteRenderSignature(quote);
        const current=existing.get(id);
        if(current&&current.dataset.quoteRenderSignature===signature){
          nextRows.push(current);
        }else{
          const markup=this.quoteRow(quote).replace(/class=(['"])quote-archive-row\1/, 'class="quote-archive-row" data-quote-id="'+esc(id)+'"');
          const template=document.createElement('template');
          template.innerHTML=markup;
          const row=template.content.firstElementChild;
          if(!row)continue;
          row.dataset.quoteId=id;
          row.dataset.quoteRenderSignature=signature;
          nextRows.push(row);
        }
        existing.delete(id);
      }

      const sameOrder=oldRows.length===nextRows.length&&oldRows.every((row,index)=>row.dataset.quoteId===nextRows[index].dataset.quoteId);
      if(sameOrder){
        oldRows.forEach((row,index)=>{if(row!==nextRows[index])row.replaceWith(nextRows[index])});
      }else{
        const emptyNode=list.querySelector('#quotes-empty-state')||(()=>{const template=document.createElement('template');template.innerHTML='<div class="quotes-empty" id="quotes-empty-state"><span>✦</span><b>Aún no hay cotizaciones</b><p>Las propuestas guardadas aparecerán aquí.</p></div>';return template.content.firstElementChild})();
        const noResultsNode=list.querySelector('#quotes-no-results')||(()=>{const template=document.createElement('template');template.innerHTML='<div class="quotes-empty hidden" id="quotes-no-results"><span>⌕</span><b>Sin resultados para esos filtros</b><p>Prueba cambiando la búsqueda o los filtros.</p></div>';return template.content.firstElementChild})();
        list.replaceChildren(...nextRows,...(nextRows.length?[]:[emptyNode]),noResultsNode);
      }

      this.quoteArchiveRowsRefreshPending=false;
      this.updateQuoteArchiveSummary();
      this.filterQuotes();
    },
    quoteArchiveInlineOpen:false,
    quoteArchiveCommittedSearch:'',
    quoteArchiveRowsRefreshPending:false,
    renderQuoteArchiveInline(searchState=null){const host=document.getElementById('quotes-view-container');if(!host||!this.quoteArchiveInlineOpen)return;host.classList.remove('hidden');document.getElementById('quotes-shell')?.classList.add('hidden');document.body.classList.remove('quotes-open');const title=document.getElementById('orders-view-title');if(host.querySelector('.quotes-archive')&&String(title?.textContent||'').trim().toLocaleLowerCase()==='cotizaciones archivadas'){this.filterQuotes();return}host.innerHTML=this.quoteArchiveMarkup();host.style.display='block';host.style.width='100%';const search=host.querySelector('#quotes-search');if(searchState&&search){search.value=searchState.value;if(searchState.focused){search.focus({preventScroll:true});if(searchState.selectionStart!==null)search.setSelectionRange(searchState.selectionStart,searchState.selectionEnd)}}if(title)title.textContent='Cotizaciones archivadas';const count=document.getElementById('filtered-count');if(count){count.textContent=String((this.quotes||[]).length);count.classList.add('hidden')}const audit=document.getElementById('section-admin-audit-log');if(audit)audit.classList.add('hidden');const nav=document.getElementById('orders-view-navigation');if(nav){nav.querySelectorAll('[data-order-view]').forEach(b=>{b.setAttribute('aria-current','false');b.classList.remove('is-current')});const back=nav.querySelector('[data-order-view="active"]');back?.classList.remove('hidden');const archive=nav.querySelector('#btn-archived-quotes');archive?.classList.add('is-current')}this.filterQuotes();if(window.lucide)window.lucide.createIcons({root:host})},
    openQuotesArchive(){if(this.currentUser?.role!=='admin')return;this.technicalReportsArchiveOpen=false;if(!this.quoteArchiveInlineOpen){this.quoteArchiveCommittedSearch='';this.quoteArchiveRowsRefreshPending=false}this.quoteArchiveInlineOpen=true;this.clientsDirectoryOpen=false;this.showArchivedTasks=false;this.showDocumentControl=false;this.quoteConsolidationOpen=false;document.getElementById('tasks-container')?.classList.add('hidden');document.getElementById('clients-view-container')?.classList.add('hidden');document.getElementById('reports-view-container')?.classList.add('hidden');document.getElementById('quotes-view-container')?.classList.remove('hidden');document.getElementById('quotes-shell')?.classList.add('hidden');document.body.classList.remove('quotes-open');this.renderQuoteArchiveInline()},
    closeQuotesArchiveInline(){this.quoteArchiveInlineOpen=false;document.getElementById('quotes-view-container')?.classList.add('hidden');const host=document.getElementById('quotes-view-container');if(host){host.style.display='';host.style.width='';host.style.gridTemplateColumns=''}},
    filterQuotes(){const root=document.querySelector('#quotes-shell:not(.hidden) .quotes-archive, #quotes-view-container .quotes-archive');if(!root)return;const v=id=>root.querySelector('#'+id)?.value||'',norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es'),term=norm(this.quoteArchiveCommittedSearch||''),month=v('quotes-month'),client=v('quotes-client'),condo=v('quotes-condo'),advisor=v('quotes-advisor'),byId=new Map((this.quotes||[]).map(q=>[String(q.id),q]));let shown=0;root.querySelectorAll('.quote-archive-row').forEach(row=>{const q=byId.get(row.dataset.quoteId)||{},match=(!term||norm([q.number,q.client,q.condo,q.address].join(' ')).includes(term))&&(!month||String(q.date||'').startsWith(month))&&(!client||q.client===client)&&(!condo||q.condo===condo)&&(!advisor||q.advisor===advisor);row.classList.toggle('hidden',!match);if(match)shown++});const total=(this.quotes||[]).length,noResults=root.querySelector('#quotes-no-results'),empty=root.querySelector('#quotes-empty-state');if(noResults)noResults.classList.toggle('hidden',shown>0||!total);if(empty)empty.classList.toggle('hidden',Boolean(total));const count=root.querySelector('#quotes-visible-count');if(count)count.textContent=shown+' de '+total+' cotizaciones';if(this.quoteArchiveInlineOpen){const top=document.getElementById('filtered-count');if(top)top.textContent=String(shown)} },
    decorateQuoteOrderCards(){
      const quotes=Array.isArray(this.quotes)?this.quotes:[];
      const tasks=Array.isArray(this.tasks)?this.tasks:[];
      document.querySelectorAll('#tasks-container [data-task-id]').forEach(card=>{
        // Remove the old count-only chip; it duplicated the exact source quote
        // link and was appended outside the card action row, making the card taller.
        card.querySelectorAll('.order-quotes-link:not([data-quote-id])').forEach(button=>button.remove());
        const taskId=String(card.dataset.taskId||'');
        const task=tasks.find(item=>String(item?.id||'')===taskId);
        let quoteId='',quote=null;

        // Orders created through "Asignar Orden" carry the exact source id.
        // It wins over legacy reverse links, which can point to another order
        // when a quote has been used more than once.
        if(task&&String(task.sourceQuoteId||'').trim()){
          quoteId=String(task.sourceQuoteId).trim();
          quote=quotes.find(item=>String(item?.id||'')===quoteId)||null;
        }else if(task){
          // Older orders may not have sourceQuoteId. Use legacy relationships
          // only when they identify one quote unambiguously; never show a
          // guessed or cross-linked quote.
          const candidates=new Set();
          const taskQuoteIds=Array.isArray(task.quoteIds)?task.quoteIds.map(String):[];
          taskQuoteIds.forEach(id=>{if(quotes.some(item=>String(item?.id||'')===id))candidates.add(id)});
          quotes.forEach(item=>{
            const hasOrderArray=Array.isArray(item?.orderIds)&&item.orderIds.map(String).includes(taskId);
            const hasLegacyOrder=String(item?.orderId||'')===taskId;
            if(hasOrderArray||hasLegacyOrder)candidates.add(String(item.id));
          });
          if(candidates.size===1){quoteId=[...candidates][0];quote=quotes.find(item=>String(item?.id||'')===quoteId)||null;}
        }

        let wrapper=card.querySelector('.order-quotes-actions');
        const quoteNumber=String(quote?.number||task?.sourceQuoteNumber||'').trim();
        if(!quoteId||!quoteNumber){wrapper?.remove();return;}
        if(!wrapper){wrapper=document.createElement('div');wrapper.className='order-quotes-actions';card.appendChild(wrapper);}
        wrapper.replaceChildren();
        const button=document.createElement('button');
        button.type='button';
        button.className='order-quotes-link';
        button.dataset.quoteId=quoteId;
        button.textContent='✦ '+quoteNumber+' · Abrir';
        button.addEventListener('click',()=>{
          const exactQuote=(this.quotes||[]).find(item=>String(item?.id||'')===button.dataset.quoteId);
          if(exactQuote)this.showQuotePreview(exactQuote);
          else this.showToast?.('No se encontró la cotización de origen de esta orden.','error');
        });
        wrapper.appendChild(button);
      });
    }
  };
  const archiveStyle=document.createElement('style');archiveStyle.textContent="\n#quotes-view-container:not(.hidden):has(.quotes-archive){display:block!important;width:100%!important;grid-template-columns:minmax(0,1fr)!important}.quotes-archive{box-sizing:border-box;width:100%;padding:clamp(12px,2vw,22px);border:1px solid #dbe5ef;border-radius:18px;background:linear-gradient(145deg,#fff,#f7f9fc);box-shadow:0 8px 26px rgba(22,43,67,.06)}.quotes-archive-heading{margin-bottom:12px}.quotes-archive-heading h3{font-size:18px!important}.quotes-filters{grid-template-columns:minmax(220px,1fr) repeat(4,minmax(115px,160px));gap:8px;padding:9px}.quote-archive-row{margin-top:8px;padding:10px 12px;border-radius:12px}.quote-archive-main{gap:3px}.quote-archive-actions{gap:5px}.quote-archive-actions button{padding:6px 8px}.quotes-archive .quote-archive-row.hidden,.quotes-archive .quotes-empty.hidden{display:none!important}.quotes-archive .quotes-visible-count{display:block!important;margin:8px 2px;color:#64748b;font-size:12px}@media(max-width:900px){.quotes-filters{grid-template-columns:repeat(3,minmax(0,1fr))}.quotes-filters input:first-child{grid-column:span 2}}@media(max-width:600px){.quotes-archive{padding:12px;border-radius:14px}.quotes-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.quotes-filters input:first-child{grid-column:1/-1}.quotes-archive-heading{align-items:center}.quotes-archive-heading h3{font-size:16px!important}.quotes-archive-heading>button{padding:8px 9px;font-size:10px}}\n";document.head.appendChild(archiveStyle);
  const install=()=>{
    if(!window.app||!app.__quoteModule||app.__quoteModule44)return false;
    app.__quoteModule44=true;
    Object.assign(PortonProApp.prototype,patch);
    // app-43 created openQuotesArchive as an own property on the singleton,
    // shadowing this inline implementation. Keep the public method on the
    // instance aligned with the module route so all callers use one view.
    app.openQuotesArchive = PortonProApp.prototype.openQuotesArchive;
    app.restoreQuoteDirectory();
    app.observeQuoteOrderCards();
    app.decorateQuoteOrderCards();
    const p=PortonProApp.prototype;
    ['showArchivedOrdersView','showActiveOrdersView','openDocumentControl','openClientsDirectory'].forEach(method=>{
      const original=p[method];
      if(original&&!original.quoteArchiveReset){const wrapped=function(...args){this.closeQuotesArchiveInline();return original.apply(this,args);};wrapped.quoteArchiveReset=true;p[method]=wrapped;}
    });
    const countRender=p.renderQuotesCount;
    if(countRender&&!p.renderQuotesCountInlineArchive){
      p.renderQuotesCountInlineArchive=true;
      p.renderQuotesCount=function(...args){const result=countRender.apply(this,args);if(this.quoteArchiveInlineOpen)this.refreshQuoteArchiveRows();else this.updateQuoteArchiveSummary();return result;};
    }
    const open=p.openSettingsModal;
    p.openSettingsModal=function(...args){const result=open.apply(this,args);this.installQuoteSettingsRoute();if(window.lucide)lucide.createIcons();return result;};
    const preview=p.showQuotePreview;
    p.showQuotePreview=function(quote){if(quote)this.quoteCurrentId=quote.id||null;return preview.call(this,quote);};
    return true;
  };
  window.addEventListener('DOMContentLoaded',()=>{const t=setInterval(()=>{if(install())clearInterval(t);},50);});
})();

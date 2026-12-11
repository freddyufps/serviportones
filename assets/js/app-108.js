(() => {
  'use strict';

  const advances = [
    {id:'demo-1',day:0,date:'07 dic',year:'2026',worker:'Alexis',amount:15000,note:'Transporte',status:'Pendiente'},
    {id:'demo-2',day:1,date:'08 dic',year:'2026',worker:'JP',amount:15000,note:'Anticipo personal',status:'Pendiente'},
    {id:'demo-3',day:2,date:'09 dic',year:'2026',worker:'Luis',amount:10000,note:'Apoyo de transporte',status:'Pendiente'},
    {id:'demo-4',day:3,date:'10 dic',year:'2026',worker:'Alexis',amount:8000,note:'Anticipo anterior',status:'Descontado'},
    {id:'demo-5',day:4,date:'11 dic',year:'2026',worker:'Alexis',amount:10000,note:'Repuesto menor',status:'Pendiente'}
  ];
  let advanceSequence=6;
  const weekdays=[['Lunes','07 dic'],['Martes','08 dic'],['Miércoles','09 dic'],['Jueves','10 dic'],['Viernes','11 dic'],['Sábado','12 dic']];
  const pesos=value=>'$ '+new Intl.NumberFormat('es-CO',{maximumFractionDigits:0}).format(value);
  const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const employeeAvatar=name=>({Alexis:'A',JP:'J',Luis:'L'})[name]||String(name||'?').slice(0,1).toUpperCase();

  function renderAgenda(){
    return weekdays.map(([name,date],day)=>{
      const records=advances.filter(item=>item.day===day);
      return `<section class="adv-day${day===4?' is-today':''}"><header><div><b>${name}</b><span>${date}</span></div><small>${records.length} ${records.length===1?'anticipo':'anticipos'}</small></header>${records.length?records.map(item=>`<article class="adv-entry${item.status==='Descontado'?' is-discounted':''}"><div class="adv-entry-top"><span class="adv-avatar">${esc(employeeAvatar(item.worker))}</span><b>${esc(item.worker)}</b><span class="adv-entry-status">${esc(item.status)}</span></div>${item.status==='Pendiente'?`<button type="button" class="adv-delete-button" data-delete-advance="${esc(item.id)}" title="Eliminar anticipo" aria-label="Eliminar anticipo de ${esc(item.worker)} por ${pesos(item.amount)}"><i data-lucide="trash-2" aria-hidden="true"></i></button>`:''}<strong>${pesos(item.amount)}</strong><p>${esc(item.note)}</p></article>`).join(''):'<div class="adv-day-empty"><span>—</span><small>Sin anticipos</small></div>'}</section>`;
    }).join('');
  }

  function pendingByWorker(){
    const grouped=new Map();
    advances.filter(item=>item.status==='Pendiente').forEach(item=>{
      const current=grouped.get(item.worker)||{worker:item.worker,amount:0,count:0};current.amount+=item.amount;current.count++;grouped.set(item.worker,current);
    });
    return [...grouped.values()].sort((a,b)=>a.worker.localeCompare(b.worker,'es'));
  }

  function renderPending(){
    const rows=pendingByWorker();
    return rows.length?rows.map(person=>`<article class="adv-pending-row"><span class="adv-avatar">${esc(employeeAvatar(person.worker))}</span><div class="adv-pending-person"><b>${esc(person.worker)}</b><small>${person.count} ${person.count===1?'anticipo pendiente':'anticipos pendientes'}</small></div><strong>${pesos(person.amount)}</strong><button type="button" class="adv-discount-button" data-discount-worker="${esc(person.worker)}">Descontar</button></article>`).join(''):'<div class="adv-pending-empty"><span class="adv-empty-check"><i data-lucide="check" aria-hidden="true"></i></span><b>Todo al día</b><small>No hay anticipos pendientes por descontar.</small></div>';
  }

  function renderHistory(){
    const items=advances.filter(item=>item.status==='Descontado').slice().reverse();
    return items.length?items.map(item=>`<article class="adv-history-row"><time>${item.date} · ${item.year}</time><div class="adv-history-person"><b>${esc(item.worker)}</b><span>${esc(item.note)}</span></div><strong>${pesos(item.amount)}</strong><em class="is-paid">Descontado</em></article>`).join(''):'<div class="adv-history-empty">Los anticipos descontados aparecerán aquí.</div>';
  }

  function refreshPreview(root){
    root.querySelector('.adv-agenda').innerHTML=renderAgenda();
    root.querySelector('.adv-pending-list').innerHTML=renderPending();
    root.querySelector('.adv-history-rows').innerHTML=renderHistory();
    const pendingCount=advances.filter(item=>item.status==='Pendiente').length;
    const badge=document.querySelector('#btn-nav-advances b');
    const navButton=document.getElementById('btn-nav-advances');
    if(badge){badge.textContent=String(pendingCount);badge.hidden=pendingCount===0;}
    navButton?.classList.toggle('has-pending',pendingCount>0);
    const total=root.querySelector('.adv-pending-total');
    if(total)total.textContent=pesos(advances.filter(item=>item.status==='Pendiente').reduce((sum,item)=>sum+item.amount,0));
    if(window.lucide)lucide.createIcons({root});
  }

  function install(){
    const financeEntry=document.getElementById('admin-finance-entry'),settings=document.getElementById('btn-nav-settings');
    if(!financeEntry||!settings||document.getElementById('btn-nav-advances'))return false;
    const button=document.createElement('button');
    button.id='btn-nav-advances';button.type='button';button.className='advances-nav-button has-pending';button.setAttribute('aria-label','Anticipos');button.title='Anticipos';button.innerHTML='<i data-lucide="hand-coins" aria-hidden="true"></i><span>Anticipos</span><b>4</b>';
    financeEntry.prepend(button);
    const root=document.createElement('div');root.id='advances-preview-root';root.className='advances-preview-root';root.hidden=true;
    root.innerHTML=`<div class="adv-backdrop" data-adv-close></div><section class="adv-window" role="dialog" aria-modal="true" aria-labelledby="adv-title">
      <header class="adv-header"><div class="adv-brand"><span class="adv-brand-icon"><i data-lucide="hand-coins" aria-hidden="true"></i></span><div><span class="adv-kicker">CONTROL FINANCIERO · PERSONAL</span><h1 id="adv-title">Anticipos</h1><p>Anticipos entregados y descuentos del equipo</p></div></div><button class="adv-close" type="button" data-adv-close aria-label="Cerrar Anticipos">×</button></header>
      <div class="adv-content"><div class="adv-toolbar"><div><span class="adv-section-kicker">SEMANA LABORAL</span><h2>7 – 12 de diciembre, 2026</h2></div><div class="adv-toolbar-actions"><button type="button" class="adv-quiet-button" aria-label="Semana anterior">‹</button><button type="button" class="adv-quiet-button" aria-label="Semana siguiente">›</button><button type="button" class="adv-primary-button" data-adv-new><i data-lucide="plus" aria-hidden="true"></i> Nuevo anticipo</button></div></div>
      <div class="adv-week-note"><i data-lucide="info" aria-hidden="true"></i><span>Los anticipos pendientes permanecen aquí hasta confirmar su descuento.</span></div>
      <div class="adv-main-grid"><div class="adv-agenda">${renderAgenda()}</div><aside class="adv-pending-panel"><header><span class="adv-section-kicker">SEGUIMIENTO</span><h2>Pendientes por descontar</h2><p>El saldo se conserva hasta registrar el descuento.</p></header><div class="adv-pending-list">${renderPending()}</div><footer><span>Total pendiente</span><b class="adv-pending-total">${pesos(advances.filter(item=>item.status==='Pendiente').reduce((sum,item)=>sum+item.amount,0))}</b></footer></aside></div>
      <section class="adv-history"><header class="adv-subsection-heading"><div><span class="adv-section-kicker">BITÁCORA</span><h2>Historial de descuentos</h2></div><span class="adv-demo-label">VISTA DE PROPUESTA</span></header><div class="adv-history-table"><div class="adv-history-rows">${renderHistory()}</div></div></section>
      <p class="adv-preview-footnote"><i data-lucide="eye" aria-hidden="true"></i> Propuesta local: los registros de demostración solo viven mientras esta página permanezca abierta.</p></div></section>
      <div class="adv-child-modal" data-adv-form-modal hidden><div class="adv-child-backdrop" data-adv-form-close></div><section class="adv-child-card" role="dialog" aria-modal="true" aria-labelledby="adv-form-title"><header><span class="adv-child-icon"><i data-lucide="wallet" aria-hidden="true"></i></span><div><h2 id="adv-form-title">Nuevo anticipo</h2><p>Agrega un movimiento a la semana de muestra.</p></div><button type="button" data-adv-form-close aria-label="Cerrar formulario">×</button></header><form data-adv-form><label>Trabajador<select name="worker" required><option>Alexis</option><option>JP</option><option>Luis</option></select></label><label>Fecha<input name="date" type="date" value="2026-12-11" min="2026-12-07" max="2026-12-12" required></label><label>Valor entregado<input name="amount" type="number" min="1" step="1" placeholder="$ 0" required></label><label>Observación<input name="note" maxlength="160" placeholder="Motivo o detalle" required></label><footer><button type="button" class="adv-form-cancel" data-adv-form-close>Cancelar</button><button type="submit" class="adv-primary-button"><i data-lucide="check" aria-hidden="true"></i> Agregar a la propuesta</button></footer></form></section></div>
      <div class="adv-child-modal" data-adv-confirm-modal hidden><div class="adv-child-backdrop" data-adv-confirm-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-confirm-title"><header><span class="adv-child-icon is-red"><i data-lucide="circle-alert" aria-hidden="true"></i></span><div><h2 id="adv-confirm-title">Confirmar descuento</h2><p>Verifica el anticipo antes de marcarlo.</p></div><button type="button" data-adv-confirm-close aria-label="Cerrar confirmación">×</button></header><p class="adv-confirm-copy">¿Desea registrar este descuento?</p><dl><div><dt>Empleado</dt><dd data-confirm-worker></dd></div><div><dt>Valor</dt><dd data-confirm-amount></dd></div></dl><footer><button type="button" class="adv-form-cancel" data-adv-confirm-close>Cancelar</button><button type="button" class="adv-confirm-button" data-confirm-discount>Confirmar</button></footer></section></div>
      <div class="adv-child-modal" data-adv-delete-modal hidden><div class="adv-child-backdrop" data-adv-delete-close></div><section class="adv-child-card adv-confirm-card" role="dialog" aria-modal="true" aria-labelledby="adv-delete-title"><header><span class="adv-child-icon is-red"><i data-lucide="trash-2" aria-hidden="true"></i></span><div><h2 id="adv-delete-title">Eliminar anticipo</h2><p>Esta acción quitará este registro de la propuesta.</p></div><button type="button" data-adv-delete-close aria-label="Cerrar confirmación">×</button></header><p class="adv-confirm-copy">¿Desea eliminar este anticipo?</p><dl><div><dt>Empleado</dt><dd data-delete-worker></dd></div><div><dt>Valor</dt><dd data-delete-amount></dd></div></dl><footer><button type="button" class="adv-form-cancel" data-adv-delete-close>Cancelar</button><button type="button" class="adv-delete-confirm-button" data-confirm-delete>Eliminar</button></footer></section></div>`;
    document.body.appendChild(root);
    let selectedWorker='',selectedDeleteId='';
    const closeModal=selector=>{const modal=root.querySelector(selector);if(modal)modal.hidden=true;};
    button.addEventListener('click',()=>{root.hidden=false;document.body.classList.add('advances-preview-open');if(window.lucide)lucide.createIcons({root});});
    root.addEventListener('click',event=>{
      if(event.target.closest('[data-adv-close]')){root.hidden=true;root.querySelectorAll('.adv-child-modal').forEach(modal=>modal.hidden=true);document.body.classList.remove('advances-preview-open');return;}
      if(event.target.closest('[data-adv-new]')){root.querySelector('[data-adv-form-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-form-modal]')});root.querySelector('[name="worker"]')?.focus({preventScroll:true});return;}
      if(event.target.closest('[data-adv-form-close]')){closeModal('[data-adv-form-modal]');return;}
      if(event.target.closest('[data-adv-confirm-close]')){closeModal('[data-adv-confirm-modal]');return;}
      const discount=event.target.closest('[data-discount-worker]');
      if(discount){selectedWorker=discount.dataset.discountWorker;const amount=pendingByWorker().find(item=>item.worker===selectedWorker)?.amount||0;root.querySelector('[data-confirm-worker]').textContent=selectedWorker;root.querySelector('[data-confirm-amount]').textContent=pesos(amount);root.querySelector('[data-adv-confirm-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-confirm-modal]')});}
      const removeAdvance=event.target.closest('[data-delete-advance]');
      if(removeAdvance){selectedDeleteId=removeAdvance.dataset.deleteAdvance;const item=advances.find(record=>record.id===selectedDeleteId&&record.status==='Pendiente');if(item){root.querySelector('[data-delete-worker]').textContent=item.worker;root.querySelector('[data-delete-amount]').textContent=pesos(item.amount);root.querySelector('[data-adv-delete-modal]').hidden=false;if(window.lucide)lucide.createIcons({root:root.querySelector('[data-adv-delete-modal]')});}return;}
      if(event.target.closest('[data-adv-delete-close]')){closeModal('[data-adv-delete-modal]');return;}
      if(event.target.closest('[data-confirm-delete]')){const index=advances.findIndex(item=>item.id===selectedDeleteId&&item.status==='Pendiente');if(index>=0)advances.splice(index,1);selectedDeleteId='';closeModal('[data-adv-delete-modal]');refreshPreview(root);return;}
      if(event.target.closest('[data-confirm-discount]')){const rows=advances.filter(item=>item.worker===selectedWorker&&item.status==='Pendiente');rows.forEach(item=>{item.status='Descontado';item.discountedAt='11 dic 2026';});closeModal('[data-adv-confirm-modal]');refreshPreview(root);}
    });
    root.querySelector('[data-adv-form]').addEventListener('submit',event=>{
      event.preventDefault();const form=event.currentTarget,data=new FormData(form),iso=String(data.get('date')),date=new Date(`${iso}T12:00:00`),worker=String(data.get('worker')),amount=Number(data.get('amount')),note=String(data.get('note')).trim();if(!amount||!note)return;
      const day=(date.getDay()+6)%7,dateLabel=new Intl.DateTimeFormat('es-CO',{day:'2-digit',month:'short'}).format(date).replace('.','');advances.push({id:`demo-${advanceSequence++}`,day,date:dateLabel,year:String(date.getFullYear()),worker,amount,note,status:'Pendiente'});closeModal('[data-adv-form-modal]');form.reset();form.elements.date.value='2026-12-11';refreshPreview(root);
    });
    const dateField=root.querySelector('[data-adv-form] [name="date"]');
    dateField?.addEventListener('click',()=>{try{dateField.showPicker?.();}catch(_){/* El navegador puede abrir su selector nativo con el clic del campo. */}});
    document.addEventListener('keydown',event=>{if(event.key!=='Escape'||root.hidden)return;const confirm=root.querySelector('[data-adv-confirm-modal]'),form=root.querySelector('[data-adv-form-modal]'),remove=root.querySelector('[data-adv-delete-modal]');if(!remove.hidden)closeModal('[data-adv-delete-modal]');else if(!confirm.hidden)closeModal('[data-adv-confirm-modal]');else if(!form.hidden)closeModal('[data-adv-form-modal]');else{root.hidden=true;document.body.classList.remove('advances-preview-open');}});
    if(window.lucide)lucide.createIcons({root});return true;
  }

  if(!install()){const observer=new MutationObserver(()=>{if(install())observer.disconnect();});observer.observe(document.body,{childList:true,subtree:true});window.setTimeout(()=>observer.disconnect(),30000);}
})();

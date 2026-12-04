// RentInOrbit V179 — reliable modal portals, universal account mode and simplified supplier actions.
(function supplierUxV179(){
  const $=id=>document.getElementById(id);
  const lang=()=>window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang||'lt';
  const copy={
    lt:{rentalMenu:'Mano nuomos',supplierOrders:'Gauti užsakymai',account:'Paskyros meniu',startSupplying:'Pradėti nuomoti',upgradeOk:'Tiekėjo funkcijos įjungtos tai pačiai paskyrai.',myBookings:'Mano užsakymai',noListings:'Kalendorius atsiras, kai įkelsi pirmą skelbimą.',addFirst:'+ Įkelti pirmą skelbimą',messages:'Žinutės',help:'Pagalba ir DUK',logout:'Atsijungti',close:'Uždaryti',calendar:'Kalendorius',item:'Skelbimas',from:'Nuo',to:'Iki',refresh:'Atnaujinti'},
    en:{rentalMenu:'My rentals',supplierOrders:'Received orders',account:'Account menu',startSupplying:'Start renting out',upgradeOk:'Supplier tools were enabled on the same account.',myBookings:'My bookings',noListings:'Your calendar will appear after you publish your first listing.',addFirst:'+ Add your first listing',messages:'Messages',help:'Help & FAQ',logout:'Log out',close:'Close',calendar:'Calendar',item:'Listing',from:'From',to:'To',refresh:'Refresh'},
    es:{rentalMenu:'Mis alquileres',supplierOrders:'Pedidos recibidos',account:'Menú de cuenta',startSupplying:'Empezar a alquilar',upgradeOk:'Las herramientas de proveedor se activaron en la misma cuenta.',myBookings:'Mis reservas',noListings:'El calendario aparecerá cuando publiques tu primer anuncio.',addFirst:'+ Publicar primer anuncio',messages:'Mensajes',help:'Ayuda y FAQ',logout:'Cerrar sesión',close:'Cerrar',calendar:'Calendario',item:'Anuncio',from:'Desde',to:'Hasta',refresh:'Actualizar'},
    de:{rentalMenu:'Meine Mieten',supplierOrders:'Erhaltene Buchungen',account:'Kontomenü',startSupplying:'Vermieten starten',upgradeOk:'Die Anbieterfunktionen wurden im selben Konto aktiviert.',myBookings:'Meine Buchungen',noListings:'Der Kalender erscheint, sobald du dein erstes Inserat veröffentlichst.',addFirst:'+ Erstes Inserat erstellen',messages:'Nachrichten',help:'Hilfe & FAQ',logout:'Abmelden',close:'Schließen',calendar:'Kalender',item:'Inserat',from:'Von',to:'Bis',refresh:'Aktualisieren'},
    ru:{rentalMenu:'Моя аренда',supplierOrders:'Полученные заказы',account:'Меню аккаунта',startSupplying:'Начать сдавать',upgradeOk:'Функции поставщика включены в этом же аккаунте.',myBookings:'Мои бронирования',noListings:'Календарь появится после публикации первого объявления.',addFirst:'+ Добавить первое объявление',messages:'Сообщения',help:'Помощь и вопросы',logout:'Выйти',close:'Закрыть',calendar:'Календарь',item:'Объявление',from:'С',to:'По',refresh:'Обновить'}
  };
  const t=k=>(copy[lang()]||copy.lt)[k]||k;
  const user=()=>typeof currentServerUser==='undefined'?null:currentServerUser;
  const isLogged=()=>!!user();
  const isSupplier=()=>['supplier','admin'].includes(user()?.role);

  async function call(url,options={}){
    if(typeof apiJson==='function')return apiJson(url,options);
    const r=await fetch(url,{credentials:'same-origin',headers:{'Content-Type':'application/json',...(options.headers||{})},...options});
    const data=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(data.error||`Request failed (${r.status})`);
    return data;
  }
  function saveUser(next){
    if(!next)return;
    localStorage.setItem('rentinorbit_server_user',JSON.stringify(next));
    try{currentServerUser=next}catch{}
  }
  let enablingSupplier=false;
  async function enableSupplierMode(){
    const current=user();
    if(!current){ $('supplierAuthBtn')?.click(); return null; }
    if(['supplier','admin'].includes(current.role))return current;
    if(enablingSupplier)return null;
    enablingSupplier=true;
    try{
      const supplierAccountRisk=await collectSupplierAccountRisk();
      if(!supplierAccountRisk||user()?.userId!==current.userId)return null;
      const data=await call('/api/auth/enable-supplier',{method:'POST',body:JSON.stringify({supplierAccountRisk})});
      if(user()?.userId!==current.userId||data.user?.userId!==current.userId)return null;
      await refreshServerUser();
      refreshAuthUI();
      if(typeof showToast==='function')showToast(t('upgradeOk'),'success',2400);
      return data.user;
    }finally{enablingSupplier=false;}
  }

  function portalizeModals(){
    ['messagesModal','accountModal','authModal','listingModal','availabilityModal','listingDetailModal','agreementModal','renterReviewModal','reviewModal'].forEach(id=>{
      const modal=$(id);if(modal&&modal.parentElement!==document.body)document.body.appendChild(modal);
    });
  }
  function closeModal(modal){
    if(!modal)return;
    if(modal.id==='authModal'&&typeof closeAuth==='function')closeAuth();
    modal.classList.remove('open');modal.setAttribute('aria-hidden','true');
    if(!document.querySelector('.availability-modal.open,.account-modal.open,.auth-modal.open'))document.body.classList.remove('modal-open');
  }
  function strengthenModalExit(){
    document.addEventListener('click',e=>{
      const close=e.target.closest('.close-modal');
      if(close){const modal=close.closest('.availability-modal,.account-modal,.auth-modal,.listing-modal');if(modal){e.preventDefault();closeModal(modal);}}
      const modal=e.target.matches?.('.availability-modal,.account-modal,.auth-modal,.listing-modal')?e.target:null;
      if(modal && modal.dataset.authMode!=='register')closeModal(modal);
    },true);
    document.addEventListener('keydown',e=>{
      if(e.key!=='Escape')return;
      document.querySelectorAll('.availability-modal.open,.account-modal.open,.auth-modal.open:not([data-auth-mode="register"]),.listing-modal.open').forEach(closeModal);
    });
  }

  function openMessages(){
    portalizeModals();
    if(window.RentInOrbitMessages?.open)return window.RentInOrbitMessages.open();
    const modal=$('messagesModal');if(modal){modal.classList.add('open');modal.setAttribute('aria-hidden','false');}
  }

  function supplierListings(){
    const u=user();
    if(!u||typeof loadUniversalListings!=='function')return [];
    return loadUniversalListings().filter(l=>String(l.ownerEmail||'').toLowerCase()===String(u.email||'').toLowerCase());
  }
  function prepareCalendar(){
    const section=$('supplierAvailabilitySection');if(!section)return;
    const listings=supplierListings();
    const select=$('supplierCalendarListing');
    if(select){
      if(!listings.length){select.innerHTML=`<option value="">${t('noListings')}</option>`;select.disabled=true;}
      else{
        const current=select.value;
        select.disabled=false;
        select.innerHTML=listings.map(l=>`<option value="${String(l.id).replaceAll('"','&quot;')}">${String(l.title||'').replaceAll('<','&lt;')}</option>`).join('');
        if(listings.some(l=>String(l.id)===String(current)))select.value=current;
      }
    }
    const grid=$('supplierCalendarGrid');
    if(!listings.length&&grid){
      grid.innerHTML=`<div class="supplier-calendar-empty"><p>${t('noListings')}</p><button type="button" class="primary" id="v179AddFromCalendar">${t('addFirst')}</button></div>`;
      $('v179AddFromCalendar')?.addEventListener('click',()=>openListing());
      const sum=$('supplierCalendarSummary');if(sum)sum.textContent='';
    }else{
      try{initSupplierAvailability()}catch{}
    }
  }
  async function openListing(){
    try{
      if(!await enableSupplierMode())return;
      portalizeModals();
      $('openListingFormBtn')?.click();
    }catch(err){
      if(typeof showToast==='function')showToast(err.message,'error',2600);
      else alert(err.message);
    }
  }
  function openCalendar(){
    const section=$('supplierAvailabilitySection');if(!section)return;
    document.body.classList.add('supplier-authenticated');
    section.classList.add('supplier-v178-external-visible','supplier-v179-calendar-open');
    prepareCalendar();
    setTimeout(()=>section.scrollIntoView({behavior:'smooth',block:'start'}),10);
  }

  function configureAccountDrawer(){
    const drawer=$('supplierActionDrawer');if(!drawer)return;
    const u=user();if(!u)return;
    // All signed-in accounts can be renters, including accounts that also list items.
    const nav=drawer.querySelector('.supplier-drawer-nav');
    let renterLink=drawer.querySelector('[data-supplier-action="my-rentals"]');
    if(!renterLink&&nav){
      renterLink=document.createElement('button');
      renterLink.type='button';
      renterLink.dataset.supplierAction='my-rentals';
      renterLink.innerHTML='<span></span>';
      nav.prepend(renterLink);
    }
    if(renterLink)renterLink.querySelector('span').textContent=t('rentalMenu');
    let personal=nav?.querySelector('[data-supplier-action="personal"]');
    if(nav&&!personal){
      personal=document.createElement('button');
      personal.type='button';
      personal.dataset.supplierAction='personal';
      personal.setAttribute('data-i18n-skip','');
      nav.append(personal);
    }
    if(personal)personal.textContent=window.rioSelfServiceText('personal');
    drawer.querySelector('[data-supplier-action="messages"]')?.setAttribute('hidden','');
    const supplierTools=['listings','calendar','earnings','payouts','profile'];
    supplierTools.forEach(key=>{
      const el=drawer.querySelector('[data-supplier-action="'+key+'"]');
      if(el)el.hidden=u.role==='customer';
    });
    const add=drawer.querySelector('[data-supplier-action="add"]');
    if(add)add.textContent=u.role==='customer'?t('startSupplying'):'+ '+(window.RentInOrbitI18n?.t?.('List an item')||'List an item');
    const orders=drawer.querySelector('[data-supplier-action="orders"]');
    // "Orders" in the supplier area are orders received for listed items, not renter bookings.
    if(orders){
      orders.hidden=u.role==='customer';
      const label=orders.querySelector('span');
      if(label)label.textContent=t('supplierOrders');
    }
  }
  function updateAccountIdentity(){
    const account=user();
    const nav=$('supplierAuthBtn'),drawer=$('supplierDrawerTitle');
    if(!account){
      nav?.querySelector('.rio-account-identity')?.remove();
      if(drawer&&drawer.textContent!==t('account'))drawer.textContent=t('account');
      closeExistingDrawer();
      return;
    }
    const roles={
      lt:['Administratorius','Nuomotojas ir nuomininkas','Nuomininkas'],
      en:['Administrator','Supplier and renter','Renter'],
      es:['Administrador','Arrendador e inquilino','Inquilino'],
      de:['Administrator','Vermieter und Mieter','Mieter'],
      ru:['Администратор','Арендодатель и арендатор','Арендатор']
    };
    const role=(roles[lang()]||roles.en)[account.role==='admin'?0:account.role==='supplier'?1:2];
    const name=account.displayName?.trim()||account.businessName?.trim()||account.email;
    const values=[name,account.email,role];
    for(const host of [nav,drawer]){
      if(!host)continue;
      const existing=host.querySelector('.rio-account-identity > span:last-child');
      if(existing?.children.length===values.length&&values.every((value,index)=>existing.children[index].textContent===value))continue;
      const identity=document.createElement('span'),avatar=document.createElement('span'),lines=document.createElement('span');
      identity.className='rio-account-identity';identity.setAttribute('data-i18n-skip','');
      avatar.className='rio-account-avatar';avatar.textContent=name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
      avatar.setAttribute('aria-hidden','true');
      for(const value of values){
        const line=document.createElement('span');line.textContent=value;lines.append(line);
      }
      identity.append(avatar,lines);host.replaceChildren(identity);
    }
  }
  document.addEventListener('rentinorbit:auth-ui-updated',()=>queueMicrotask(sync));
  document.addEventListener('rentinorbit:language-changed',()=>setTimeout(()=>{updateAccountIdentity();configureAccountDrawer()},0));

  function openExistingDrawer(){
    const drawer=$('supplierActionDrawer');if(!drawer)return;
    configureAccountDrawer();
    updateAccountIdentity();
    drawer.classList.add('open');drawer.setAttribute('aria-hidden','false');document.body.classList.add('supplier-drawer-open');
  }

  function bindAccountForAnyMember(){
    const btn=$('supplierAuthBtn');if(!btn||btn.dataset.v179Account)return;btn.dataset.v179Account='1';
    new MutationObserver(updateAccountIdentity).observe(btn,{childList:true,subtree:true,characterData:true});
    btn.addEventListener('click',e=>{
      if(!isLogged())return;
      e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();openExistingDrawer();
    },true);
  }
  function closeExistingDrawer(){
    const drawer=$('supplierActionDrawer');
    if(!drawer)return;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden','true');
    document.body.classList.remove('supplier-drawer-open');
    // A closed drawer must never keep the page locked or intercept clicks.
  }
  function interceptDrawerActions(){
    const drawer=$('supplierActionDrawer');if(!drawer||drawer.dataset.v179Actions)return;drawer.dataset.v179Actions='1';
    drawer.addEventListener('click',async e=>{
      const action=e.target.closest('[data-supplier-action]')?.dataset.supplierAction;if(!action)return;
      if(action==='my-rentals'){
        e.preventDefault();e.stopImmediatePropagation();closeExistingDrawer();
        const btn=$('myBookingsBtn');
        if(btn){btn.hidden=false;btn.click();}
        else $('customerBookingsSection')?.scrollIntoView({behavior:'smooth',block:'start'});
        return;
      }
      if(action==='personal'){
        e.preventDefault();e.stopImmediatePropagation();
        const account=user(),dialog=$('personalSettingsDialog');
        if(!account||!dialog)return;
        closeExistingDrawer();
        dialog.dataset.owner=String(account.userId);
        dialog.querySelector('[data-personal-identity]').textContent=[account.displayName,account.email].filter(Boolean).join(' · ');
        dialog.showModal();
        return;
      }
      if(action==='messages'){e.preventDefault();e.stopImmediatePropagation();closeExistingDrawer();openMessages();return;}
      if(action==='calendar'){e.preventDefault();e.stopImmediatePropagation();closeExistingDrawer();openCalendar();return;}
      if(action==='add'){e.preventDefault();e.stopImmediatePropagation();closeExistingDrawer();await openListing();return;}
      if(action==='orders'&&user()?.role==='customer'){e.preventDefault();e.stopImmediatePropagation();closeExistingDrawer();$('customerBookingsSection')?.scrollIntoView({behavior:'smooth',block:'start'});return;}
    },true);
  }

  function interceptListingUpgrade(){
    const button=$('openListingFormBtn');
    if(!button||button.dataset.rioUpgrade)return;
    button.dataset.rioUpgrade='1';
    button.addEventListener('click',e=>{
      if(user()?.role!=='customer')return;
      e.preventDefault();e.stopImmediatePropagation();
      void openListing();
    },true);
  }
  function interceptPartnerUpgrade(){
    const form=$('partnerLead');if(!form||form.dataset.v179Upgrade)return;form.dataset.v179Upgrade='1';
    form.addEventListener('submit',async e=>{
      const u=user();if(!u)return;
      e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
      try{await openListing();}catch(err){if(typeof showToast==='function')showToast(err.message,'error',2600);else alert(err.message);}
    },true);
  }

  function localizeCalendar(){
    const section=$('supplierAvailabilitySection');if(!section)return;
    const h=section.querySelector('h3');if(h)h.textContent=t('calendar');
    const labels=section.querySelectorAll('.supplier-calendar-controls label');
    if(labels[0]&&labels[0].firstChild)labels[0].firstChild.nodeValue=t('item')+' ';
    if(labels[1]&&labels[1].firstChild)labels[1].firstChild.nodeValue=t('from')+' ';
    if(labels[2]&&labels[2].firstChild)labels[2].firstChild.nodeValue=t('to')+' ';
    const refresh=$('refreshSupplierAvailabilityBtn');if(refresh)refresh.textContent=t('refresh');
  }

  function sync(){portalizeModals();bindAccountForAnyMember();interceptDrawerActions();interceptListingUpgrade();interceptPartnerUpgrade();localizeCalendar();configureAccountDrawer();updateAccountIdentity();}
  document.addEventListener('rentinorbit:language-changed',()=>setTimeout(sync,0));
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{sync();strengthenModalExit();},{once:true});else{sync();strengthenModalExit();}
})();

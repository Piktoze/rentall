const rioSupplierUiReady=document.readyState==='complete'?Promise.resolve():new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
const prices = { "Beach Pack for Two":49, "Travel Stroller":39, "Mobility Scooter":89, "Action Camera Kit":59, "Travel Cot":35, "Cooler Box":19 };
let cart = [];
let supplierPayoutVerified=false;
// Declared before availability bootstrapping to avoid temporal-dead-zone failures.
let currentServerUser=null;

const bar = document.getElementById('cartbar');
const count = document.getElementById('cartCount');
const total = document.getElementById('cartTotal');

document.querySelectorAll('.addBtn').forEach(btn=>{
  btn.addEventListener('click', e=>{
    const card = e.target.closest('.product');
    const name = card.querySelector('h3').textContent;
    cart.push({name, price:prices[name]});
    renderCart();
    e.target.textContent='Added ✓';
    setTimeout(()=>e.target.textContent='Add',900);
  });
});

function renderCart(){
  const sum = cart.reduce((a,b)=>a+b.price,0);
  count.textContent = `${cart.length} item${cart.length===1?'':'s'}`;
  total.textContent = `€${sum}`;
  bar.classList.toggle('show', cart.length>0);
}

document.querySelectorAll('.chip').forEach(chip=>{
  chip.addEventListener('click',()=>{
    document.querySelectorAll('.chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    const f=chip.dataset.filter;
    if(typeof loadUniversalListings==='function'){
      const source=loadUniversalListings();
      const filtered=f==='all'?source:source.filter(item=>item.category===f);
      if(typeof renderGeoAwareListings==='function') renderGeoAwareListings(filtered);
      else if(typeof renderUniversalListings==='function') renderUniversalListings(filtered);
      document.getElementById('list-item')?.scrollIntoView({behavior:'smooth'});
    }
  });
});

document.getElementById('searchForm').addEventListener('submit',e=>{
  e.preventDefault();
  document.getElementById('browse').scrollIntoView({behavior:'smooth'});
});

document.getElementById('partnerLead')?.addEventListener('submit',e=>{
  e.preventDefault();
  const businessName=document.getElementById('partnerBusinessName')?.value?.trim()||'';
  const email=document.getElementById('partnerEmail')?.value?.trim()||'';
  const phone=document.getElementById('partnerPhone')?.value?.trim()||'';
  openAuth('register');
  const role=document.getElementById('regRole');
  if(role){ role.value='supplier'; role.dispatchEvent(new Event('change',{bubbles:true})); }
  const profile=document.getElementById('regBusinessName'); if(profile) profile.value=businessName;
  const contact=document.getElementById('regContactName'); if(contact && !contact.value) contact.value=businessName;
  const regEmail=document.getElementById('regEmail'); if(regEmail) regEmail.value=email;
  const regPhone=document.getElementById('regPhone'); if(regPhone) regPhone.value=phone;
  const msg=document.getElementById('partnerMsg');
  if(msg) msg.textContent='Continue in the account form and create your password.';
});



const translations = {
  en:{
    nav_browse:'Browse',nav_how:'How it works',nav_partners:'Rent out',
    eyebrow:'Put your things back in orbit.',
    accent_orbit:'Keep things in orbit.',accent_have:'Anything. Anywhere. In one orbit.',
    hero_title:'Rent what you need. <span>Earn from what you own.</span>',
    hero_copy:'A dress for one night, chairs for a party, a drill for the weekend or travel gear — rent it or list what you already own.',
    location:'Where do you need it?',from:'From',to:'To',search:'Find rentals',
    trust_1:'People & businesses',trust_2:'Pickup, meet or delivery',trust_3:'Rent or rent out',
    browse_eyebrow:'Browse by category',browse_title:'From dresses to drills — why buy it if you can rent it?',
    how_eyebrow:'Simple from booking to pickup',how_title:'How it works',
    step1_t:'Choose your location',step1_c:'Tell us where and when you need the item.',
    step2_t:'Pick what you need',step2_c:'Compare local rental offers, availability and terms in one place.',
    step3_t:'Secure checkout',step3_c:'Each rental gets a clear total, secure payment and booking record.',
    step4_t:'Pickup, delivery & return',step4_c:'Arrange pickup or delivery and return the item when finished.'
  },
  es:{
    nav_browse:'Explorar',nav_how:'Cómo funciona',nav_partners:'Pon en alquiler',
    eyebrow:'Pon tus cosas de nuevo en órbita.',
    accent_orbit:'Mantén las cosas en órbita.',accent_have:'Cualquier cosa. En cualquier lugar. En una sola órbita.',
    hero_title:'Alquila lo que necesitas. <span>Gana con lo que ya tienes.</span>',
    hero_copy:'Un vestido para una noche, sillas para una fiesta, un taladro para el fin de semana o equipo de viaje — alquílalo o publica lo que ya tienes.',
    location:'¿Dónde lo necesitas?',from:'Desde',to:'Hasta',search:'Buscar alquileres',
    trust_1:'Personas y negocios',trust_2:'Recogida, encuentro o entrega',trust_3:'Alquila o pon en alquiler',
    browse_eyebrow:'Explora por categoría',browse_title:'Todo lo que necesitas, sin cargarlo en la maleta',
    how_eyebrow:'Fácil desde la reserva hasta la recogida',how_title:'Cómo funciona',
    step1_t:'Elige la ubicación',step1_c:'Indica dónde y cuándo necesitas el artículo.',
    step2_t:'Elige lo que necesitas',step2_c:'Compara ofertas de alquiler locales en un solo lugar.',
    step3_t:'Pago seguro',step3_c:'Cada alquiler tiene un total claro, pago seguro y registro de reserva.',
    step4_t:'Recogida, entrega y devolución',step4_c:'Coordina la recogida o entrega y devuelve el artículo al terminar.'
  }
};

if(!window.RentInOrbitI18n){
document.getElementById('lang').addEventListener('change',e=>{
  const lang=e.target.value;
  document.querySelectorAll('[data-i18n]').forEach(el=>{
    const key=el.dataset.i18n;
    if(translations[lang] && translations[lang][key]) el.innerHTML=translations[lang][key];
  });
});
}


const modal = document.getElementById('checkoutModal');
const bookingForm = document.getElementById('bookingForm');
const successPanel = document.getElementById('bookingSuccess');
let bookingStep = 1;

function money(n){ return `€${Number(n).toFixed(2)}`; }
function cartSubtotal(){ return cart.reduce((s,i)=>s+i.price,0); }

function fillCheckout(){
  const items = document.getElementById('checkoutItems');
  items.innerHTML = cart.map(i=>`<div class="checkout-item"><div><b>${i.name}</b><small>1 week rental</small></div><b>${money(i.price)}</b></div>`).join('');
  const rental = cartSubtotal();
  const delivery = cart.length ? 10 : 0;
  document.getElementById('rentalSubtotal').textContent = money(rental);
  document.getElementById('deliveryPreview').textContent = money(delivery);
  document.getElementById('step1Total').textContent = money(rental+delivery);
  document.getElementById('paymentRental').textContent = money(rental);
  document.getElementById('paymentDelivery').textContent = money(delivery);
  document.getElementById('paymentTotal').textContent = money(rental+delivery);
  document.getElementById('payBtn').textContent = `Pay ${money(rental+delivery)}`;
}

// Use only the authenticated server account for booking contact defaults.
// Do not read an unrelated previous visitor's contact details from localStorage.
let bookingProfileAccountId = null;
function prefillBookingFromAccount(){
  const user = currentServerUser;
  const fields = ['firstName','lastName','email','phone','whatsapp'];
  if(!user?.userId){
    if(bookingProfileAccountId !== null){
      fields.forEach(id=>{
        const input=document.getElementById(id);
        if(input?.dataset.rioProfileFilled==='true') input.value='';
        if(input) delete input.dataset.rioProfileFilled;
      });
      bookingProfileAccountId=null;
    }
    return false;
  }
  const accountId=String(user.userId);
  if(bookingProfileAccountId!==accountId){
    fields.forEach(id=>{
      const input=document.getElementById(id);
      if(input && (bookingProfileAccountId!==null || input.dataset.rioProfileFilled==='true')){
        input.value='';
      }
      if(input) delete input.dataset.rioProfileFilled;
    });
    bookingProfileAccountId=accountId;
  }
  const displayName=String(user.displayName||'').trim().replace(/\s+/g,' ');
  const parts=displayName.split(' ').filter(Boolean);
  const defaults={
    firstName:user.firstName||parts[0]||'',
    lastName:user.lastName||parts.slice(1).join(' ')||'',
    email:user.email||'',
    phone:user.phone||'',
    whatsapp:user.whatsapp||''
  };
  Object.entries(defaults).forEach(([id,value])=>{
    const input=document.getElementById(id);
    if(!input || !value) return;
    if(!input.value.trim() || input.dataset.rioProfileFilled==='true'){
      input.value=String(value);
      input.dataset.rioProfileFilled='true';
    }
  });
  const language=document.getElementById('preferredLanguage');
  if(language && !language.dataset.rioLanguageEdited){
    const preferred=String(user.preferredLanguage||document.documentElement.lang||'').toLowerCase();
    const names={lt:'Lietuvių',en:'English',es:'Español',de:'Deutsch',ru:'Русский'};
    const option=names[preferred.split('-')[0]];
    if(option && [...language.options].some(o=>o.value===option)) language.value=option;
  }
  return ['firstName','lastName','email','phone'].every(id=>{
    const input=document.getElementById(id);
    return !!input?.value.trim() && input.checkValidity();
  });
}
document.getElementById('preferredLanguage')?.addEventListener('change',e=>{
  e.currentTarget.dataset.rioLanguageEdited='true';
});

function showStep(n){
  bookingStep=n;
  document.querySelectorAll('.checkout-step').forEach(s=>s.classList.toggle('active', Number(s.dataset.step)===n));
  const phase=n<=2?1:(n===3?2:3);
  document.querySelectorAll('.progress-step[data-phase]').forEach(s=>s.classList.toggle('active', Number(s.dataset.phase)<=phase));
  document.dispatchEvent(new CustomEvent('rentinorbit:checkout-step',{detail:{step:n,phase}}));
  if(n===4) renderReview();
  if(n===5) rioRefreshCheckoutTraderDisclosure().catch(()=>{});
}

function validateStep(n){
  const step = document.querySelector(`.checkout-step[data-step="${n}"]`);
  const required = [...step.querySelectorAll('[required]')];
  for(const el of required){
    if(el.type==='checkbox' && !el.checked){ el.reportValidity(); return false; }
    if(!el.value){ el.reportValidity(); return false; }
  }
  if(n===1 && (!document.getElementById('rentalStart').value || !document.getElementById('rentalEnd').value)){
    return false;
  }
  return true;
}

// Checkout-specific fallback for labels generated dynamically after initial i18n pass.
function bookingLabel(key){
  if((document.getElementById('lang')?.value||document.documentElement.lang||'').toLowerCase().startsWith('lt')){
    const lt={
      'Rental period':'Nuomos laikotarpis',
      'Rental start time (supplier local)':'Nuomos pradžios laikas',
      'Delivery':'Pristatymas',
      'Delivery window':'Pristatymo laikas',
      'Customer':'Nuomininkas',
      'Rental':'Nuoma',
      'Total':'Iš viso',
      'Booking status':'Užsakymo būsena',
      'Pending supplier confirmation':'Laukiama nuomotojo patvirtinimo',
      'Remaining quantity':'Likęs kiekis'
    };
    if(lt[key]) return lt[key];
  }
  return typeof uiText==='function' ? uiText(key) : key;
}

function renderReview(){
  const rental = cartSubtotal(), delivery = 10, total = rental+delivery;
  const names = cart.map(i=>i.name).join(', ');
  const html = `
    <h3>${names}</h3>
    <div class="review-row"><span>${escapeHtml(bookingLabel('Rental period'))}</span><b>${document.getElementById('rentalStart').value || '—'} → ${document.getElementById('rentalEnd').value || '—'}</b></div>
    <div class="review-row"><span>${escapeHtml(bookingLabel('Rental start time (supplier local)'))}</span><b>${escapeHtml(document.getElementById('rentalStartTime')?.value||'—')}</b></div>
    <div class="review-row"><span>${escapeHtml(bookingLabel('Delivery'))}</span><b>${document.getElementById('hotelName').value || '—'}, ${document.getElementById('deliveryArea').value || '—'}</b></div>
    <div class="review-row"><span>${escapeHtml(bookingLabel('Delivery window'))}</span><b>${document.getElementById('deliveryWindow').value || '—'}</b></div>
    <div class="review-row"><span>${escapeHtml(bookingLabel('Customer'))}</span><b>${document.getElementById('firstName').value || ''} ${document.getElementById('lastName').value || ''}</b></div>
    <div class="review-row"><span>${escapeHtml(bookingLabel('Rental'))}</span><b>${money(rental)}</b></div>
    <div class="review-row"><span>${escapeHtml(bookingLabel('Delivery'))}</span><b>${money(delivery)}</b></div>
    <div class="review-row total"><span>${escapeHtml(bookingLabel('Total'))}</span><b>${money(total)}</b></div>`;
  document.getElementById('reviewCard').innerHTML=html;
}

document.getElementById('checkoutBtn').addEventListener('click',()=>{
  if(!cart.length) return;
  fillCheckout();
  successPanel.classList.remove('show');
  bookingForm.style.display='block';
  showStep(1);
  modal.classList.add('open');
  modal.setAttribute('aria-hidden','false');
});

document.getElementById('closeCheckout').addEventListener('click',()=>{
  modal.classList.remove('open'); modal.setAttribute('aria-hidden','true');
});
document.getElementById('closeSuccess').addEventListener('click',()=>{
  modal.classList.remove('open'); modal.setAttribute('aria-hidden','true');
});

document.querySelectorAll('.next-step').forEach(btn=>{
  btn.addEventListener('click',()=>{
    if(validateStep(bookingStep)) showStep(Number(btn.dataset.next));
  });
});
document.querySelectorAll('.prev-step').forEach(btn=>{
  btn.addEventListener('click',()=>showStep(Number(btn.dataset.prev)));
});
document.querySelectorAll('.pay-method').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.pay-method').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
  });
});

bookingForm.addEventListener('submit',e=>{
  e.preventDefault();
  if(!validateStep(5)) return;
  const code = 'RA-' + Math.floor(10000 + Math.random()*89999);
  document.getElementById('bookingCode').textContent=code;
  renderReview();
  document.getElementById('successSummary').innerHTML=document.getElementById('reviewCard').innerHTML;
  bookingForm.style.display='none';
  successPanel.classList.add('show');
  cart=[];
  renderCart();
});


// Historical in-browser demo runtime removed in V186. Live/server-backed data is canonical.

// Compatibility shim for legacy presentation helpers that are still parsed below.
// It intentionally contains no fabricated bookings; live supplier data replaces it.
const demoBookings=[];
// --- Supplier authentication MVP (front-end prototype only) ---
const SUPPLIER_KEY = 'rentinorbit_supplier_accounts';
const SESSION_KEY = 'rentinorbit_supplier_session';

const demoSupplier = {
  businessName:'RentInOrbit Demo Rentals',
  contactName:'Demo Partner',
  email:'demo@rentinorbit.test',
  phone:'+370 600 00000',
  businessType:'Multi-category rental',
  area:'Klaipėda',
  plan:'Free',
  address:'Klaipėda, Lithuania',
  website:'https://rentinorbit.com',
  password:'demo123'
};

function stripBrowserPayoutIdentifiers(accounts){
  return (Array.isArray(accounts)?accounts:[]).map(account=>{
    const copy={...account};
    // Historical V5 profile used localStorage for payment/tax identifiers.
    // Such sensitive data belongs in Stripe/on the server, not browser storage.
    delete copy.iban;
    delete copy.taxId;
    // The legacy browser-only supplier prototype stored plaintext passwords.
    // All real logins now use the server's password hashing and HTTP-only cookie.
    delete copy.password;
    return copy;
  });
}
function loadAccounts(){
  try{
    const existing=JSON.parse(localStorage.getItem(SUPPLIER_KEY)||'[]');
    const safe=stripBrowserPayoutIdentifiers(existing);
    if(Array.isArray(existing) && existing.some(item=>item&&('iban' in item||'taxId' in item||'password' in item)))
      localStorage.setItem(SUPPLIER_KEY,JSON.stringify(safe));
    return safe;
  }catch{return [];}
}
function saveAccounts(accounts){
  localStorage.setItem(SUPPLIER_KEY,JSON.stringify(stripBrowserPayoutIdentifiers(accounts)));
}
function getSession(){ return localStorage.getItem(SESSION_KEY); }
function setSession(email){ localStorage.setItem(SESSION_KEY,email); refreshAuthUI(); }
function clearSession(){ localStorage.removeItem(SESSION_KEY); refreshAuthUI(); }
function currentSupplier(){
  const email=getSession();
  if(!email) return null;
  return loadAccounts().find(a=>a.email===email) || null;
}

const authModal = document.getElementById('authModal');
const accountModal = document.getElementById('accountModal');

function openAuth(tab='login'){
  authModal.classList.add('open');
  authModal.setAttribute('aria-hidden','false');
  switchAuthTab(tab);
}
function closeAuth({preserveCheckout=false}={}){
  if(!preserveCheckout)checkoutSignInDraft=null;
  authFeedback(document.getElementById('supplierLoginForm'));
  authFeedback(document.getElementById('supplierRegisterForm'));
  window.RentInOrbitPasswords?.hide(authModal);
  authModal.classList.remove('open');
  authModal.setAttribute('aria-hidden','true');
  const form=document.getElementById('supplierRegisterForm');
  form.reset();
  form.querySelectorAll('[data-registration-autofill-guard]').forEach(input=>{input.readOnly=true;});
  updateRegistrationRoleUI();
}
function switchAuthTab(tab){
  window.RentInOrbitPasswords?.hide(authModal);
  authModal.dataset.authMode=tab;
  authModal.setAttribute('aria-labelledby',tab==='register'?'registerDialogTitle':'loginDialogTitle');
  document.querySelectorAll('.auth-tab').forEach(b=>b.classList.toggle('active',b.dataset.authTab===tab));
  document.querySelectorAll('.auth-view').forEach(v=>v.classList.toggle('active',v.dataset.authView===tab));
}

document.querySelectorAll('.auth-tab').forEach(btn=>btn.addEventListener('click',()=>switchAuthTab(btn.dataset.authTab)));
document.getElementById('supplierAuthBtn').addEventListener('click',()=>openAuth('login'));
document.getElementById('lockedLoginBtn').addEventListener('click',()=>openAuth('login'));
document.getElementById('closeAuth').addEventListener('click',closeAuth);

document.getElementById('fillDemoLogin')?.addEventListener('click',()=>{
  document.getElementById('loginEmail').value=demoSupplier.email;
  document.getElementById('loginPassword').value=demoSupplier.password;
});

document.getElementById('supplierLoginForm').addEventListener('submit',e=>{
  e.preventDefault();
  const email=document.getElementById('loginEmail').value.trim().toLowerCase();
  const password=document.getElementById('loginPassword').value;
  const account=loadAccounts().find(a=>a.email.toLowerCase()===email && a.password===password);
  const msg=document.getElementById('loginMsg');
  if(!account){
    msg.textContent='Incorrect email or password.';
    return;
  }
  msg.textContent='';
  setSession(account.email);
  closeAuth();
  document.getElementById('supplier-dashboard').scrollIntoView({behavior:'smooth'});
});

document.getElementById('supplierRegisterForm').addEventListener('submit',e=>{
  e.preventDefault();
  const email=document.getElementById('regEmail').value.trim().toLowerCase();
  const accounts=loadAccounts();
  const msg=document.getElementById('registerMsg');
  if(accounts.some(a=>a.email.toLowerCase()===email)){
    msg.textContent='An account with this email already exists.';
    return;
  }
  const account={
    businessName:document.getElementById('regBusinessName').value.trim(),
    contactName:document.getElementById('regContactName').value.trim(),
    email,
    phone:document.getElementById('regPhone').value.trim(),
    businessType:document.getElementById('regBusinessType')?.value||'Multiple categories',
    country:document.getElementById('regCountry')?.value || 'ES',
    area:document.getElementById('regArea').value,
    plan:document.getElementById('regPlan')?.value||'Free',
    address:document.getElementById('regAddress')?.value||''.trim(),
    website:document.getElementById('regWebsite')?.value||''.trim(),
    password:document.getElementById('regPassword').value
  };
  accounts.push(account); saveAccounts(accounts); setSession(account.email);
  msg.textContent='';
  closeAuth();
  document.getElementById('supplier-dashboard').scrollIntoView({behavior:'smooth'});
});

function refreshAuthUI(){
  const supplier=currentSupplier();
  const dashboard=document.getElementById('supplier-dashboard');
  const locked=document.getElementById('supplierLocked');
  const authBtn=document.getElementById('supplierAuthBtn');
  if(supplier){
    dashboard.classList.add('unlocked');
    locked.classList.add('hidden');
    authBtn.textContent='Dashboard';
    authBtn.onclick=()=>document.getElementById('supplier-dashboard').scrollIntoView({behavior:'smooth'});
    document.getElementById('supplierBusinessDisplay').textContent=supplier.businessName;
    document.getElementById('supplierPlanDisplay').textContent='Pilot plan';
  } else {
    dashboard.classList.remove('unlocked');
    locked.classList.remove('hidden');
    authBtn.textContent='Supplier login';
    authBtn.onclick=()=>openAuth('login');
  }
}

document.getElementById('supplierLogoutBtn').addEventListener('click',()=>{
  clearSession();
  document.getElementById('supplierLocked').scrollIntoView({behavior:'smooth'});
});

document.getElementById('supplierAccountBtn').addEventListener('click',()=>{
  const s=currentSupplier(); if(!s) return;
  document.getElementById('accBusinessName').value=s.businessName||'';
  document.getElementById('accContactName').value=s.contactName||'';
  document.getElementById('accEmail').value=s.email||'';
  document.getElementById('accPhone').value=s.phone||'';
  document.getElementById('accBusinessType').value=s.businessType||'';
  document.getElementById('accArea').value=s.area||'';
  document.getElementById('accPlan').value=s.plan||'Free';
  document.getElementById('accWebsite').value=s.website||'';
  document.getElementById('accAddress').value=s.address||'';
  accountModal.classList.add('open');
  accountModal.setAttribute('aria-hidden','false');
});
document.getElementById('closeAccount').addEventListener('click',()=>{
  accountModal.classList.remove('open');
  accountModal.setAttribute('aria-hidden','true');
});

document.getElementById('supplierAccountForm').addEventListener('submit',e=>{
  e.preventDefault();
  const email=getSession(); const accounts=loadAccounts();
  const idx=accounts.findIndex(a=>a.email===email); if(idx<0) return;
  accounts[idx]={...accounts[idx],
    businessName:document.getElementById('accBusinessName').value.trim(),
    contactName:document.getElementById('accContactName').value.trim(),
    phone:document.getElementById('accPhone').value.trim(),
    businessType:document.getElementById('accBusinessType').value.trim(),
    area:document.getElementById('accArea').value.trim(),
    plan:document.getElementById('accPlan').value,
    website:document.getElementById('accWebsite').value.trim(),
    address:document.getElementById('accAddress').value.trim()
  };
  saveAccounts(accounts);
  document.getElementById('accountMsg').textContent='Saved.';
  refreshAuthUI();
});

loadAccounts();
refreshAuthUI();

// --- Supplier profile v5: business, delivery zones and payout details ---
function v5SelectedZones(){
  return String(document.getElementById('accDeliveryZones')?.value||'').split(',').map(x=>x.trim()).filter(Boolean);
}
function v5FillProfile(s){
  document.getElementById('accBusinessName').value=s.businessName||'';
  document.getElementById('accContactName').value=s.contactName||'';
  document.getElementById('accEmail').value=s.email||'';
  document.getElementById('accPhone').value=s.phone||'';
  document.getElementById('accBusinessType').value=s.businessType||'';
  document.getElementById('accPlan').value=s.plan||'Free';
  document.getElementById('accWebsite').value=s.website||'';
  document.getElementById('accAddress').value=s.address||'';

  document.getElementById('accDeliveryZones').value=Array.isArray(s.deliveryZones)?s.deliveryZones.join(', '):(s.deliveryZones||'');
  document.getElementById('accDeliveryFee').value=s.deliveryFee ?? '';
  document.getElementById('accFreeDeliveryAbove').value=s.freeDeliveryAbove ?? '';
  document.getElementById('accPayoutName').value=s.payoutName ?? '';
  document.getElementById('accPayoutCountry').value=s.payoutCountry ?? '';
  document.getElementById('accIban').value=''; // Bank details are handled by Stripe.
  document.getElementById('accTaxId').value=''; // Do not mirror tax ID into localStorage.
}

document.getElementById('supplierAccountBtn').addEventListener('click',(e)=>{
  e.stopImmediatePropagation();
  const s=currentSupplier(); if(!s) return;
  v5FillProfile(s);
  accountModal.classList.add('open');
  accountModal.setAttribute('aria-hidden','false');
}, true);

document.getElementById('supplierAccountForm').addEventListener('submit',(e)=>{
  e.preventDefault();
  e.stopImmediatePropagation();
  const email=getSession();
  const accounts=loadAccounts();
  const idx=accounts.findIndex(a=>a.email===email);
  if(idx<0) return;

  accounts[idx]={...accounts[idx],
    businessName:document.getElementById('accBusinessName').value.trim(),
    contactName:document.getElementById('accContactName').value.trim(),
    phone:document.getElementById('accPhone').value.trim(),
    businessType:document.getElementById('accBusinessType').value.trim(),
    address:document.getElementById('accAddress').value.trim(),
    website:document.getElementById('accWebsite').value.trim(),
    plan:document.getElementById('accPlan').value,
    deliveryZones:v5SelectedZones(),
    deliveryFee:Number(document.getElementById('accDeliveryFee').value||0),
    freeDeliveryAbove:Number(document.getElementById('accFreeDeliveryAbove').value||0),
    payoutName:document.getElementById('accPayoutName').value.trim(),
    payoutCountry:document.getElementById('accPayoutCountry').value
  };
  saveAccounts(accounts);
  document.getElementById('accountMsg').textContent='Supplier profile saved.';
  refreshAuthUI();
}, true);


// --- Supplier payments settings MVP ---
function refreshPaymentsPanel(){
  applyStripeLiveStatus(null);
}

document.getElementById('supplierPaymentsBtn').addEventListener('click',()=>{
  refreshPaymentsPanel();
  refreshLiveStripeStatus();
  document.getElementById('supplierPaymentsPanel').classList.add('open');
  document.getElementById('supplierPaymentsPanel').scrollIntoView({behavior:'smooth',block:'start'});
});
document.getElementById('closePaymentsPanel').addEventListener('click',()=>{
  document.getElementById('supplierPaymentsPanel').classList.remove('open');
});

// V229: the legacy localStorage-only "connect" simulation was removed.
// Secure Connect onboarding is handled below using the authenticated API.



// --- V7: real Stripe Connect test-mode onboarding controller ---
function supplierStableId(){
  const s=currentSupplier();
  if(!s) return null;
  // Demo stable identifier. Use your DB primary key in production.
  return btoa(s.email).replace(/[^a-zA-Z0-9]/g,'').slice(0,32);
}


let activeBookingAttemptKey='';
function currentBookingIdempotencyKey(){
  if(activeBookingAttemptKey) return activeBookingAttemptKey;
  if(globalThis.crypto?.randomUUID) activeBookingAttemptKey=`booking-${crypto.randomUUID()}`;
  else activeBookingAttemptKey=`booking-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  return activeBookingAttemptKey;
}
function resetBookingAttemptKey(){ activeBookingAttemptKey=''; }
function bookingRequestOptions(payload,existing={}){
  const headers={...(existing.headers||{}),'Idempotency-Key':currentBookingIdempotencyKey()};
  return {...existing,method:'POST',headers,body:JSON.stringify(payload)};
}

const bookingSubmitLocks=new WeakSet();
function lockBookingSubmit(form){
  if(!form || bookingSubmitLocks.has(form)) return false;
  bookingSubmitLocks.add(form);
  form.setAttribute('aria-busy','true');
  form.querySelectorAll('button[type="submit"],button[data-booking-submit]').forEach(btn=>{btn.disabled=true;});
  return true;
}
function unlockBookingSubmit(form,{completed=false}={}){
  if(!form) return;
  bookingSubmitLocks.delete(form);
  form.removeAttribute('aria-busy');
  form.querySelectorAll('button[type="submit"],button[data-booking-submit]').forEach(btn=>{btn.disabled=false;});
  if(completed) resetBookingAttemptKey();
}

function bindBookingAttemptIdentity(){
  const ids=['rentalStart','rentalEnd','quantitySearch','deliveryArea','hotelName','deliveryAddress','roomNumber','hotelBookingName'];
  ids.forEach(id=>{
    document.getElementById(id)?.addEventListener('change',()=>{
      const form=document.getElementById('bookingForm') || document.querySelector('[data-booking-form]');
      if(!form || !bookingSubmitLocks.has(form)) resetBookingAttemptKey();
    });
  });
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',bindBookingAttemptIdentity,{once:true});
else bindBookingAttemptIdentity();


async function apiJson(url, options={}){
  const res=await fetch(url,{
    ...options,
    headers:{'Content-Type':'application/json',...(options.headers||{})}
  });
  const data=await res.json().catch(()=>({}));
  if(!res.ok){
    const err=new Error(data.error||`Request failed: ${res.status}`);
    err.status=res.status;
    err.code=data.code;
    err.retryable=!!data.retryable;
    err.retryAfterSeconds=Math.max(0,Number(res.headers.get('Retry-After')||0));
    throw err;
  }
  return data;
}

function wait(ms){ return new Promise(resolve=>setTimeout(resolve,ms)); }


function ensureBookingConfirmation(){
  if(document.getElementById('bookingConfirmation')) return;
  const checkout=document.getElementById('checkoutPanel')||document.querySelector('.checkout-panel');
  if(!checkout) return;
  const card=document.createElement('section');
  card.id='bookingConfirmation';
  card.className='booking-confirmation';
  card.hidden=true;
  card.setAttribute('role','status');
  card.setAttribute('aria-live','polite');
  checkout.prepend(card);
}
function renderBookingConfirmation(result){
  ensureBookingConfirmation();
  const card=document.getElementById('bookingConfirmation');
  const booking=result?.booking;
  if(!card||!booking) return;
  const id=escapeHtml(String(booking.bookingId||booking.id||''));
  const start=escapeHtml(String(booking.startDate||''));
  const end=escapeHtml(String(booking.endDate||''));
  const qty=Math.max(1,Number(booking.quantity||1));
  const total=Number(result?.price?.total ?? booking.orderValue ?? 0);
  card.innerHTML=`<div class="booking-confirmation-icon" aria-hidden="true">✓</div>
    <div>
      <h3>${escapeHtml(uiText('Booking request received'))}</h3>
      <p class="booking-confirmation-ref">${escapeHtml(uiText('Reference'))} <strong>${id}</strong></p>
      ${window.rentinorbitBookingStatus?.render?.(booking)||''}
      <div class="booking-confirmation-grid">
        <span>${escapeHtml(uiText('Dates'))}<strong>${start} → ${end}</strong></span>
        <span>${escapeHtml(uiText('Quantity'))}<strong>${qty}</strong></span>
        <span>${escapeHtml(uiText('Verified total'))}<strong>${money(total)}</strong></span>
      </div>
      <p>${escapeHtml(uiText('Your supplier has been notified. You can follow the booking status in'))} <strong>${escapeHtml(uiText('My bookings'))}</strong>.</p>
      <div class="booking-confirmation-actions">
        <button type="button" class="btn primary" id="confirmationMyBookings">${escapeHtml(uiText('View my bookings'))}</button>
        ${result.paymentToken?`<button type="button" class="btn secondary" id="confirmationCopyLink">${escapeHtml(uiText('Copy secure booking link'))}</button>`:''}
      </div>
      <p id="confirmationActionStatus" class="booking-confirmation-action-status" role="status" aria-live="polite"></p>
    </div>`;
  card.hidden=false;
  card.querySelector('#confirmationMyBookings')?.addEventListener('click',()=>{
    document.getElementById('myBookingsBtn')?.click();
  });
  card.querySelector('#confirmationCopyLink')?.addEventListener('click',async()=>{
    const status=card.querySelector('#confirmationActionStatus');
    const token=String(result.paymentToken||'');
    if(!token) return;
    const url=`${location.origin}${location.pathname}?booking=${encodeURIComponent(id)}&access=${encodeURIComponent(token)}`;
    try{
      await navigator.clipboard.writeText(url);
      if(status) status.textContent=uiText('Secure booking link copied.');
    }catch{
      if(status) status.textContent=uiText('Copy failed. Open My bookings to access this booking.');
    }
  });
  card.hidden=false;
  // Do not scroll to a card before the confirmation pane is displayed:
  // it can leave the dialog above the visible viewport.
}

async function createBookingWithSafeRetry(payload){
  const options=bookingRequestOptions(payload);
  try{
    return await apiJson('/api/rentals/bookings',options);
  }catch(err){
    // A concurrent request with the same action identity is still running.
    // Retry once with the exact same Idempotency-Key; the server will either
    // replay the completed result or explicitly fail without creating a duplicate.
    if(err.status===409 && err.retryable){
      const delay=Math.min(5000,Math.max(500,err.retryAfterSeconds*1000||2000));
      await wait(delay);
      return apiJson('/api/rentals/bookings',options);
    }
    throw err;
  }
}

const payoutStatusCopy={"lt":["Išmokų būsena","Tikrinama…","Neaktyvuota","Reikia patvirtinimo","Išmokos parengtos","Šiuo metu nepavyksta patikrinti.","Nuomotojo tipas","Atnaujinti būseną","Išmokos į banką","Pervedimai už nuomą","Patvirtinta","Nepatvirtinta","Būsena bus atnaujinta grįžus iš registracijos. Jei reikia, atnaujinkite ją rankiniu būdu."],"en":["Payout status","Checking…","Not active","Verification needed","Payouts ready","Could not check the status right now.","Lender type","Refresh status","Bank payouts","Rental transfers","Verified","Not verified","Your status refreshes on return from setup. You can also refresh it manually."],"es":["Estado de cobros","Comprobando…","No activo","Verificación necesaria","Cobros preparados","Ahora no se puede comprobar el estado.","Tipo de arrendador","Actualizar estado","Cobros bancarios","Transferencias de alquiler","Verificado","No verificado","El estado se actualiza al volver del registro. También puedes actualizarlo manualmente."],"de":["Auszahlungsstatus","Wird geprüft…","Nicht aktiv","Bestätigung erforderlich","Auszahlungen bereit","Der Status konnte gerade nicht geprüft werden.","Vermietertyp","Status aktualisieren","Bankauszahlungen","Überweisungen aus Vermietungen","Bestätigt","Nicht bestätigt","Bei der Rückkehr wird der Status aktualisiert. Du kannst ihn auch manuell prüfen."],"ru":["Статус выплат","Проверяем…","Не активировано","Требуется подтверждение","Выплаты готовы","Сейчас не удалось проверить статус.","Тип арендодателя","Обновить статус","Выплаты на счёт","Переводы за аренду","Подтверждено","Не подтверждено","Статус обновится после возвращения из формы. Его также можно обновить вручную."]};
const payoutWebsiteHelp={"lt":"Asmeninė svetainė nebūtina. Jei formoje prašoma nuorodos ir siūloma alternatyva, aprašykite, ką nuomojate per RentInOrbit.","en":"You do not need a personal website. If the form asks for one and offers an alternative, describe what you rent out through RentInOrbit.","es":"No necesitas un sitio web propio. Si el formulario lo pide y ofrece una alternativa, explica qué alquilas a través de RentInOrbit.","de":"Eine eigene Website ist nicht nötig. Wenn das Formular danach fragt und eine Alternative anbietet, beschreibe, was du über RentInOrbit vermietest.","ru":"Личный сайт не нужен. Если форма просит ссылку и предлагает альтернативу, опишите, что вы сдаёте в аренду через RentInOrbit."};
const payoutLenderChoices={"lt":["Pasirinkite nuomotojo tipą","Privatus asmuo (kartais nuomoju savo daiktus)","Vykdau registruotą individualią veiklą","Juridinis asmuo","Privačių nuomotojų išmokų kelias dar nepatvirtintas. Galite skelbti daiktus, bet kol kas nepriimkite mokamų užsakymų. Jei nevykdote registruotos veiklos, nesirinkite individualios veiklos.","Ruošti skelbimą"],"en":["Choose a lender type","Private individual (occasionally renting my own items)","Registered self-employed individual","Legal entity","Payout setup for private lenders is not confirmed yet. You can list items, but cannot take paid bookings yet. Do not select self-employment if you are not registered.","Prepare a listing"],"es":["Elige el tipo de arrendador","Particular (alquilo ocasionalmente mis propios objetos)","Autónomo registrado","Persona jurídica","La configuración de cobros para particulares aún no está confirmada. Puedes publicar anuncios, pero de momento no aceptar reservas de pago. No elijas la opción de autónomo si no estás registrado.","Preparar un anuncio"],"de":["Vermietertyp wählen","Privatperson (ich vermiete gelegentlich eigene Gegenstände)","Registrierte selbstständige Person","Juristische Person","Auszahlungen für private Vermieter sind noch nicht bestätigt. Du kannst Gegenstände inserieren, aber noch keine bezahlten Buchungen annehmen. Wähle die Selbstständigkeit nur, wenn du dafür registriert bist.","Inserat vorbereiten"],"ru":["Выберите тип арендодателя","Частное лицо (иногда сдаю свои вещи)","Зарегистрированный самозанятый или ИП","Юридическое лицо","Порядок выплат для частных арендодателей пока не подтверждён. Можно размещать объявления, но пока нельзя принимать платные бронирования. Не выбирайте предпринимательскую деятельность, если она не зарегистрирована.","Подготовить объявление"]};
const payoutLegacyEntityLabels={lt:['Fizinis asmuo','Juridinis asmuo'],en:['Individual','Company'],es:['Persona física','Empresa'],de:['Einzelperson','Unternehmen'],ru:['Физическое лицо','Организация']};
const payoutLenderTruthNotice={lt:'Formoje deklaruokite tik tikrą savo statusą. Jei nevykdote registruotos veiklos ir prašoma pasirinkti individualią veiklą, sustokite ir nepatvirtinkite netikslių duomenų.',en:'Only declare your actual status. If the form asks you to declare registered self-employment and you are not registered, stop rather than confirm inaccurate information.',es:'Indica únicamente tu situación real. Si el formulario te pide declarar una actividad registrada y no la tienes, no continúes ni confirmes datos incorrectos.',de:'Gib im Formular nur deinen tatsächlichen Status an. Wenn eine registrierte Selbstständigkeit verlangt wird, die du nicht hast, bestätige keine unzutreffenden Angaben.',ru:'Указывайте только ваш фактический статус. Если форма требует заявить о зарегистрированной деятельности, а вы её не регистрировали, не подтверждайте неверные данные.'};
const stripeV1LiveApi='v1_express_sct_live';
const stripeLocale=()=>String(window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang||'lt').slice(0,2);
const stripeV1Copy={
  lt:['Atidarysime saugią mūsų mokėjimų partnerio formą. Joje įveskite savo IBAN ir, jei reikės, patvirtinkite tapatybę. Baigę grįšite čia.','Ankstesnę registraciją turime patikrinti. Kol ji tikrinama, antros paskyros nekursime.','Saugios formos nuoroda nebegalioja. Norėdami gauti naują, spauskite „Aktyvuoti išmokas“.','Kad galėtumėte tęsti, patvirtinkite nuomotojo atsakomybės sąlygas.','Nuomos mokėjimai dar neįjungti. Išmokų parengtis nereiškia, kad jau galite priimti mokamus užsakymus.','Patikrinkite, ar saugioje formoje pateikėte visus tapatybės ir banko duomenis. Pateikus duomenis jų patvirtinimas gali užtrukti.'],
  en:['We’ll open our payments partner’s secure form. Enter your IBAN and verify your identity if asked. You’ll return here when you finish.','Your previous setup needs review. We won’t create another account while it’s being checked.','The secure form link has expired. Select “Activate payouts” to get a new link.','Accept the supplier responsibility terms to continue.','Rental payments are not enabled yet. Being ready for payouts does not mean you can accept paid bookings.','Check that you supplied the required identity and bank details in the secure form. Verification may take time after you submit them.'],
  es:['Abriremos el formulario seguro de nuestro proveedor de pagos. Introduce tu IBAN y verifica tu identidad si se te solicita. Al terminar, volverás aquí.','Debemos revisar tu registro anterior. No crearemos otra cuenta mientras lo revisamos.','El enlace al formulario seguro ha caducado. Selecciona «Activar cobros» para obtener uno nuevo.','Acepta las condiciones de responsabilidad del arrendador para continuar.','Los pagos de alquiler aún no están habilitados. Estar listo para recibir cobros no permite aceptar reservas de pago todavía.','Comprueba que has facilitado los datos de identidad y bancarios requeridos. La verificación puede tardar después de enviarlos.'],
  de:['Wir öffnen das sichere Formular unseres Zahlungspartners. Gib deine IBAN ein und bestätige bei Bedarf deine Identität. Danach kehrst du hierher zurück.','Deine bisherige Einrichtung muss geprüft werden. Bis dahin erstellen wir kein weiteres Konto.','Der Link zum sicheren Formular ist abgelaufen. Wähle „Auszahlungen aktivieren“, um einen neuen Link zu erhalten.','Stimme den Bedingungen zur Verantwortung als Anbieter zu, um fortzufahren.','Mietzahlungen sind noch nicht aktiviert. Die Auszahlungsbereitschaft bedeutet nicht, dass bezahlte Buchungen bereits möglich sind.','Prüfe, ob du die erforderlichen Identitäts- und Bankdaten angegeben hast. Die Prüfung kann nach dem Absenden etwas Zeit dauern.'],
  ru:['Мы откроем защищённую форму нашего платёжного партнёра. Укажите IBAN и при необходимости подтвердите личность. После этого вы вернётесь сюда.','Предыдущую регистрацию нужно проверить. До окончания проверки мы не будем создавать ещё один аккаунт.','Срок действия ссылки на защищённую форму истёк. Нажмите «Активировать выплаты», чтобы получить новую ссылку.','Для продолжения примите условия ответственности арендодателя.','Оплата аренды ещё не включена. Готовность к выплатам не означает, что можно принимать платные бронирования.','Проверьте, указали ли вы необходимые личные и банковские данные. После отправки проверка может занять время.']
};
const stripeSupplierConsentRequired=code=>['SCT_ONBOARDING_SUPPLIER_CONSENT_REQUIRED','SUPPLIER_ACCOUNT_RISK_REQUIRED'].includes(code);
const stripeLiveV1Text=()=>stripeV1Copy[stripeLocale()]||stripeV1Copy.lt;
let stripeOnboardingNotice=null;
let stripeOnboardingOwner=null;
let stripeStatusSnapshot=null;
let stripeStatusRequest=0;
const stripeStatusOwner=()=>currentServerUser?.userId||currentServerUser?.email||null;
let stripeStatusLastOwner=null;

function applyStripeLiveStatus(st){
  stripeStatusSnapshot=st;
  const copy=payoutStatusCopy[stripeLocale()]||payoutStatusCopy.lt;
  const [title,checking,inactive,verify,complete,unavailable,lenderType,refresh,bankLabel,transfersLabel,ready,unconfirmed,helpRefresh]=copy;
  const state=st?.state;
  const hasAccount=/^acct_[A-Za-z0-9_]+$/.test(st?.accountId||'')&&state!=='not_created';
  const legacyMigration=state==='migration_required';
  const reviewRequired=state==='reconciliation_required'||legacyMigration||state==='restricted';
  const readyAccount=hasAccount&&!reviewRequired&&st?.demo!==true;
  const identity=readyAccount&&st.detailsSubmitted===true;
  const transfers=readyAccount&&st.recipientTransfersReady===true;
  const bankReady=readyAccount&&st.bankPayoutsReady===true;
  const liveV1=st?.connectApi===stripeV1LiveApi;
  const fullyReady=transfers&&bankReady&&(!liveV1||identity&&st.payoutsEnabled===true);
  const testMode=st?.demo===true||String(st?.connectApi||'').endsWith('_test');

  supplierPayoutVerified=st?.recipientTransfersReady===true;
  syncInstantBookEligibility();
  const setText=(id,text)=>{document.getElementById(id).textContent=text;};
  const setBadge=(id,text,done)=>{
    setText(id,text);
    document.getElementById(id).className='status '+(done?'confirmed':'pending');
  };
  setText('rioPayoutTitle',title);
  setText('rioPayoutLenderType',lenderType);
  setText('refreshStripeStatusBtn',refresh);
  setText('rioPayoutBankLabel',bankLabel);
  setText('rioPayoutTransfersLabel',transfersLabel);
  setText('rioPayoutRefreshHelp',helpRefresh+' '+(payoutWebsiteHelp[stripeLocale()]||payoutWebsiteHelp.lt));
  setBadge('stripeStatusBadge',!st?checking:fullyReady?complete:hasAccount&&!reviewRequired?verify:inactive,fullyReady);
  document.getElementById('rioPayoutStatusDot').classList.toggle('ready-dot',fullyReady);
  setBadge('bankStatusBadge',bankReady?ready:unconfirmed,bankReady);
  setText('stripeIdentityText',identity?ready:unconfirmed);
  setText('stripeBankText',bankReady?ready:unconfirmed);
  setText('stripePayoutText',transfers?ready:unconfirmed);
  document.getElementById('stripeTestPayoutNote').hidden=!testMode;
  for(const [id,done] of [['Identity',identity],['Bank',bankReady],['Payout',transfers]]){
    document.getElementById('stripeStep'+id).classList.toggle('done',done);
  }
  const connectButton=document.getElementById('connectStripeBtn');
  connectButton.textContent=window.rioSelfServiceText('activate');
  connectButton.hidden=fullyReady||st?.demo===true;
  const selector=document.getElementById('stripeLegalEntityType');
  const [chooseType,privateLabel,selfEmployed,companyLabel,privateHelp,listingAction]=payoutLenderChoices[stripeLocale()]||payoutLenderChoices.lt;
  const typeVisible=!!st&&!hasAccount&&['not_created','retry_available','consent_required'].includes(state);
  const requiresExplicitType=liveV1&&typeVisible;
  const privateSelected=requiresExplicitType&&selector.value==='private';
  selector.disabled=!!stripeOnboardingOwner;
  const legacyLabels=payoutLegacyEntityLabels[stripeLocale()]||payoutLegacyEntityLabels.lt;
  const typePending=liveV1&&!hasAccount&&(!requiresExplicitType||!['individual','company'].includes(selector.value));
  for(const [id,label,show] of [['rioPayoutTypePlaceholder',chooseType,requiresExplicitType],['rioPayoutTypePrivate',privateLabel,requiresExplicitType],
    ['rioPayoutTypeIndividual',requiresExplicitType?selfEmployed:legacyLabels[0],true],['rioPayoutTypeCompany',requiresExplicitType?companyLabel:legacyLabels[1],true]]){
    const option=document.getElementById(id);
    option.textContent=label;
    option.hidden=!show;
    option.disabled=!show;
  }
  document.getElementById('rioPayoutPrivateInfo').hidden=!privateSelected;
  setText('rioPayoutPrivateHelp',privateHelp);
  setText('rioPayoutPrivateListing',listingAction);
  document.getElementById('rioPayoutLenderTruthNotice').hidden=!liveV1||!hasAccount||fullyReady;
  setText('rioPayoutLenderTruthNotice',payoutLenderTruthNotice[stripeLocale()]||payoutLenderTruthNotice.lt);
  connectButton.hidden=connectButton.hidden||privateSelected;
  connectButton.disabled=legacyMigration||typePending||!!stripeOnboardingOwner||reviewRequired||state==='retry_after_permission'||state==='unavailable'||!st;
  document.getElementById('rioPayoutTypeField').hidden=!typeVisible;
  const notes=stripeLiveV1Text();
  document.getElementById('rioLiveV1BankIntro').textContent=notes[0];
  const launchNote=document.getElementById('rioLiveV1BookingGate');
  launchNote.hidden=!(liveV1&&st?.paidBookingEnabled===false);
  launchNote.textContent=launchNote.hidden?'':notes[4];
  const actionMessage=!st||testMode||privateSelected?'':reviewRequired||state==='retry_after_permission'?stripeOnboardingText()[4]:
    state==='unavailable'?unavailable:state==='consent_required'?notes[3]:
    stripeOnboardingNotice==='expired'&&!fullyReady?notes[2]:'';
  setText('stripeLiveMessage',actionMessage);
  window.rioP2Payout?.render(st,stripeStatusOwner());
}
document.addEventListener('rentinorbit:auth-ui-updated',()=>{
  const owner=stripeStatusOwner();
  if(owner===stripeStatusLastOwner)return;
  stripeStatusLastOwner=owner;
  stripeStatusRequest++;
  stripeOnboardingOwner=null;
  stripeOnboardingNotice=null;
  document.getElementById('stripeLegalEntityType').value='';
  applyStripeLiveStatus(null);
});
document.addEventListener('rentinorbit:language-changed',()=>applyStripeLiveStatus(stripeStatusSnapshot));
document.getElementById('stripeLegalEntityType').addEventListener('change',()=>applyStripeLiveStatus(stripeStatusSnapshot));
document.getElementById('rioPayoutPrivateListing').addEventListener('click',()=>document.getElementById('openListingFormBtn')?.click());

function syncInstantBookEligibility(){
  const select=document.getElementById('listingBookingMode'); if(!select)return;
  const instant=[...select.options].find(o=>o.value==='instant');
  if(instant)instant.disabled=!supplierPayoutVerified;
  if(!supplierPayoutVerified&&select.value==='instant')select.value='request';
}
async function refreshInstantBookEligibility(){
  supplierPayoutVerified=false;
  try{
    const st=await apiJson('/api/stripe/connect/status');
    supplierPayoutVerified=st.recipientTransfersReady===true;
  }catch{}
  syncInstantBookEligibility();
}

async function ensureStripeAccount(){
  const s=currentSupplier();
  const supplierId=supplierStableId();
  if(!s||!supplierId) throw new Error('Supplier login required');
  const selection=document.getElementById('stripeLegalEntityType')?.value;
  const liveV1=stripeStatusSnapshot?.connectApi===stripeV1LiveApi;
  const lenderType=selection==='individual'?'registered_individual':selection==='company'?'legal_entity':null;
  if(liveV1&&!lenderType)throw Object.assign(Error('Choose an eligible lender type'),{code:'SCT_ONBOARDING_LENDER_TYPE_REQUIRED'});
  return apiJson('/api/stripe/connect/create-account',{
    method:'POST',
    body:JSON.stringify({
      onboardingRequested:true,
      supplierId,
      email:s.email,
      country:s.country||'LT',
      legalEntityType:selection==='company'?'company':'individual',
      ...(liveV1?{lenderType}:{}),
      businessName:s.businessName
    })
  });
}

async function refreshLiveStripeStatus(){
  const owner=stripeStatusOwner(),request=++stripeStatusRequest;
  stripeStatusLastOwner=owner;
  if(!owner){applyStripeLiveStatus(null);return;}
  try{
    const st=await apiJson('/api/stripe/connect/status');
    // Keep booking activation independent of payout readiness and use the server's actual gate.
    if(st.connectApi===stripeV1LiveApi){
      const config=await apiJson('/api/config').catch(()=>null);
      if(config)st.paidBookingEnabled=typeof config.paidBookingEnabled==='boolean'?config.paidBookingEnabled:
        !config.catalogOnly&&!config.listingIntakeOnly&&config.paymentProvider==='stripe'&&config.stripeConfigured===true;
    }
    if(request===stripeStatusRequest&&owner===stripeStatusOwner())applyStripeLiveStatus(st);
  }catch(err){
    if(request===stripeStatusRequest&&owner===stripeStatusOwner()){
      supplierPayoutVerified=false;
      applyStripeLiveStatus(stripeSupplierConsentRequired(err.code)?{state:'consent_required',connectApi:stripeV1LiveApi}:{state:'unavailable'});
    }
  }
}

let stripeConnectInstance=null;
let stripeConnectAccountId=null;

async function waitForStripeConnectJs(){
  if(window.StripeConnect?.init) return window.StripeConnect;
  // Connect.js is needed only for an explicitly opened supplier onboarding
  // screen, not for every visitor viewing listings or using the search page.
  let loader=document.querySelector('script[data-rio-connect-js]');
  if(!loader){
    loader=document.createElement('script');
    loader.src='https://connect-js.stripe.com/v1.0/connect.js';
    loader.async=true;
    loader.dataset.rioConnectJs='on-demand';
    document.head.appendChild(loader);
  }
  await new Promise((resolve,reject)=>{
    const deadline=Date.now()+10000;
    const poll=()=>{
      if(window.StripeConnect?.init) return resolve();
      if(Date.now()>deadline) return reject(new Error('Stripe Connect.js did not load'));
      setTimeout(poll,50);
    };
    loader.addEventListener('error',()=>reject(new Error('Stripe Connect.js did not load')),{once:true});
    poll();
  });
  return window.StripeConnect;
}

async function mountStripeEmbeddedOnboarding(accountId){
  const config=await apiJson('/api/config');
  if(!config.stripePublishableKey) throw new Error('Stripe publishable key is not configured');
  const StripeConnectGlobal=await waitForStripeConnectJs();
  if(!stripeConnectInstance || stripeConnectAccountId!==accountId){
    const fetchClientSecret=async()=>{
      const session=await apiJson('/api/stripe/connect/onboarding-link',{method:'POST',body:JSON.stringify({})});
      if(!session.clientSecret) throw new Error('Stripe onboarding session was not created');
      return session.clientSecret;
    };
    stripeConnectInstance=StripeConnectGlobal.init({
      publishableKey:config.stripePublishableKey,
      fetchClientSecret,
      locale:document.documentElement.lang||'en'
    });
    stripeConnectAccountId=accountId;
  }
  const onboardingHost=document.getElementById('stripeEmbeddedOnboarding');
  const bannerHost=document.getElementById('stripeNotificationBanner');
  const managementHost=document.getElementById('stripeAccountManagement');
  onboardingHost.innerHTML=''; bannerHost.innerHTML=''; managementHost.innerHTML='';
  bannerHost.appendChild(stripeConnectInstance.create('notification-banner'));
  onboardingHost.appendChild(stripeConnectInstance.create('account-onboarding'));
  managementHost.appendChild(stripeConnectInstance.create('account-management'));
  onboardingHost.scrollIntoView({behavior:'smooth',block:'center'});
}

const stripeOnboardingText=()=>stripeOnboardingCopy[stripeLocale()]||stripeOnboardingCopy.lt;
const stripeOnboardingCopy={
  lt:['Ruošiama išmokų registracija…','Atidaroma saugi forma…','Nepavyko atidaryti registracijos formos. Pabandykite dar kartą. Jei klaida pasikartos, susisiekite su RentInOrbit.','Registracijos dar negalime tęsti. Susisiekite su RentInOrbit, kad galėtumėte tęsti.',"Šiuo metu išmokų registracija nepasiekiama. Susisiekite su RentInOrbit."],
  en:['Preparing your payout setup…','Opening the secure form…','Payout setup could not open. Try again. If the error persists, contact RentInOrbit.','Payout setup cannot continue yet. Contact RentInOrbit to continue.',"Payout setup is currently unavailable. Contact RentInOrbit."],
  es:['Preparando tus cobros…','Abriendo el formulario seguro…','No se pudo abrir el registro de cobros. Inténtalo de nuevo. Si el error persiste, contacta con RentInOrbit.','Aún no puedes continuar. Contacta con RentInOrbit para continuar.',"El registro de cobros no está disponible en este momento. Contacta con RentInOrbit."],
  de:['Auszahlungen werden vorbereitet…','Sicheres Formular wird geöffnet…','Die Einrichtung der Auszahlungen konnte nicht geöffnet werden. Versuche es erneut. Wenn der Fehler erneut auftritt, kontaktiere RentInOrbit.','Die Einrichtung kann noch nicht fortgesetzt werden. Kontaktiere RentInOrbit, um fortzufahren.',"Die Einrichtung der Auszahlungen ist derzeit nicht verfügbar. Kontaktiere RentInOrbit."],
  ru:['Подготавливаем выплаты…','Открываем защищённую форму…','Не удалось открыть настройку выплат. Попробуйте ещё раз. Если ошибка повторится, свяжитесь с RentInOrbit.','Пока нельзя продолжить настройку выплат. Свяжитесь с RentInOrbit, чтобы продолжить.',"Настройка выплат сейчас недоступна. Свяжитесь с RentInOrbit."]
};

function navigateToHostedStripe(urlValue){
  const url=new URL(urlValue);
  if(url.protocol!=='https:'||url.port||url.username||url.password||
    !['connect.stripe.com','accounts.stripe.com','dashboard.stripe.com'].includes(url.hostname))
    throw Error('Untrusted Stripe redirect');
  window.location.assign(url.href);
}

// User-initiated activation or continuation in the normal supplier workspace.
document.getElementById('connectStripeBtn').addEventListener('click',async(e)=>{
  e.preventDefault();
  e.stopImmediatePropagation();
  const msg=document.getElementById('stripeLiveMessage');
  const copy=stripeOnboardingText();
  const owner=stripeStatusOwner(),button=e.currentTarget;
  if(!owner||button.disabled||button.hidden||stripeOnboardingOwner)return;
  stripeOnboardingOwner=owner;
  stripeOnboardingNotice=null;
  button.disabled=true;
  document.getElementById('stripeLegalEntityType').disabled=true;
  msg.textContent=copy[0];
  try{
    // Continuing verification must not try to create a second account.
    let status=stripeStatusSnapshot;
    const perform=async()=>{
      if(!status?.accountId){
        const paidBookingEnabled=status?.paidBookingEnabled;
        status=await ensureStripeAccount();
        if(owner!==stripeStatusOwner())return;
        if(typeof paidBookingEnabled==='boolean') status.paidBookingEnabled=paidBookingEnabled;
        applyStripeLiveStatus(status);
      }
      if(status.demo){
        msg.textContent=window.rioSelfServiceText('testMode');
        return;
      }
      msg.textContent=copy[1];
      const link=await apiJson('/api/stripe/connect/hosted-onboarding-link',{method:'POST',body:'{}'});
      if(owner===stripeStatusOwner()){
        if(status.connectApi===stripeV1LiveApi&&(link.connectApi!==stripeV1LiveApi||link.mode!=='hosted'))
          throw Error('Unexpected Stripe onboarding mode');
        navigateToHostedStripe(link.url);
      }
    };
    try{await perform();}
    catch(err){
      if(!stripeSupplierConsentRequired(err.code)||owner!==stripeStatusOwner())throw err;
      msg.textContent=stripeLiveV1Text()[3];
      try{await ensureSupplierAccountRisk();}
      catch{return;}
      if(owner===stripeStatusOwner())await perform();
    }
  }catch(err){
    if(owner!==stripeStatusOwner())return;
    if(err.code==='SCT_ONBOARDING_LENDER_TYPE_REQUIRED'||err.code==='SCT_ONBOARDING_PRIVATE_LENDER_NOT_CONFIRMED'){
      document.getElementById('stripeLegalEntityType').value='';
      applyStripeLiveStatus(stripeStatusSnapshot);
      msg.textContent=(payoutLenderChoices[stripeLocale()]||payoutLenderChoices.lt)[0];
    }else if(/REVIEW|RECONCILIATION_REQUIRED|IMMUTABLE|CONFLICT|PROVIDER_OWNERSHIP|RECONCILIATION_INCOMPLETE/.test(err.code||'')){
      applyStripeLiveStatus({state:'reconciliation_required',connectApi:stripeStatusSnapshot?.connectApi});
      msg.textContent=copy[3];
    }else if(err.code==='SCT_ONBOARDING_PROVIDER_ACCESS_DENIED'){
      applyStripeLiveStatus({state:'retry_after_permission',connectApi:stripeStatusSnapshot?.connectApi});
      msg.textContent=copy[4];
    }else msg.textContent=copy[2];
  }finally{
    if(stripeOnboardingOwner===owner){
      stripeOnboardingOwner=null;
      const keepMessage=msg.textContent;
      applyStripeLiveStatus(stripeStatusSnapshot);
      if(!msg.textContent&&!button.hidden)msg.textContent=keepMessage;
    }
  }
}, true);

document.getElementById('refreshStripeStatusBtn').addEventListener('click',refreshLiveStripeStatus);

document.getElementById('simulateWebhookBtn').addEventListener('click',async()=>{
  const result=document.getElementById('webhookSimResult');
  try{
    const type=document.getElementById('webhookEventType').value;
    const event=await apiJson('/api/stripe/connect/simulate-event',{
      method:'POST',
      body:JSON.stringify({type,supplierId:supplierStableId()||'demo'})
    });
    result.textContent=`Simulated ${event.type} · ${event.id}`;
  }catch(err){
    result.textContent=`Simulation failed: ${err.message}`;
  }
});

// --- V8: Stripe webhook event log ---
function webhookStatusClass(status){
  if(status==='processed') return 'webhook-ok';
  if(status==='failed') return 'webhook-failed';
  return 'webhook-processing';
}
function formatWebhookTime(iso){
  try{
    return new Date(iso).toLocaleString();
  }catch{
    return iso||'—';
  }
}
async function refreshWebhookLog(){
  const body=document.getElementById('webhookLogBody');
  if(!body) return;
  body.innerHTML='<tr><td colspan="5">Loading webhook events…</td></tr>';
  try{
    const data=await apiJson('/api/stripe/webhook-events?limit=50');
    const events=data.events||[];
    if(!events.length){
      body.innerHTML='<tr><td colspan="5">No webhook events received yet.</td></tr>';
      return;
    }
    body.innerHTML=events.map(e=>`
      <tr>
        <td>${formatWebhookTime(e.receivedAt)}</td>
        <td><b>${e.type||'unknown'}</b></td>
        <td>${e.source||'stripe'}</td>
        <td class="${webhookStatusClass(e.status)}">${e.status||'received'}</td>
        <td class="webhook-error">${e.error||'—'}</td>
      </tr>`).join('');
  }catch(err){
    body.innerHTML=`<tr><td colspan="5" class="webhook-error">Could not load webhook log: ${escapeHtml(err.message||"Unknown error")}</td></tr>`;
  }
}

document.getElementById('refreshWebhookLogBtn')?.addEventListener('click',refreshWebhookLog);

// Refresh the webhook log whenever Payments is opened.
document.getElementById('supplierPaymentsBtn')?.addEventListener('click',()=>{
  setTimeout(refreshWebhookLog,150);
});

// After simulating an event, refresh log automatically.
document.getElementById('simulateWebhookBtn')?.addEventListener('click',()=>{
  setTimeout(refreshWebhookLog,250);
});


// --- V9: webhook log filters ---
let webhookEventCache = [];

function populateWebhookTypeFilter(events){
  const select=document.getElementById('webhookTypeFilter');
  if(!select) return;
  const current=select.value||'all';
  const types=[...new Set(events.map(e=>e.type).filter(Boolean))].sort();
  select.innerHTML='<option value="all">All event types</option>'+
    types.map(t=>`<option value="${t}">${t}</option>`).join('');
  if(types.includes(current)) select.value=current;
}

function webhookPassesDateFilter(iso, fromStr, toStr){
  if(!iso) return true;
  const d=new Date(iso);
  if(Number.isNaN(d.getTime())) return true;

  if(fromStr){
    const from=new Date(fromStr+'T00:00:00');
    if(d < from) return false;
  }
  if(toStr){
    const to=new Date(toStr+'T23:59:59.999');
    if(d > to) return false;
  }
  return true;
}

function getFilteredWebhookEvents(){
  const type=document.getElementById('webhookTypeFilter')?.value||'all';
  const status=document.getElementById('webhookStatusFilter')?.value||'all';
  const from=document.getElementById('webhookFromDate')?.value||'';
  const to=document.getElementById('webhookToDate')?.value||'';

  return webhookEventCache.filter(e=>{
    if(type!=='all' && e.type!==type) return false;
    if(status!=='all' && e.status!==status) return false;
    if(!webhookPassesDateFilter(e.receivedAt, from, to)) return false;
    return true;
  });
}

function renderWebhookLogFiltered(){
  const body=document.getElementById('webhookLogBody');
  if(!body) return;

  const events=getFilteredWebhookEvents();
  const summary=document.getElementById('webhookFilterSummary');
  if(summary){
    summary.textContent=`Showing ${events.length} of ${webhookEventCache.length} webhook events`;
  }

  if(!events.length){
    body.innerHTML='<tr><td colspan="5">No webhook events match the selected filters.</td></tr>';
    return;
  }

  body.innerHTML=events.map(e=>`
    <tr>
      <td>${formatWebhookTime(e.receivedAt)}</td>
      <td><b>${e.type||'unknown'}</b></td>
      <td>${e.source||'stripe'}</td>
      <td class="${webhookStatusClass(e.status)}">${e.status||'received'}</td>
      <td class="webhook-error">${e.error||'—'}</td>
    </tr>`).join('');
}

// Override refresh function from V8 with cached/filterable version.
refreshWebhookLog = async function(){
  const body=document.getElementById('webhookLogBody');
  if(!body) return;
  body.innerHTML='<tr><td colspan="5">Loading webhook events…</td></tr>';

  try{
    const data=await apiJson('/api/stripe/webhook-events?limit=200');
    webhookEventCache=data.events||[];
    populateWebhookTypeFilter(webhookEventCache);
    renderWebhookLogFiltered();
  }catch(err){
    body.innerHTML=`<tr><td colspan="5" class="webhook-error">Could not load webhook log: ${escapeHtml(err.message||"Unknown error")}</td></tr>`;
  }
};

['webhookTypeFilter','webhookStatusFilter','webhookFromDate','webhookToDate'].forEach(id=>{
  document.getElementById(id)?.addEventListener('change',renderWebhookLogFiltered);
});

document.getElementById('clearWebhookFiltersBtn')?.addEventListener('click',()=>{
  document.getElementById('webhookTypeFilter').value='all';
  document.getElementById('webhookStatusFilter').value='all';
  document.getElementById('webhookFromDate').value='';
  document.getElementById('webhookToDate').value='';
  renderWebhookLogFiltered();
});


// --- V10: persistent DB webhook log rendering with duplicate-attempt visibility ---
renderWebhookLogFiltered = function(){
  const body=document.getElementById('webhookLogBody');
  if(!body) return;

  const events=getFilteredWebhookEvents();
  const summary=document.getElementById('webhookFilterSummary');
  if(summary){
    summary.textContent=`Showing ${events.length} of ${webhookEventCache.length} webhook events`;
  }

  if(!events.length){
    body.innerHTML='<tr><td colspan="6">No webhook events match the selected filters.</td></tr>';
    return;
  }

  body.innerHTML=events.map(e=>`
    <tr>
      <td>${formatWebhookTime(e.receivedAt)}</td>
      <td><b>${e.type||'unknown'}</b><small style="display:block;color:var(--muted);margin-top:3px">${e.eventId||''}</small></td>
      <td>${e.source||'stripe'}</td>
      <td class="${webhookStatusClass(e.status)}">${e.status||'received'}</td>
      <td>${e.attemptCount||1}</td>
      <td class="webhook-error">${e.error||'—'}</td>
    </tr>`).join('');
};

// Server-side filtering is now available; keep client-side filtering for responsiveness,
// but request the latest persistent database rows on refresh.
refreshWebhookLog = async function(){
  const body=document.getElementById('webhookLogBody');
  if(!body) return;
  body.innerHTML='<tr><td colspan="6">Loading webhook events…</td></tr>';

  try{
    const data=await apiJson('/api/stripe/webhook-events?limit=200');
    webhookEventCache=data.events||[];
    populateWebhookTypeFilter(webhookEventCache);
    renderWebhookLogFiltered();
  }catch(err){
    body.innerHTML=`<tr><td colspan="6" class="webhook-error">Could not load webhook log: ${escapeHtml(err.message||"Unknown error")}</td></tr>`;
  }
};


// --- V11: global destination selector + multilingual shell ---
Object.assign(translations, {
  de:{
    nav_browse:'Entdecken',nav_how:'So funktioniert’s',nav_partners:'Für Partner',
    eyebrow:'Urlaubsverleih an einem Ort',
    hero_title:'Miete, was du brauchst. <span>Kaufe es nicht.</span>',
    hero_copy:'Strand-, Baby-, Mobilitäts- und Urlaubsausrüstung — geliefert zu Hotel, Villa oder Apartment.',
    country:'Land',city:'Stadt / Urlaubsort',from:'Von',to:'Bis',search:'Verfügbare Ausrüstung finden',
    trust_1:'Geprüfte lokale Partner',trust_2:'Lieferung zur Unterkunft',trust_3:'Ein Checkout',
    browse_eyebrow:'Nach Kategorie',browse_title:'Urlaubsausrüstung ohne zusätzliches Gepäck',
    how_eyebrow:'Einfach von Buchung bis Abholung',how_title:'So funktioniert’s',
    step1_t:'Reiseziel wählen',step1_c:'Wähle Land, Stadt und Reisedaten.',
    step2_t:'Ausrüstung auswählen',step2_c:'Vergleiche geprüfte lokale Vermieter an einem Ort.',
    step3_t:'Ein sicherer Checkout',step3_c:'Buche mehrere Artikel mit einer Zahlung.',
    step4_t:'Lieferung & Abholung',step4_c:'Partner liefern zur Unterkunft und holen später wieder ab.'
  },
  fr:{
    nav_browse:'Explorer',nav_how:'Comment ça marche',nav_partners:'Pour les partenaires',
    eyebrow:'Location de vacances, au même endroit',
    hero_title:'Louez ce dont vous avez besoin. <span>N’achetez pas.</span>',
    hero_copy:'Équipement de plage, bébé, mobilité et vacances — livré à votre hôtel, villa ou appartement.',
    country:'Pays',city:'Ville / station',from:'Du',to:'Au',search:'Voir le matériel disponible',
    trust_1:'Partenaires locaux vérifiés',trust_2:'Livraison à l’hébergement',trust_3:'Un seul paiement',
    browse_eyebrow:'Par catégorie',browse_title:'Tout le nécessaire sans alourdir vos bagages',
    how_eyebrow:'Simple de la réservation au retour',how_title:'Comment ça marche',
    step1_t:'Choisissez votre destination',step1_c:'Sélectionnez le pays, la ville et vos dates.',
    step2_t:'Choisissez votre équipement',step2_c:'Comparez des loueurs locaux vérifiés.',
    step3_t:'Un paiement sécurisé',step3_c:'Réservez plusieurs articles en une seule fois.',
    step4_t:'Livraison & récupération',step4_c:'Les partenaires livrent et récupèrent à votre hébergement.'
  },
  it:{
    nav_browse:'Esplora',nav_how:'Come funziona',nav_partners:'Per i partner',
    eyebrow:'Noleggi vacanza, tutto in un unico posto',
    hero_title:'Noleggia ciò che ti serve. <span>Non comprarlo.</span>',
    hero_copy:'Attrezzatura da spiaggia, baby, mobilità e vacanza — consegnata in hotel, villa o appartamento.',
    country:'Paese',city:'Città / località',from:'Dal',to:'Al',search:'Trova attrezzatura disponibile',
    trust_1:'Partner locali verificati',trust_2:'Consegna in struttura',trust_3:'Un solo checkout',
    browse_eyebrow:'Sfoglia per categoria',browse_title:'Tutto ciò che serve, senza bagagli extra',
    how_eyebrow:'Semplice dalla prenotazione al ritiro',how_title:'Come funziona',
    step1_t:'Scegli la destinazione',step1_c:'Seleziona paese, città e date.',
    step2_t:'Scegli cosa ti serve',step2_c:'Confronta partner locali verificati.',
    step3_t:'Un pagamento sicuro',step3_c:'Prenota più articoli con un unico pagamento.',
    step4_t:'Consegna e ritiro',step4_c:'I partner consegnano e ritirano presso il tuo alloggio.'
  },
  lt:{
    nav_browse:'Naršyti',nav_how:'Kaip veikia',nav_partners:'Tiekėjams',
    eyebrow:'Sugrąžink savo daiktus į orbitą.',
    accent_orbit:'Leisk daiktams likti apyvartoje.',accent_have:'Bet kas. Bet kur. Vienoje orbitoje.',
    hero_title:'Išsinuomok, ko reikia. <span>Uždirbk iš to, ką turi.</span>',
    hero_copy:'Suknelė vakarui, kėdės šventei, gręžtuvas savaitgaliui ar daiktai kelionei — nuomokis arba išnuomok tai, ką jau turi.',
    country:'Šalis',city:'Miestas / kurortas',from:'Nuo',to:'Iki',search:'Rasti laisvą įrangą',
    trust_1:'Žmonės ir verslai',trust_2:'Atsiėmimas, susitikimas ar pristatymas',trust_3:'Nuomokis arba išnuomok',
    browse_eyebrow:'Rinktis pagal kategoriją',browse_title:'Nuo suknelės iki gręžtuvo — kam pirkti, jei gali išsinuomoti?',
    how_eyebrow:'Paprasta nuo rezervacijos iki atsiėmimo',how_title:'Kaip tai veikia',
    step1_t:'Pasirink kelionės vietą',step1_c:'Pasirink šalį, miestą ir kelionės datas.',
    step2_t:'Pasirink, ko reikia',step2_c:'Palygink patikrintus vietinius nuomotojus.',
    step3_t:'Vienas saugus atsiskaitymas',step3_c:'Rezervuok kelis daiktus vienu mokėjimu.',
    step4_t:'Pristatymas ir paėmimas',step4_c:'Partneriai pristato ir pasiima iš tavo apgyvendinimo vietos.'
  }
});

// Add country/city keys to existing English/Spanish translations.
translations.en.country='Country';
translations.en.city='City / resort';
translations.es.country='País';
translations.es.city='Ciudad / zona';

// Store selected destination in the search action for later matching.
document.getElementById('searchForm')?.addEventListener('submit',()=>{
  const selected = {
    country: document.getElementById('countrySelect')?.value || 'ES',
    city: document.getElementById('citySelect')?.value || '',
    from: document.getElementById('fromDate')?.value || '',
    to: document.getElementById('toDate')?.value || ''
  };
  localStorage.setItem('rentinorbit_destination', JSON.stringify(selected));
}, true);


// --- V11 supplier service location profile ---
function v11FillServiceLocations(s){
  if(document.getElementById('accServiceCountry')) {
    document.getElementById('accServiceCountry').value=s.serviceCountry||s.country||'ES';
  }
  if(document.getElementById('accServiceCities')) {
    document.getElementById('accServiceCities').value=(s.serviceCities||s.area||'');
  }
}

document.getElementById('supplierAccountBtn')?.addEventListener('click',()=>{
  const s=currentSupplier(); if(!s) return;
  setTimeout(()=>v11FillServiceLocations(s),0);
}, true);

document.getElementById('supplierAccountForm')?.addEventListener('submit',(e)=>{
  const email=getSession();
  const accounts=loadAccounts();
  const idx=accounts.findIndex(a=>a.email===email);
  if(idx>=0){
    accounts[idx].serviceCountry=document.getElementById('accServiceCountry')?.value||'ES';
    accounts[idx].serviceCities=document.getElementById('accServiceCities')?.value.trim()||'';
    saveAccounts(accounts);
  }
}, true);


// --- V12 universal item-rental marketplace ---
const universalDestinations = {
  LT:['Vilnius','Kaunas','Klaipėda','Šiauliai','Panevėžys','Palanga'],
  ES:['Madrid','Barcelona','Valencia','Málaga','Palma de Mallorca','Ibiza Town'],
  PT:['Lisbon','Porto','Faro','Albufeira','Lagos','Funchal'],
  GR:['Athens','Thessaloniki','Rhodes','Heraklion','Chania','Corfu'],
  CY:['Paphos','Limassol','Larnaca','Ayia Napa','Protaras'],
  IT:['Rome','Milan','Naples','Palermo','Cagliari','Olbia'],
  FR:['Paris','Nice','Cannes','Marseille','Bordeaux']
};

function populateUniversalCities({preserve=false}={}){
  const country=document.getElementById('countrySelect')?.value||'LT';
  const city=document.getElementById('citySelect');
  if(!city)return;
  const previous=preserve?city.value:'';
  const lang=window.RentInOrbitI18n?.getLanguage()||document.documentElement.lang;
  const label={lt:'Visi miestai',en:'All cities',es:'Todas las ciudades',de:'Alle Städte',ru:'Все города'}[lang]||'All cities';
  const newest=document.querySelector('#listingSort option[value="relevance"]');
  if(newest)newest.textContent={lt:'Naujausi pirmiausia',en:'Newest first',es:'Más recientes primero',de:'Neueste zuerst',ru:'Сначала новые'}[lang]||'Newest first';
  const cities=new Set(universalDestinations[country]||[]);
  for(const listing of loadUniversalListings()){
    if(listing.country===country&&listing.city)cities.add(listing.city);
  }
  city.replaceChildren(new Option(label,''),...[...cities].sort((a,b)=>a.localeCompare(b,lang)).map(name=>new Option(name,name)));
  if(cities.has(previous))city.value=previous;
}
document.addEventListener('rentinorbit:language-changed',()=>populateUniversalCities({preserve:true}));
document.getElementById('countrySelect')?.addEventListener('change',()=>{
  populateUniversalCities();
  renderGeoAwareListings(loadUniversalListings());
});

const LEGACY_DEMO_LISTINGS = new Map([
  ['1','10 Folding Chairs'],
  ['2','Cordless Drill Set'],
  ['3','Projector + Screen'],
  ['4','Party Table Set'],
  ['5','Lawn Aerator'],
  ['6','Road Bike']
]);
const defaultListings = [];

function isLegacyDemoListing(listing){
  if(!listing || typeof listing!=='object') return false;
  const expected=LEGACY_DEMO_LISTINGS.get(String(listing.id||''));
  if(!expected || listing.title!==expected) return false;
  return !listing.ownerEmail && !listing.supplierId && !listing.createdAt;
}
function purgeLegacyDemoListings(items){
  return Array.isArray(items)?items.filter(item=>!isLegacyDemoListing(item)):[];
}

let reviewedCatalog=[];
populateUniversalCities();
function loadUniversalListings(){
  return purgeLegacyDemoListings(reviewedCatalog);
}
function saveUniversalListings(items){
  reviewedCatalog=[...new Map(items.filter(item=>item?.id)
    .map(item=>[String(item.id),item])).values()];
}
function renderUniversalListings(items=loadUniversalListings()){
  const grid=document.getElementById('listingPreviewGrid');
  if(!grid) return;
  grid.innerHTML=items.map(l=>`
    <div class="listing-card">
      <small>${escapeHtml(rioTraderDisclosureText(l).title)} · ${escapeHtml(l.city||'')}</small>
      <h4>${escapeHtml(l.title)}</h4>
      <p>${escapeHtml(l.description||'Local rental listing')}</p>
      <div class="listing-meta">
        <div><span>Available</span><b>${Number(l.quantity||0)}</b></div>
        <div><span>Per day</span><b>€${Number(l.priceDay||0).toFixed(2)}</b></div>
        <div><span>Per week</span><b>${l.priceWeek?`€${Number(l.priceWeek).toFixed(2)}`:'—'}</b></div>
        <div><span>Deposit</span><b>${l.deposit?`€${Number(l.deposit).toFixed(0)}`:'—'}</b></div>
        <div><span>Delivery</span><b>${escapeHtml(l.delivery)}</b></div>
      </div>
    </div>`).join('');
}
renderUniversalListings();

const listingModal=document.getElementById('listingModal');
let listingModalReturnFocus=null;
let listingPhotoGeneration=0;
function invalidateListingPhotoUpload(){
  listingPhotoGeneration+=1;
  const input=document.getElementById('listingPhotos');
  if(input)input.dataset.uploading='false';
}
function closeListingModalAccessible(){
  if(!listingModal) return;
  invalidateListingPhotoUpload();
  listingModal.classList.remove('open');
  listingModal.setAttribute('aria-hidden','true');
  if(listingModalReturnFocus?.isConnected) listingModalReturnFocus.focus();
}
document.getElementById('navListItemBtn')?.addEventListener('click',()=>document.getElementById('openListingFormBtn')?.click());
document.getElementById('openListingFormBtn')?.addEventListener('click',()=>{
  if(!currentSupplier()){ openAuth('register'); return; }
  editingListing=null;
  invalidateListingPhotoUpload();
  document.getElementById('listingForm').reset();
  document.getElementById('listingPhotos').required=true;
  pendingListingPhotoUrls=[];
  document.getElementById('listingPhotoPreview').textContent='';
  document.getElementById('listingMsg').textContent='';
  refreshInstantBookEligibility().catch(()=>{});
  listingModalReturnFocus=document.activeElement;
  listingModal.classList.add('open');
  listingModal.setAttribute('aria-hidden','false');
  document.getElementById('closeListingModal')?.focus();
});
// V216: earning CTAs must open the real listing flow, not a hidden legacy section.
['heroEarnStartBtn','supplierOfferStartBtn'].forEach(id=>{
  document.getElementById(id)?.addEventListener('click',event=>{
    event.preventDefault();
    document.getElementById('openListingFormBtn')?.click();
  });
});
document.getElementById('closeListingModal')?.addEventListener('click',closeListingModalAccessible);
listingModal?.addEventListener('keydown',e=>{
  if(!listingModal.classList.contains('open')) return;
  if(e.key==='Escape'){
    e.preventDefault();
    closeListingModalAccessible();
    return;
  }
  // Keep keyboard navigation inside the open listing dialog.
  if(e.key!=='Tab') return;
  const focusable=[...listingModal.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    .filter(el=>el.getClientRects().length>0 && getComputedStyle(el).visibility!=='hidden');
  if(!focusable.length){e.preventDefault();return;}
  const first=focusable[0],last=focusable[focusable.length-1];
  if(e.shiftKey && (document.activeElement===first || !listingModal.contains(document.activeElement))){e.preventDefault();last.focus();}
  else if(!e.shiftKey && (document.activeElement===last || !listingModal.contains(document.activeElement))){e.preventDefault();first.focus();}
});

let editingListing=null;
document.getElementById('listingForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const photoInput=document.getElementById('listingPhotos');
  if(photoInput?.dataset.uploading==='true' || pendingListingPhotoUrls.length<2 || pendingListingPhotoUrls.length>5){
    // A late submit listener cannot undo a saved listing: reject here, before
    // the first mutation or any other persistence/checkout submit listener.
    e.stopImmediatePropagation();
    const error=photoInput?.dataset.uploading==='true'
      ? (window.RentInOrbitI18n?.t?.('Finish uploading photos first.')||'Pirmiausia užbaik nuotraukų įkėlimą.')
      : (window.RentInOrbitI18n?.t?.('A listing requires 2 to 5 photos.')||'Skelbimui būtinos 2–5 nuotraukos.');
    const preview=document.getElementById('listingPhotoPreview');
    if(preview)preview.textContent=error;
    photoInput?.focus();
    return;
  }
  const s=currentSupplier(); if(!s) return;
  const form=e.currentTarget;
  const submit=form.querySelector('button[type="submit"]');
  const listing={
    ...editingListing,
    id:editingListing?.id||crypto.randomUUID(),
    title:document.getElementById('listingTitle').value.trim(),
    category:document.getElementById('listingCategory').value,
    quantity:Number(document.getElementById('listingQuantity').value||1),
    country:document.getElementById('listingCountry').value,
    city:document.getElementById('listingCity').value.trim(),
    priceDay:Number(document.getElementById('listingPriceDay').value||0),
    priceWeek:Number(document.getElementById('listingPriceWeek').value||0),
    deposit:Number(document.getElementById('listingDeposit').value||0),
    delivery:document.getElementById('listingDelivery').value,
    description:document.getElementById('listingDescription').value.trim(),
    bookingMode:document.getElementById('listingBookingMode')?.value||'request',
    supplierResponseHours:Number(document.getElementById('listingResponseHours')?.value||4),
    supplierTimezone:(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch{return ''}})(),
    ownerType:s.accountType||'individual',
    ownerEmail:s.email,
    sourceLanguage:window.RentInOrbitI18n?.getLanguage?.()||'lt',
    // Attach validated uploaded media before any persistence handler runs.
    photos:[...pendingListingPhotoUrls],
    coverPhoto:pendingListingPhotoUrls[0]||''
  };
  const fields={cancellationPolicy:'listingCancellationPolicy',accommodationDelivery:'listingAccommodationDelivery',
    deliveryLeadTime:'listingDeliveryLeadTime',deliveryWindow:'listingDeliveryWindow'};
  for(const [key,id] of Object.entries(fields)) listing[key]=document.getElementById(id)?.value||'';
  for(const [key,id] of Object.entries({hotelDeliveryFee:'listingHotelDeliveryFee',minOrder:'listingMinOrder',minimumRentalDays:'listingMinimumRentalDays',
    latitude:'listingLatitude',longitude:'listingLongitude'})){
    const value=document.getElementById(id)?.value;
    listing[key]=value?Number(value):null;
  }
  listing.deliveryZones=normalizeDeliveryZones(document.getElementById('listingDeliveryZones')?.value||'');
  if(submit)submit.disabled=true;
  const message=document.getElementById('listingMsg');
  try{
    await ensureSupplierAccountRisk();
    const listingRiskConsent=await collectSupplierAccountRisk('/api/supplier/listing-risk-terms','Atsakomybė už nuomojamą daiktą',3);
    if(!listingRiskConsent)return;
    await apiJson('/api/supplier/listings',{method:'POST',body:JSON.stringify({listing,listingRiskConsent})});
    message.textContent='Skelbimas pateiktas peržiūrai.';
    closeListingModalAccessible();
    editingListing=null;
    form.reset();
    pendingListingPhotoUrls=[];
    await loadSupplierInventoryV94();
    await hydrateListingsFromServer();
    showToast('Skelbimas pateiktas peržiūrai.','success');
  }catch(error){
    message.textContent=error.message;
  }finally{
    if(submit)submit.disabled=false;
  }
});

let localSearchSubmitted=false;
let datedSearchSequence=0;
async function renderLocalSearchResults(){
  const sequence=++datedSearchSequence;
  const {from,to,qty}=getCurrentSearchContext();
  if(!from||!to){
    renderUniversalListings(filterLocalSearchListings(loadUniversalListings()));
    return;
  }
  renderUniversalListings([]);
  try{
    const query=new URLSearchParams({startDate:from,endDate:to,quantity:qty||1});
    const result=await apiJson('/api/listings?'+query);
    if(sequence===datedSearchSequence)renderUniversalListings(filterLocalSearchListings(result.listings));
  }catch{
    if(sequence===datedSearchSequence)renderUniversalListings([]);
  }
}

function filterLocalSearchListings(listings){
  const country=document.getElementById('countrySelect')?.value||'LT';
  const city=document.getElementById('citySelect')?.value||'';
  const keyword=(document.getElementById('keywordSearch')?.value||'').toLowerCase().trim();
  const category=document.getElementById('categorySelect')?.value||'all';
  const qty=Number(document.getElementById('quantitySearch')?.value||1);

  return listings.filter(l=>l.country===country && (!city || l.city===city) &&
    (category==='all' || l.category===category) && Number(l.quantity||0)>=qty &&
    (!keyword || (l.title+' '+(l.description||'')).toLowerCase().includes(keyword)));
}

document.getElementById('searchForm')?.addEventListener('submit',e=>{
  e.preventDefault();
  localSearchSubmitted=true;
  void renderLocalSearchResults();
  document.getElementById('browse')?.scrollIntoView({behavior:'smooth'});
}, true);

// Persist Individual / Business choice on registration.
document.getElementById('supplierRegisterForm')?.addEventListener('submit',()=>{
  const email=document.getElementById('regEmail')?.value.trim().toLowerCase();
  const type=document.getElementById('regAccountType')?.value||'individual';
  setTimeout(()=>{
    const accounts=loadAccounts();
    const idx=accounts.findIndex(a=>a.email===email);
    if(idx>=0){
      accounts[idx].accountType=type;
      if(document.getElementById('regCountry')) accounts[idx].country=document.getElementById('regCountry').value;
      saveAccounts(accounts);
    }
  },0);
}, true);


// --- V13 For my trip search flow ---
const tripDestinationMap = {
  ES:['Madrid','Barcelona','Valencia','Málaga','Palma de Mallorca','Magaluf','Palma Nova','Santa Ponça','Ibiza Town'],
  PT:['Lisbon','Porto','Faro','Albufeira','Lagos','Funchal'],
  GR:['Athens','Thessaloniki','Rhodes','Heraklion','Chania','Corfu'],
  CY:['Paphos','Limassol','Larnaca','Ayia Napa','Protaras'],
  IT:['Rome','Milan','Naples','Palermo','Cagliari','Olbia'],
  FR:['Paris','Nice','Cannes','Marseille','Bordeaux'],
  LT:['Vilnius','Kaunas','Klaipėda','Palanga']
};

function populateTripCities(){
  const country=document.getElementById('tripCountrySelect')?.value||'ES';
  const city=document.getElementById('tripCitySelect');
  if(!city) return;
  city.innerHTML=(tripDestinationMap[country]||[]).map(c=>`<option>${c}</option>`).join('');
}
document.getElementById('tripCountrySelect')?.addEventListener('change',populateTripCities);
populateTripCities();

document.querySelectorAll('.search-mode-tab').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const mode=btn.dataset.searchMode;
    document.querySelectorAll('.search-mode-tab').forEach(b=>b.classList.toggle('active',b===btn));
    document.querySelectorAll('.search-mode-form').forEach(f=>f.classList.toggle('active',f.dataset.mode===mode));
    const summary=document.getElementById('tripSearchSummary');
    if(summary && mode!=='trip') summary.classList.remove('show');
  });
});

function listingSupportsTripDelivery(listing, city){
  if(listing.accommodationDelivery===false) return false;
  if(listing.accommodationDelivery==='no') return false;
  if(listing.delivery==='Pickup only') return false;

  if(Array.isArray(listing.deliveryZones) && listing.deliveryZones.length){
    return listing.deliveryZones.some(z=>String(z).toLowerCase()===String(city).toLowerCase());
  }
  if(typeof listing.deliveryZones==='string' && listing.deliveryZones.trim()){
    return listing.deliveryZones
      .split(',')
      .map(s=>s.trim().toLowerCase())
      .includes(String(city).toLowerCase());
  }

  return listing.city===city || listing.delivery==='Delivery available' || listing.delivery==='Pickup or delivery';
}

document.getElementById('tripSearchForm')?.addEventListener('submit',e=>{
  e.preventDefault();

  const country=document.getElementById('tripCountrySelect').value;
  const city=document.getElementById('tripCitySelect').value;
  const accommodation=document.getElementById('tripAccommodation').value.trim();
  const from=document.getElementById('tripFromDate').value;
  const to=document.getElementById('tripToDate').value;
  const qty=Number(document.getElementById('tripQuantity').value||1);
  const keyword=(document.getElementById('tripKeywordSearch').value||'').toLowerCase().trim();
  const category=document.getElementById('tripCategorySelect').value;

  const filtered=loadUniversalListings().filter(l=>{
    if(l.country!==country) return false;
    if(Number(l.quantity||0)<qty) return false;
    if(category!=='all' && l.category!==category) return false;
    if(keyword && !(l.title+' '+(l.description||'')).toLowerCase().includes(keyword)) return false;
    if(!listingSupportsTripDelivery(l,city)) return false;
    return true;
  });

  renderUniversalListings(filtered);

  const summary=document.getElementById('tripSearchSummary');
  summary.innerHTML=`<b>Deliver to: ${escapeHtml(accommodation)}, ${escapeHtml(city)}</b>${escapeHtml(from)} → ${escapeHtml(to)} · ${qty} item${qty===1?'':'s'} · ${filtered.length} matching rental${filtered.length===1?'':'s'}`;
  summary.classList.add('show');

  localStorage.setItem('rentinorbit_trip_search',JSON.stringify({
    country,city,accommodation,from,to,qty,keyword,category
  }));

  document.getElementById('list-item')?.scrollIntoView({behavior:'smooth'});
});



// Default listings are intentionally empty in production; delivery settings come from supplier data.

// --- V14: listing-level hotel delivery settings ---
function normalizeDeliveryZones(value){
  if(Array.isArray(value)) return value;
  return String(value||'')
    .split(',')
    .map(s=>s.trim())
    .filter(Boolean);
}

// Override listing render to include hotel-delivery terms.
renderUniversalListings = function(items=loadUniversalListings()){
  const grid=document.getElementById('listingPreviewGrid');
  if(!grid) return;

  grid.innerHTML=items.map(l=>{
    const hotelDelivery = l.accommodationDelivery==='yes' || l.accommodationDelivery===true;
    const zones = normalizeDeliveryZones(l.deliveryZones);
    return `
      <div class="listing-card">
        <small>${escapeHtml(rioTraderDisclosureText(l).title)} · ${escapeHtml(l.city||'')}</small>
        <h4>${l.title}</h4>
        <p>${l.description||'Local rental listing'}</p>

        <div class="listing-meta">
          <div><span>Available</span><b>${l.quantity}</b></div>
          <div><span>Per day</span><b>€${Number(l.priceDay||0).toFixed(2)}</b></div>
          <div><span>Per week</span><b>${l.priceWeek?`€${Number(l.priceWeek).toFixed(2)}`:'—'}</b></div>
          <div><span>Deposit</span><b>${l.deposit?`€${Number(l.deposit).toFixed(0)}`:'—'}</b></div>
          <div><span>Delivery</span><b>${l.delivery}</b></div>
        </div>

        ${hotelDelivery ? `
          <div class="delivery-info-box">
            <b>Hotel / apartment delivery</b>
            <div class="delivery-info-grid">
              <div><span>Zones</span><strong>${zones.length?zones.join(', '):l.city}</strong></div>
              <div><span>Delivery fee</span><strong>€${Number(l.hotelDeliveryFee||0).toFixed(2)}</strong></div>
              <div><span>Minimum order</span><strong>€${Number(l.minOrder||0).toFixed(2)}</strong></div>
              <div><span>Lead time</span><strong>${l.deliveryLeadTime||'Same day'}</strong></div>
              <div><span>Window</span><strong>${l.deliveryWindow||'08:00–20:00'}</strong></div>
            </div>
          </div>` : ''}
      </div>`;
  }).join('');
};



// Trip search: require selected location to be in supported zones and enrich summary.
const oldTripForm = document.getElementById('tripSearchForm');
oldTripForm?.addEventListener('submit',()=>{
  setTimeout(()=>{
    const summary=document.getElementById('tripSearchSummary');
    if(!summary) return;

    const city=document.getElementById('tripCitySelect')?.value||'';
    const accommodation=document.getElementById('tripAccommodation')?.value.trim()||'';

    const deliverable=loadUniversalListings().filter(l=>{
      if(!(l.accommodationDelivery==='yes' || l.accommodationDelivery===true)) return false;
      if(l.delivery==='Pickup only') return false;
      const zones=normalizeDeliveryZones(l.deliveryZones);
      if(zones.length && !zones.map(z=>z.toLowerCase()).includes(city.toLowerCase())) return false;
      return true;
    });

    if(deliverable.length){
      const minFee=Math.min(...deliverable.map(l=>Number(l.hotelDeliveryFee||0)));
      const fastest=deliverable[0]?.deliveryLeadTime||'same day';
      summary.innerHTML += `<div style="margin-top:6px;color:var(--muted)">Delivery to ${accommodation}: from €${minFee.toFixed(2)} · fastest option: ${fastest}</div>`;
    }
  },50);
}, true);




// --- V15 automatic delivery pricing in checkout ---
let activeCheckoutListing = null;
let checkoutSignInDraft=null;
let activeCheckoutOwner=null;
let activeCheckoutQuantity=null;
const checkoutQuantity=()=>activeCheckoutQuantity||Math.max(1,Number(getTripContext()?.qty||document.getElementById('quantitySearch')?.value||1));
const checkoutInput=id=>document.getElementById(id);
const checkoutOwner=()=>String(currentServerUser?.userId||'');
const checkoutMethods=['Pickup from owner','Delivery to my address'];
function clearCheckoutFields(){
  checkoutInput('bookingForm')?.reset();
  for(const id of ['firstName','lastName','email','phone','whatsapp','supplierNotes','deliveryAddress','deliveryInstructions','hotelName','hotelBookingName','roomNumber','flightNumber']){
    const field=checkoutInput(id);
    if(field)field.value='';
  }
}
function invalidateCheckout(){
  checkoutSignInDraft=null;
  activeCheckoutOwner=null;
  activeCheckoutQuantity=null;
  activeCheckoutListing=null;
  cart=[];
  renderCart();
  clearCheckoutFields();
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden','true');
}
async function resumeCheckoutAfterAuthentication(){
  const draft=checkoutSignInDraft;
  checkoutSignInDraft=null;
  if(!draft||!checkoutOwner()||Date.now()-draft.createdAt>15*60*1000)return false;
  const listing=loadUniversalListings().find(l=>String(l.id)===draft.listingId);
  if(!listing){showToast(window.rioSelfServiceText('unavailableListing'),'error',3200);return false;}
  openAuthoritativeCheckout(listing,draft);
  // This is a read-only check. Step 1 and booking creation also recheck.
  if(draft.from&&draft.to&&draft.to>draft.from)
    void window.rentinorbitCheckoutAvailabilityPreflight?.({listing,startDate:draft.from,endDate:draft.to,quantity:draft.quantity});
  return true;
}

function getTripContext(){
  try{
    return JSON.parse(localStorage.getItem('rentinorbit_trip_search')||'null');
  }catch{
    return null;
  }
}

function normalizeZoneName(v){
  return String(v||'').trim().toLowerCase();
}

function listingServesLocation(listing, city, accommodation){
  if(!listing) return false;
  if(!(listing.accommodationDelivery==='yes' || listing.accommodationDelivery===true)) return false;
  if(listing.delivery==='Pickup only') return false;

  const zones=normalizeDeliveryZones(listing.deliveryZones);
  if(!zones.length){
    return normalizeZoneName(listing.city)===normalizeZoneName(city);
  }

  const cityMatch=zones.some(z=>normalizeZoneName(z)===normalizeZoneName(city));
  if(cityMatch) return true;

  // MVP fallback: allow accommodation name to contain a configured zone.
  const acc=normalizeZoneName(accommodation);
  return zones.some(z=>acc.includes(normalizeZoneName(z)));
}

function getCheckoutRentalSubtotal(){
  if(activeCheckoutListing){
    const start=document.getElementById('rentalStart')?.value||'';
    const end=document.getElementById('rentalEnd')?.value||'';
    const startMs=Date.parse(`${start}T00:00:00Z`),endMs=Date.parse(`${end}T00:00:00Z`);
    const days=(Number.isFinite(startMs)&&Number.isFinite(endMs)&&endMs>startMs)?Math.max(1,Math.round((endMs-startMs)/86400000)):1;
    const trip=getTripContext();
    const qty=checkoutQuantity();
    const day=Math.max(0,Number(activeCheckoutListing.priceDay||0)),week=Math.max(0,Number(activeCheckoutListing.priceWeek||0));
    const dailyTotal=days*day,weekMix=week>0?Math.floor(days/7)*week+(days%7)*day:dailyTotal;
    return Number((Math.min(dailyTotal,weekMix)*qty).toFixed(2));
  }
  return cartSubtotal();
}

function resolveDeliveryPricing(){
  const trip=getTripContext();
  const city=(document.getElementById('deliveryArea')?.value || trip?.city || '').trim();
  const accommodation=(document.getElementById('hotelName')?.value || trip?.accommodation || '').trim();
  const handoverMethod=(document.getElementById('accommodationType')?.value||'').trim();
  const pickupSelected=/pickup/i.test(handoverMethod);
  const subtotal=getCheckoutRentalSubtotal();

  if(!activeCheckoutListing){
    return {
      eligible:true,
      fee:0,
      minOrder:0,
      reason:'No listing-specific delivery rule found. Delivery fee is €0 in this prototype.'
    };
  }

  const hotelDelivery = activeCheckoutListing.accommodationDelivery==='yes' || activeCheckoutListing.accommodationDelivery===true;
  if(pickupSelected){
    return {
      eligible:true,
      fee:0,
      minOrder:0,
      reason:'Pickup from the owner · no delivery fee.'
    };
  }
  if(!hotelDelivery){
    if(!handoverMethod){
      return {
        eligible:true,
        fee:0,
        minOrder:0,
        reason:'Pickup is available. Choose your handover method in the next step.'
      };
    }
    return {
      eligible:false,
      fee:0,
      minOrder:Number(activeCheckoutListing.minOrder||0),
      reason:'This item is not available for hotel / apartment delivery.'
    };
  }

  if(city && !listingServesLocation(activeCheckoutListing, city, accommodation)){
    return {
      eligible:false,
      fee:0,
      minOrder:Number(activeCheckoutListing.minOrder||0),
      reason:`This owner does not deliver to ${city}.`
    };
  }

  const minOrder=Number(activeCheckoutListing.minOrder||0);
  if(subtotal < minOrder){
    return {
      eligible:false,
      fee:Number(activeCheckoutListing.hotelDeliveryFee||0),
      minOrder,
      reason:`Minimum order for delivery is €${minOrder.toFixed(2)}. Current rental subtotal is €${subtotal.toFixed(2)}.`
    };
  }

  const fee=Number(activeCheckoutListing.hotelDeliveryFee||0);
  return {
    eligible:true,
    fee,
    minOrder,
    reason:`Delivery to ${accommodation || city || 'selected location'}: €${fee.toFixed(2)} · ${activeCheckoutListing.deliveryLeadTime||'same day'} · ${activeCheckoutListing.deliveryWindow||'08:00–20:00'}`
  };
}


function ensureCheckoutPriceBreakdown(){
  if(document.getElementById('checkoutPriceBreakdown')) return;
  const total=document.getElementById('paymentTotal');
  const anchor=total?.parentElement;
  if(!anchor?.parentElement) return;
  const box=document.createElement('div');
  box.id='checkoutPriceBreakdown';
  box.className='checkout-price-breakdown';
  box.setAttribute('aria-live','polite');
  box.setAttribute('aria-atomic','true');
  anchor.parentElement.insertBefore(box,anchor);
}
function renderCheckoutPriceBreakdown({rental,delivery,total,securityDeposit=0}){
  ensureCheckoutPriceBreakdown();
  const box=document.getElementById('checkoutPriceBreakdown');
  if(!box) return;
  const start=document.getElementById('rentalStart')?.value||'',end=document.getElementById('rentalEnd')?.value||'';
  const sm=Date.parse(`${start}T00:00:00Z`),em=Date.parse(`${end}T00:00:00Z`);
  const days=(Number.isFinite(sm)&&Number.isFinite(em)&&em>sm)?Math.max(1,Math.round((em-sm)/86400000)):1;
  const trip=getTripContext();
  const qty=checkoutQuantity();
  box.innerHTML=`<div class="price-breakdown-row"><span>${escapeHtml(uiText('Rental'))} · ${days} ${escapeHtml(uiText(days===1?'day':'days'))} · ${qty} ${escapeHtml(uiText(qty===1?'item':'items'))}</span><strong>${money(rental)}</strong></div>
  ${delivery>0?`<div class="price-breakdown-row"><span>${escapeHtml(uiText('Delivery'))}</span><strong>${money(delivery)}</strong></div>`:''}
  ${securityDeposit>0?`<div class="price-breakdown-row v97-deposit-row"><span>${escapeHtml(window.rioSelfServiceText('hold'))}</span><strong>${money(securityDeposit)}</strong></div>`:''}
  <div class="price-breakdown-total"><span>${escapeHtml(securityDeposit>0?checkoutTotalsLabels()[0]:uiText('Estimated total'))}</span><strong>${money(total)}</strong></div>
  <p class="price-breakdown-note">${escapeHtml(uiText("Final price is verified securely before the booking is created."))}</p>`;
}

document.addEventListener('rentinorbit:language-changed',()=>{if(document.getElementById('checkoutPriceBreakdown'))refreshCheckoutTotals();});
function checkoutTotalsLabels(){
  const lang=(document.getElementById('lang')?.value||document.documentElement.lang||'en').toLowerCase().split('-')[0];
  return ({
    lt:['Mokėtina suma be užstato','Bendra suma su užstatu'],
    en:['Amount payable excluding deposit','Total including deposit'],
    es:['Importe a pagar sin depósito','Total con depósito'],
    de:['Zahlbetrag ohne Kaution','Gesamtbetrag inklusive Kaution'],
    ru:['Сумма к оплате без залога','Общая сумма с залогом']
  })[lang]||['Amount payable excluding deposit','Total including deposit'];
}

function refreshCheckoutTotals(){
  const choice=document.getElementById('rioCheckoutHandoverMethod');
  const step2Method=document.getElementById('accommodationType');
  const handoverNote=document.getElementById('rioCheckoutHandoverNote');
  const listing=activeCheckoutListing;
  const canDeliver=Boolean(listing && listing.delivery!=='Pickup only' &&
    (listing.accommodationDelivery==='yes'||listing.accommodationDelivery===true));
  if(choice){
    const option=choice.querySelector('option[value="Delivery to my address"]');
    const supplierFee=Math.max(0,Number(listing?.hotelDeliveryFee||0));
    if(option){
      option.disabled=!canDeliver;
      option.textContent=canDeliver
        ? window.rioSelfServiceText('toAddress')+' · +€'+supplierFee.toFixed(2)
        : window.rioSelfServiceText('noDelivery');
    }
    if(!canDeliver && choice.value==='Delivery to my address'){
      choice.value='Pickup from owner';
      if(step2Method)step2Method.value='Pickup from owner';
    }
    if(handoverNote)handoverNote.textContent=canDeliver
      ? window.rioSelfServiceText('deliveryNote')
      : window.rioSelfServiceText('pickupOnly');
  }
  const rental=getCheckoutRentalSubtotal();
  const deliveryRule=resolveDeliveryPricing();
  const delivery=deliveryRule.eligible ? deliveryRule.fee : 0;
  const total=rental+delivery;

  document.getElementById('rentalSubtotal').textContent=money(rental);
  document.getElementById('deliveryPreview').textContent=deliveryRule.eligible ? money(delivery) : 'Not available';
  document.getElementById('step1Total').textContent=money(total);
  document.getElementById('paymentRental').textContent=money(rental);
  document.getElementById('paymentDelivery').textContent=deliveryRule.eligible ? money(delivery) : '—';
  document.getElementById('paymentTotal').textContent=money(total);
  document.getElementById('payBtn').textContent=window.rioSelfServiceText('request');
  const securityDeposit=Math.max(0,Number(activeCheckoutListing?.deposit||0));
  document.getElementById('paymentHoldRow').hidden=securityDeposit<=0;
  document.getElementById('paymentHold').textContent=money(securityDeposit);
  const [payableLabel,combinedLabel]=checkoutTotalsLabels();
  document.getElementById('step1TotalLabel').textContent=securityDeposit>0?payableLabel:uiText('Total');
  for(const [rowId,labelId,amountId,label,amount] of [
    ['step1HoldRow','step1HoldLabel','step1Hold',window.rioSelfServiceText('hold'),securityDeposit],
    ['step1CombinedRow','step1CombinedLabel','step1Combined',combinedLabel,total+securityDeposit]
  ]){
    document.getElementById(rowId).style.display=securityDeposit>0?'':'none';
    document.getElementById(labelId).textContent=label;
    document.getElementById(amountId).textContent=money(amount);
  }
  renderCheckoutPriceBreakdown({rental,delivery,total,securityDeposit});

  const note=document.getElementById('deliveryRuleNote');
  if(note){
    note.textContent=deliveryRule.reason;
    note.className='delivery-rule-note'+(deliveryRule.eligible?'':' error');
  }

  return {rental,delivery,total,deliveryRule,securityDeposit};
}

// Map cart item / trip search to an actual listing where possible.
function inferCheckoutListing(){
  const listings=loadUniversalListings();
  const trip=getTripContext();

  if(trip){
    const selected=listings.find(l=>String(l.id)===String(trip.listingId||''));
    if(selected) return selected;
    const kw=String(trip.keyword||'').toLowerCase();
    const city=trip.city||'';
    const match=listings.find(l=>{
      if(l.country!==trip.country) return false;
      if(city && !listingServesLocation(l,city,trip.accommodation||'')) return false;
      if(kw && !(String(l.title)+' '+String(l.description||'')).toLowerCase().includes(kw)) return false;
      return true;
    });
    if(match) return match;
  }

  if(cart.length){
    const names=cart.map(i=>String(i.name||'').toLowerCase());
    const match=listings.find(l=>names.some(n=>String(l.title||'').toLowerCase().includes(n) || n.includes(String(l.title||'').toLowerCase())));
    if(match) return match;
  }

  return listings[0] || null;
}

// Override checkout fill so totals come from listing delivery rules.
fillCheckout = function(listingOverride){
  const items = document.getElementById('checkoutItems');
  items.innerHTML = cart.map(i=>`<div class="checkout-item"><div><b>${escapeHtml(i.name)}</b><small>${escapeHtml(uiText('Rental item'))}</small></div><b>${money(i.price)}</b></div>`).join('');

  activeCheckoutListing=listingOverride||inferCheckoutListing();
  const step1Choice=document.getElementById('rioCheckoutHandoverMethod');
  const step2Method=document.getElementById('accommodationType');
  if(step1Choice){
    // A new checkout must not inherit a previous customer's delivery choice.
    step1Choice.value='Pickup from owner';
    if(step2Method)step2Method.value='Pickup from owner';
  }

  const trip=getTripContext();
  if(trip){
    if(document.getElementById('deliveryArea')) document.getElementById('deliveryArea').value=trip.city||'';
    if(document.getElementById('rentalStart')) document.getElementById('rentalStart').value=trip.from||'';
    if(document.getElementById('rentalEnd')) document.getElementById('rentalEnd').value=trip.to||'';
  }

  // The first-step total reflects the same handover method sent at booking.
  if(!document.getElementById('deliveryArea')?.value && activeCheckoutListing?.city){
    document.getElementById('deliveryArea').value=String(activeCheckoutListing.city);
  }
  refreshLithuaniaHandoverFields();
  refreshCheckoutTotals();
};

document.getElementById('rioCheckoutHandoverMethod')?.addEventListener('change',event=>{
  const method=event.target.value;
  const next=document.getElementById('accommodationType');
  if(next)next.value=method;
  if(method==='Pickup from owner'){
    // Clear stale delivery-only fields so a pickup cannot be priced as delivery.
    for(const id of ['hotelName','deliveryAddress','roomNumber']){
      const field=document.getElementById(id);
      if(field)field.value='';
    }
  }
  refreshCheckoutTotals();
});
function refreshLithuaniaHandoverFields(){
  const pickup=/pickup/i.test(document.getElementById('accommodationType')?.value||'');
  const address=document.getElementById('deliveryAddress');
  const field=document.getElementById('rioDeliveryAddressField');
  if(field)field.hidden=pickup;
  if(address){
    address.required=!pickup;
    address.setCustomValidity('');
    if(pickup)address.value='';
  }
}
document.getElementById('rioCheckoutHandoverMethod')?.addEventListener('change',refreshLithuaniaHandoverFields);
document.getElementById('accommodationType')?.addEventListener('change',event=>{
  const choice=document.getElementById('rioCheckoutHandoverMethod');
  const isPickup=/pickup/i.test(String(event.target.value||''));
  if(choice)choice.value=isPickup?'Pickup from owner':'Delivery to my address';
  refreshLithuaniaHandoverFields();
  refreshCheckoutTotals();
});

['deliveryArea','hotelName','rentalStart','rentalEnd'].forEach(id=>{
  document.getElementById(id)?.addEventListener('input',refreshCheckoutTotals);
  document.getElementById(id)?.addEventListener('change',refreshCheckoutTotals);
});

// Re-render review using calculated delivery.
renderReview = function(){
  const price=refreshCheckoutTotals();
  const names = cart.map(i=>i.name).join(', ') || activeCheckoutListing?.title || 'Rental item';
  const html = `
    <h3>${names}</h3>
    <div class="review-row"><span>Rental period</span><b>${document.getElementById('rentalStart').value || '—'} → ${document.getElementById('rentalEnd').value || '—'}</b></div>
    <div class="review-row"><span>Rental start time (supplier local)</span><b>${escapeHtml(document.getElementById('rentalStartTime')?.value||'—')}</b></div>
    <div class="review-row"><span>Delivery</span><b>${document.getElementById('hotelName').value || '—'}, ${document.getElementById('deliveryArea').value || '—'}</b></div>
    <div class="review-row"><span>Delivery window</span><b>${activeCheckoutListing?.deliveryWindow || document.getElementById('deliveryWindow').value || '—'}</b></div>
    <div class="review-row"><span>Rental</span><b>${money(price.rental)}</b></div>
    <div class="review-row"><span>Delivery</span><b>${price.deliveryRule.eligible ? money(price.delivery) : 'Not available'}</b></div>
    <div class="review-row total"><span>Total</span><b>${money(price.total)}</b></div>
    <div class="review-row"><span>Cancellation policy</span><b>${escapeHtml(cancellationPolicyText((activeCheckoutListing || inferCheckoutListing())?.cancellationPolicy || 'full-before-start'))}</b></div>`;
  document.getElementById('reviewCard').innerHTML=html;
};

// Prevent checkout progression/payment when delivery is not eligible.
document.querySelectorAll('.next-step').forEach(btn=>{
  btn.addEventListener('click',(e)=>{
    const next=Number(btn.dataset.next);
    if(bookingStep===1 || bookingStep===2){
      const pricing=refreshCheckoutTotals();
      if(!pricing.deliveryRule.eligible){
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
  }, true);
});

bookingForm.addEventListener('submit',(e)=>{
  const pricing=refreshCheckoutTotals();
  if(!pricing.deliveryRule.eligible){
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}, true);


// --- V16: show delivery + estimated total directly in search/listing cards ---
function getCurrentSearchContext(){
  const trip=getTripContext();
  if(trip){
    return {
      mode:'trip',
      country:trip.country||'',
      city:trip.city||'',
      accommodation:trip.accommodation||'',
      qty:Number(trip.qty||1),
      from:trip.from||'',
      to:trip.to||''
    };
  }

  return {
    mode:'local',
    country:document.getElementById('countrySelect')?.value||'',
    city:document.getElementById('citySelect')?.value||'',
    accommodation:'',
    qty:Number(document.getElementById('quantitySearch')?.value||1),
    from:document.getElementById('fromDate')?.value||'',
    to:document.getElementById('toDate')?.value||''
  };
}

function rentalDays(from,to){
  if(!from || !to) return 1;
  const a=new Date(from+'T00:00:00');
  const b=new Date(to+'T00:00:00');
  const diff=Math.round((b-a)/86400000);
  return Math.max(1,diff);
}

function calculateListingPreview(listing, ctx){
  const days=rentalDays(ctx.from,ctx.to);
  const qty=Math.max(1,Number(ctx.qty||1));

  let rental=0;
  if(listing.priceWeek && days>=7){
    const fullWeeks=Math.floor(days/7);
    const extraDays=days%7;
    rental=(fullWeeks*Number(listing.priceWeek||0) + extraDays*Number(listing.priceDay||0))*qty;
  }else{
    rental=Number(listing.priceDay||0)*days*qty;
  }

  if(ctx.mode!=='trip'){
    return {
      eligible:true,
      rental,
      delivery:0,
      total:rental,
      note:`Estimated for ${days} day${days===1?'':'s'} × ${qty}`
    };
  }

  const serves=listingServesLocation(listing,ctx.city,ctx.accommodation);
  const minOrder=Number(listing.minOrder||0);

  if(!serves){
    return {
      eligible:false,
      rental,
      delivery:0,
      total:rental,
      note:`Delivery not available to ${ctx.city||'selected location'}`
    };
  }

  if(rental<minOrder){
    return {
      eligible:false,
      rental,
      delivery:Number(listing.hotelDeliveryFee||0),
      total:rental,
      note:`Minimum delivery order is €${minOrder.toFixed(2)}`
    };
  }

  const delivery=Number(listing.hotelDeliveryFee||0);
  return {
    eligible:true,
    rental,
    delivery,
    total:rental+delivery,
    note:`Delivery to ${ctx.accommodation||ctx.city}: ${listing.deliveryLeadTime||'same day'}`
  };
}
function localizePreviewNote(preview,ctx){
  const note=String(preview?.note||'');
  let m=note.match(/^Estimated for (\d+) days? × (\d+)$/);
  if(m) return uiText('Estimated for {days} day(s) × {qty}',{days:m[1],qty:m[2]});
  m=note.match(/^Delivery not available to (.+)$/);
  if(m) return uiText('Delivery not available to {location}',{location:m[1]});
  m=note.match(/^Minimum delivery order is €(.+)$/);
  if(m) return uiText('Minimum delivery order is €{amount}',{amount:m[1]});
  m=note.match(/^Delivery to (.+): (.+)$/);
  if(m) return uiText('Delivery to {location}: {leadTime}',{location:m[1],leadTime:uiText(m[2])});
  return note;
}


renderUniversalListings = function(items=loadUniversalListings()){
  const grid=document.getElementById('listingPreviewGrid');
  if(!grid) return;

  const ctx=getCurrentSearchContext();

  grid.innerHTML=items.map(l=>{
    const hotelDelivery = l.accommodationDelivery==='yes' || l.accommodationDelivery===true;
    const zones = normalizeDeliveryZones(l.deliveryZones);
    const preview=calculateListingPreview(l,ctx);

    return `
      <div class="listing-card">
        <small>${escapeHtml(rioTraderDisclosureText(l).title)} · ${escapeHtml(l.city||'')}</small>
        <h4>${l.title}</h4>
        <p>${l.description||'Local rental listing'}</p>

        <div class="listing-meta">
          <div><span>Available</span><b>${l.quantity}</b></div>
          <div><span>Per day</span><b>€${Number(l.priceDay||0).toFixed(2)}</b></div>
          <div><span>Per week</span><b>${l.priceWeek?`€${Number(l.priceWeek).toFixed(2)}`:'—'}</b></div>
          <div><span>Deposit</span><b>${l.deposit?`€${Number(l.deposit).toFixed(0)}`:'—'}</b></div>
          <div><span>Delivery</span><b>${l.delivery}</b></div>
        </div>

        ${hotelDelivery ? `
          <div class="delivery-info-box">
            <b>Hotel / apartment delivery</b>
            <div class="delivery-info-grid">
              <div><span>Zones</span><strong>${zones.length?zones.join(', '):l.city}</strong></div>
              <div><span>Delivery fee</span><strong>€${Number(l.hotelDeliveryFee||0).toFixed(2)}</strong></div>
              <div><span>Minimum order</span><strong>€${Number(l.minOrder||0).toFixed(2)}</strong></div>
              <div><span>Lead time</span><strong>${l.deliveryLeadTime||'Same day'}</strong></div>
              <div><span>Window</span><strong>${l.deliveryWindow||'08:00–20:00'}</strong></div>
            </div>
          </div>` : ''}

        <div class="price-preview-box">
          <div class="price-preview-row"><span>Rental estimate</span><b>€${preview.rental.toFixed(2)}</b></div>
          <div class="price-preview-row"><span>Delivery</span><b>${ctx.mode==='trip' ? (preview.eligible ? `€${preview.delivery.toFixed(2)}` : 'Not available') : 'Calculated at checkout'}</b></div>
          <div class="price-preview-row total"><span>Estimated total</span><b>€${preview.total.toFixed(2)}</b></div>
          <div class="price-preview-note ${preview.eligible?'ok':'error'}">${preview.note}</div>
        </div>
      </div>`;
  }).join('');
};

// Re-render after local/trip search values change.
['countrySelect','citySelect','keywordSearch','categorySelect','quantitySearch','fromDate','toDate',
 'tripCountrySelect','tripCitySelect','tripAccommodation','tripFromDate','tripToDate','tripQuantity',
 'tripKeywordSearch','tripCategorySelect'].forEach(id=>{
  document.getElementById(id)?.addEventListener('change',()=>renderUniversalListings());
  document.getElementById(id)?.addEventListener('input',()=>renderUniversalListings());
});

// After trip search, persist context first and then re-render to ensure delivery pricing is visible.
document.getElementById('tripSearchForm')?.addEventListener('submit',()=>{
  setTimeout(()=>renderUniversalListings(
    getFilteredWebhookEvents ? loadUniversalListings().filter(l=>{
      const trip=getTripContext();
      if(!trip) return true;
      if(l.country!==trip.country) return false;
      if(Number(l.quantity||0)<Number(trip.qty||1)) return false;
      if(trip.category && trip.category!=='all' && l.category!==trip.category) return false;
      if(trip.keyword && !(String(l.title)+' '+String(l.description||'')).toLowerCase().includes(String(trip.keyword).toLowerCase())) return false;
      return listingServesLocation(l,trip.city,trip.accommodation||'');
    }) : loadUniversalListings()
  ),80);
}, true);


// --- V17: accommodation address, room number and delivery instructions ---
function getDeliveryFormData(){
  return {
    accommodationName: document.getElementById('hotelName')?.value.trim() || '',
    address: document.getElementById('deliveryAddress')?.value.trim() || '',
    bookingName: document.getElementById('hotelBookingName')?.value.trim() || '',
    roomNumber: document.getElementById('roomNumber')?.value.trim() || '',
    instructions: document.getElementById('deliveryInstructions')?.value.trim() || ''
  };
}

renderReview = function(){
  const price=refreshCheckoutTotals();
  const names = cart.map(i=>i.name).join(', ') || activeCheckoutListing?.title || 'Rental item';
  const delivery=getDeliveryFormData();

  const html = `
    <h3>${names}</h3>
    <div class="review-row"><span>Rental period</span><b>${document.getElementById('rentalStart').value || '—'} → ${document.getElementById('rentalEnd').value || '—'}</b></div>
    <div class="review-row"><span>Hotel / apartment</span><b>${delivery.accommodationName || '—'}</b></div>
    <div class="review-row"><span>Address</span><b>${delivery.address || '—'}</b></div>
    <div class="review-row"><span>City / area</span><b>${document.getElementById('deliveryArea').value || '—'}</b></div>
    <div class="review-row"><span>Guest / booking name</span><b>${delivery.bookingName || '—'}</b></div>
    <div class="review-row"><span>Room / apartment</span><b>${delivery.roomNumber || 'Not provided'}</b></div>
    <div class="review-row"><span>Delivery window</span><b>${activeCheckoutListing?.deliveryWindow || document.getElementById('deliveryWindow').value || '—'}</b></div>
    ${delivery.instructions ? `<div class="delivery-instructions-preview"><b>Delivery instructions</b><br>${delivery.instructions}</div>` : ''}
    <div class="review-row"><span>Rental</span><b>${money(price.rental)}</b></div>
    <div class="review-row"><span>Delivery</span><b>${price.deliveryRule.eligible ? money(price.delivery) : 'Not available'}</b></div>
    <div class="review-row total"><span>Total</span><b>${money(price.total)}</b></div>`;
  document.getElementById('reviewCard').innerHTML=html;
};

// Require accommodation address for delivery bookings before advancing from delivery step.
document.querySelectorAll('.next-step').forEach(btn=>{
  btn.addEventListener('click',(e)=>{
    if(bookingStep===2){
      const addr=document.getElementById('deliveryAddress');
      const delivering=!/pickup/i.test(document.getElementById('accommodationType')?.value||'');
      if(delivering && addr && !addr.value.trim()){
        e.preventDefault();
        e.stopImmediatePropagation();
        addr.setCustomValidity('Nurodykite pristatymo adresą.');
        addr.reportValidity();
      }else if(addr){addr.setCustomValidity('');}
    }
  }, true);
});


// --- V242: Lithuania-first checkout review without hospitality terminology. ---
renderReview = function(){
  const price=refreshCheckoutTotals();
  const rentalName=cart.map(i=>i.name).join(', ')||activeCheckoutListing?.title||'Nuomojamas daiktas';
  const delivery=getDeliveryFormData();
  const isPickup=/pickup/i.test(document.getElementById('accommodationType')?.value||'');
  const city=document.getElementById('deliveryArea')?.value||'';
  const info=delivery.instructions||'Nenurodyta';
  const [payableLabel,combinedLabel]=checkoutTotalsLabels();
  document.getElementById('reviewCard').innerHTML=`
    <h3>${escapeHtml(rentalName)}</h3>
    <div class="review-row"><span>Nuomos laikotarpis</span><b>${escapeHtml(document.getElementById('rentalStart').value||'—')} → ${escapeHtml(document.getElementById('rentalEnd').value||'—')}</b></div>
    <div class="review-row"><span>Perdavimo būdas</span><b>${isPickup?'Atsiimsiu iš nuomotojo':'Pristatymas mano adresu'}</b></div>
    <div class="review-row"><span>Miestas</span><b>${escapeHtml(city||'—')}</b></div>
    ${isPickup?'':`<div class="review-row"><span>Pristatymo adresas</span><b>${escapeHtml(delivery.address||'—')}</b></div>`}
    <div class="delivery-summary-instructions"><span>Papildoma informacija nuomotojui</span><b>${escapeHtml(info)}</b></div>
    <div class="review-row"><span>Nuoma</span><b>${money(price.rental)}</b></div>
    <div class="review-row"><span>Pristatymas</span><b>${price.deliveryRule.eligible?money(price.delivery):'Negalimas'}</b></div>
    <div class="review-row total"><span>${escapeHtml(price.securityDeposit>0?payableLabel:bookingLabel('Total'))}</span><b>${money(price.total)}</b></div>
    ${price.securityDeposit>0?`<div class="review-row"><span>${escapeHtml(window.rioSelfServiceText('hold'))}</span><b>${money(price.securityDeposit)}</b></div>
    <div class="review-row total"><span>${escapeHtml(combinedLabel)}</span><b>${money(price.total+price.securityDeposit)}</b></div>`:''}`;
};

// --- V19: supplier booking detail view with delivery information ---
// Booking delivery details are always read from the live booking record.

function closeSupplierOrder(){
  const modal=document.getElementById('supplierOrderModal');
  if(!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden','true');
}

function openSupplierOrder(bookingId){
  const booking=demoBookings.find(b=>b.id===Number(bookingId));
  if(!booking) return;

  document.getElementById('supplierOrderTitle').textContent=`${booking.product} · ${booking.guest}`;
  document.getElementById('supplierOrderSummary').innerHTML=`
    <div class="supplier-order-card">
      <h3>Booking</h3>
      <div class="supplier-order-grid">
        <div><span>Guest</span><b>${booking.guest}</b></div>
        <div><span>Status</span><b>${booking.status}</b></div>
        <div><span>Rental dates</span><b>${booking.dates}</b></div>
        <div><span>Order value</span><b>€${booking.value}</b></div>
      </div>
    </div>

    <div class="supplier-order-card">
      <h3>Delivery details</h3>
      <div class="supplier-order-grid">
        <div><span>Hotel / apartment</span><b>${booking.accommodationName||'—'}</b></div>
        <div><span>Delivery area</span><b>${booking.delivery||'—'}</b></div>
        <div><span>Address</span><b>${booking.deliveryAddress||'—'}</b></div>
        <div><span>Room / apartment number</span><b>${booking.roomNumber||'Not provided'}</b></div>
        <div><span>Contact person</span><b>${booking.contactPerson||booking.guest||'—'}</b></div>
        <div class="supplier-order-instructions"><span>Delivery instructions</span><b>${booking.deliveryInstructions||'No special instructions'}</b></div>
      </div>
    </div>`;

  const actions=document.getElementById('supplierOrderActions');

  if(booking.status==='pending'){
    actions.innerHTML=`
      <button class="mini-action decline" data-order-action="declined" data-order-id="${booking.id}">Decline</button>
      <button class="mini-action accept" data-order-action="confirmed" data-order-id="${booking.id}">Accept booking</button>`;
  }else{
    actions.innerHTML=`<button class="secondary" id="closeOrderActionBtn">Close</button>`;
  }

  document.querySelectorAll('[data-order-action]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      booking.status=btn.dataset.orderAction;
      renderBookings();
      updateKPIs();
      openSupplierOrder(booking.id);
    });
  });

  document.getElementById('closeOrderActionBtn')?.addEventListener('click',closeSupplierOrder);

  const modal=document.getElementById('supplierOrderModal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden','false');
}

document.getElementById('closeSupplierOrderModal')?.addEventListener('click',closeSupplierOrder);

// Override dashboard booking table to include detailed order view.
renderBookings = function(){
  const filter = document.getElementById('bookingFilter').value;
  const rows = demoBookings
    .filter(b=>filter==='all'||b.status===filter)
    .map(b=>{
      const actions = b.status==='pending'
        ? `<div class="action-row">
             <button class="view-order-btn" data-view-order="${b.id}">View</button>
             <button class="mini-action accept" data-id="${b.id}" data-action="confirmed">Accept</button>
             <button class="mini-action decline" data-id="${b.id}" data-action="declined">Decline</button>
           </div>`
        : `<div class="action-row">
             <button class="view-order-btn" data-view-order="${b.id}">View</button>
             <button class="mini-action" data-id="${b.id}" data-action="pending">Reset</button>
           </div>`;

      return `<tr>
        <td><b>${b.guest}</b></td>
        <td>${b.product}</td>
        <td>${b.dates}</td>
        <td>${b.delivery}</td>
        <td><b>€${b.value}</b></td>
        <td><span class="status ${b.status}">${b.status}</span></td>
        <td>${actions}</td>
      </tr>`;
    }).join('');

  document.getElementById('bookingTableBody').innerHTML =
    rows || `<tr><td colspan="7">No bookings in this view.</td></tr>`;

  document.querySelectorAll('.mini-action[data-id]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const booking = demoBookings.find(b=>b.id===Number(btn.dataset.id));
      booking.status = btn.dataset.action;
      renderBookings();
      updateKPIs();
    });
  });

  document.querySelectorAll('[data-view-order]').forEach(btn=>{
    btn.addEventListener('click',()=>openSupplierOrder(btn.dataset.viewOrder));
  });
};

renderBookings();


// --- V20: delivery-focused supplier booking list ---
function extractDeliveryDate(booking){
  if(booking.deliveryDate) return booking.deliveryDate;
  if(booking.dates){
    const parts=String(booking.dates).split('–');
    return parts[0]?.trim() || booking.dates;
  }
  return '—';
}

renderBookings = function(){
  const filter = document.getElementById('bookingFilter').value;

  const rows = demoBookings
    .filter(b=>filter==='all'||b.status===filter)
    .map(b=>{
      const actions = b.status==='pending'
        ? `<div class="action-row">
             <button class="view-order-btn" data-view-order="${b.id}">View</button>
             <button class="mini-action accept" data-id="${b.id}" data-action="confirmed">Accept</button>
             <button class="mini-action decline" data-id="${b.id}" data-action="declined">Decline</button>
           </div>`
        : `<div class="action-row">
             <button class="view-order-btn" data-view-order="${b.id}">View</button>
             <button class="mini-action" data-id="${b.id}" data-action="pending">Reset</button>
           </div>`;

      return `<tr>
        <td><b>${b.guest}</b></td>
        <td>${b.product}</td>
        <td class="hotel-cell">
          <b>${b.accommodationName||'—'}</b>
          <small>${b.deliveryAddress||''}</small>
        </td>
        <td>${b.delivery||'—'}</td>
        <td class="date-cell">${extractDeliveryDate(b)}</td>
        <td class="contact-cell">${b.contactPerson||b.guest||'—'}</td>
        <td><span class="status ${b.status}">${b.status}</span></td>
        <td>${actions}</td>
      </tr>`;
    }).join('');

  document.getElementById('bookingTableBody').innerHTML =
    rows || `<tr><td colspan="8">No bookings in this view.</td></tr>`;

  document.querySelectorAll('.mini-action[data-id]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const booking = demoBookings.find(b=>b.id===Number(btn.dataset.id));
      booking.status = btn.dataset.action;
      renderBookings();
      updateKPIs();
    });
  });

  document.querySelectorAll('[data-view-order]').forEach(btn=>{
    btn.addEventListener('click',()=>openSupplierOrder(btn.dataset.viewOrder));
  });
};

renderBookings();


// --- V21: supplier booking filters by status, city and delivery date ---
function normalizeBookingDate(value){
  if(!value) return '';
  const raw=String(value).trim();

  // Already ISO-like.
  if(/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  // Demo values such as "22 Oct" are interpreted in 2026 for MVP display data.
  const m=raw.match(/^(\d{1,2})\s+([A-Za-z]{3})$/);
  if(m){
    const months={Jan:'01',Feb:'02',Mar:'03',Apr:'04',May:'05',Jun:'06',Jul:'07',Aug:'08',Sep:'09',Oct:'10',Nov:'11',Dec:'12'};
    const month=months[m[2]];
    if(month) return `2026-${month}-${String(m[1]).padStart(2,'0')}`;
  }
  return '';
}

populateBookingCityFilter = function(){
  const select=document.getElementById('bookingCityFilter');
  if(!select) return;
  const current=select.value||'all';
  const cities=[...new Set(demoBookings.map(b=>b.delivery).filter(Boolean))].sort();
  select.innerHTML=`<option value="all">${escapeHtml(uiText('All cities'))}</option>`+
    cities.map(c=>`<option value="${c}">${c}</option>`).join('');
  if(cities.includes(current)) select.value=current;
}

function getFilteredBookings(){
  const status=document.getElementById('bookingFilter')?.value||'all';
  const city=document.getElementById('bookingCityFilter')?.value||'all';
  const date=document.getElementById('bookingDateFilter')?.value||'';

  return demoBookings.filter(b=>{
    if(status!=='all' && b.status!==status) return false;
    if(city!=='all' && b.delivery!==city) return false;
    if(date){
      const bookingDate=normalizeBookingDate(extractDeliveryDate(b));
      if(bookingDate!==date) return false;
    }
    return true;
  });
}

renderBookings = function(){
  populateBookingCityFilter();
  const filtered=getFilteredBookings();

  const rows = filtered.map(b=>{
    const actions = b.status==='pending'
      ? `<div class="action-row">
           <button class="view-order-btn" data-view-order="${b.id}">View</button>
           <button class="mini-action accept" data-id="${b.id}" data-action="confirmed">Accept</button>
           <button class="mini-action decline" data-id="${b.id}" data-action="declined">Decline</button>
         </div>`
      : `<div class="action-row">
           <button class="view-order-btn" data-view-order="${b.id}">View</button>
           <button class="mini-action" data-id="${b.id}" data-action="pending">Reset</button>
         </div>`;

    return `<tr>
      <td><b>${b.guest}</b></td>
      <td>${b.product}</td>
      <td class="hotel-cell">
        <b>${b.accommodationName||'—'}</b>
        <small>${b.deliveryAddress||''}</small>
      </td>
      <td>${b.delivery||'—'}</td>
      <td class="date-cell">${extractDeliveryDate(b)}</td>
      <td class="contact-cell">${b.contactPerson||b.guest||'—'}</td>
      <td><span class="status ${b.status}">${b.status}</span></td>
      <td>${actions}</td>
    </tr>`;
  }).join('');

  document.getElementById('bookingTableBody').innerHTML =
    rows || `<tr><td colspan="8">No bookings match the selected filters.</td></tr>`;

  const summary=document.getElementById('bookingFilterSummary');
  if(summary){
    summary.textContent=`Showing ${filtered.length} of ${demoBookings.length} bookings`;
  }

  document.querySelectorAll('.mini-action[data-id]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const booking = demoBookings.find(b=>b.id===Number(btn.dataset.id));
      booking.status = btn.dataset.action;
      renderBookings();
      updateKPIs();
    });
  });

  document.querySelectorAll('[data-view-order]').forEach(btn=>{
    btn.addEventListener('click',()=>openSupplierOrder(btn.dataset.viewOrder));
  });
};

['bookingFilter','bookingCityFilter','bookingDateFilter'].forEach(id=>{
  document.getElementById(id)?.addEventListener('change',renderBookings);
});

document.getElementById('clearBookingFiltersBtn')?.addEventListener('click',()=>{
  document.getElementById('bookingFilter').value='all';
  document.getElementById('bookingCityFilter').value='all';
  document.getElementById('bookingDateFilter').value='';
  renderBookings();
});

renderBookings();


// --- V22: persist supplier booking filters across order view / return ---
const BOOKING_FILTERS_KEY = 'rentinorbit_supplier_booking_filters';

function saveBookingFilters(){
  const state = {
    status: document.getElementById('bookingFilter')?.value || 'all',
    city: document.getElementById('bookingCityFilter')?.value || 'all',
    date: document.getElementById('bookingDateFilter')?.value || ''
  };
  localStorage.setItem(BOOKING_FILTERS_KEY, JSON.stringify(state));
}

function loadBookingFilters(){
  let state = null;
  try{
    state = JSON.parse(localStorage.getItem(BOOKING_FILTERS_KEY) || 'null');
  }catch{}

  if(!state) return;

  const statusEl = document.getElementById('bookingFilter');
  const cityEl = document.getElementById('bookingCityFilter');
  const dateEl = document.getElementById('bookingDateFilter');

  if(statusEl) statusEl.value = state.status || 'all';

  // Populate city options first, then restore saved city if still valid.
  populateBookingCityFilter();
  if(cityEl){
    const valid = [...cityEl.options].some(o=>o.value===state.city);
    cityEl.value = valid ? state.city : 'all';
  }

  if(dateEl) dateEl.value = state.date || '';
}

['bookingFilter','bookingCityFilter','bookingDateFilter'].forEach(id=>{
  document.getElementById(id)?.addEventListener('change',()=>{
    saveBookingFilters();
    renderBookings();
  });
});

document.getElementById('clearBookingFiltersBtn')?.addEventListener('click',()=>{
  localStorage.removeItem(BOOKING_FILTERS_KEY);
  document.getElementById('bookingFilter').value='all';
  document.getElementById('bookingCityFilter').value='all';
  document.getElementById('bookingDateFilter').value='';
  renderBookings();
}, true);

// Preserve scroll position before opening an order.
const BOOKING_SCROLL_KEY = 'rentinorbit_supplier_booking_scroll';
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-view-order]');
  if(btn){
    sessionStorage.setItem(BOOKING_SCROLL_KEY, String(window.scrollY));
    saveBookingFilters();
  }
});

// When order view closes, restore the same filtered list and approximate scroll position.
const originalCloseSupplierOrder = closeSupplierOrder;
closeSupplierOrder = function(){
  originalCloseSupplierOrder();
  loadBookingFilters();
  renderBookings();

  const savedScroll = Number(sessionStorage.getItem(BOOKING_SCROLL_KEY) || 0);
  if(savedScroll){
    setTimeout(()=>window.scrollTo({top:savedScroll,behavior:'smooth'}),50);
  }
};

// Initial restore after all booking controls are available.
loadBookingFilters();
renderBookings();


// --- V23: supplier-scoped booking filter persistence ---
function supplierFilterStorageKey(){
  const s = currentSupplier?.();
  const identity = s?.email || s?.businessName || 'anonymous';
  return `rentinorbit_supplier_booking_filters:${identity}`;
}

function supplierScrollStorageKey(){
  const s = currentSupplier?.();
  const identity = s?.email || s?.businessName || 'anonymous';
  return `rentinorbit_supplier_booking_scroll:${identity}`;
}

saveBookingFilters = function(){
  const state = {
    status: document.getElementById('bookingFilter')?.value || 'all',
    city: document.getElementById('bookingCityFilter')?.value || 'all',
    date: document.getElementById('bookingDateFilter')?.value || ''
  };
  localStorage.setItem(supplierFilterStorageKey(), JSON.stringify(state));
};

loadBookingFilters = function(){
  let state = null;
  try{
    state = JSON.parse(localStorage.getItem(supplierFilterStorageKey()) || 'null');
  }catch{}

  const statusEl = document.getElementById('bookingFilter');
  const cityEl = document.getElementById('bookingCityFilter');
  const dateEl = document.getElementById('bookingDateFilter');

  if(!state){
    if(statusEl) statusEl.value='all';
    populateBookingCityFilter();
    if(cityEl) cityEl.value='all';
    if(dateEl) dateEl.value='';
    return;
  }

  if(statusEl) statusEl.value = state.status || 'all';

  populateBookingCityFilter();
  if(cityEl){
    const valid = [...cityEl.options].some(o=>o.value===state.city);
    cityEl.value = valid ? state.city : 'all';
  }

  if(dateEl) dateEl.value = state.date || '';
};

document.getElementById('clearBookingFiltersBtn')?.addEventListener('click',()=>{
  localStorage.removeItem(supplierFilterStorageKey());
  document.getElementById('bookingFilter').value='all';
  document.getElementById('bookingCityFilter').value='all';
  document.getElementById('bookingDateFilter').value='';
  renderBookings();
}, true);

document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-view-order]');
  if(btn){
    sessionStorage.setItem(supplierScrollStorageKey(), String(window.scrollY));
    saveBookingFilters();
  }
});

const v23OriginalCloseSupplierOrder = closeSupplierOrder;
closeSupplierOrder = function(){
  v23OriginalCloseSupplierOrder();
  loadBookingFilters();
  renderBookings();

  const savedScroll = Number(sessionStorage.getItem(supplierScrollStorageKey()) || 0);
  if(savedScroll){
    setTimeout(()=>window.scrollTo({top:savedScroll,behavior:'smooth'}),50);
  }
};

// Restore the correct supplier's state after login/logout/account switch.
const v23OriginalRefreshAuthUI = refreshAuthUI;
refreshAuthUI = function(){
  v23OriginalRefreshAuthUI();
  if(currentSupplier?.()){
    setTimeout(()=>{
      loadBookingFilters();
      renderBookings();
    },0);
  }
};

loadBookingFilters();
renderBookings();


// --- V24: real quantity-aware availability + anti-double-booking ---
let activeAvailabilityListing = null;

async function syncListingsToServer(){
  const user=currentServerUser;
  if(!user || !['supplier','admin'].includes(user.role)) return;
  try{
    const listings=loadUniversalListings().filter(l=>{
      if(user.role==='admin') return true;
      return String(l.ownerEmail||'').toLowerCase()===String(user.email||'').toLowerCase();
    });
    if(!listings.length) return;
    await apiJson('/api/rentals/listings/sync',{
      method:'POST',
      body:JSON.stringify({listings})
    });
  }catch(err){
    console.warn('Listing sync failed', err);
  }
}

async function fetchAvailability(listingId,startDate,endDate,quantity=1){
  return apiJson(`/api/rentals/availability?listingId=${encodeURIComponent(listingId)}&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}&quantity=${encodeURIComponent(quantity)}`);
}

async function createRealBooking(listingId,startDate,endDate,quantity=1,details={}){
  await rioRefreshCheckoutTraderDisclosure();
  const ack=document.getElementById('rioCheckoutTraderAck');
  if(!ack?.checked||ack.disabled||rioCheckoutDisclosureListing!==String(listingId))
   throw new Error('Susipažinkite su nuomotojo statusu ir vartotojų teisėmis prieš pateikdami rezervaciją.');
  const payload={...details,listingId,startDate,endDate,quantity,status:'pending'};
  if(/pickup|atsiim|atsiėm/i.test(document.getElementById('accommodationType')?.value||'')){
    Object.assign(payload,{deliveryCity:'',deliveryAddress:'',accommodationName:'',roomNumber:'',deliveryInstructions:''});
  }
  return apiJson('/api/rentals/bookings',bookingRequestOptions(payload));
}

function availabilityClass(day){
  return window.rentinorbitAvailabilityClass?.(day)||'free';
}

let availabilityRequestSequence=0;
function listingBookingActionAllowed(listingId,disclosure){
  return disclosure?.listingId===String(listingId)&&disclosure.bookingActionAvailable===true
    &&!document.body.classList.contains('catalog-only')&&!document.body.classList.contains('listing-intake-only');
}
async function openAvailabilityCalendar(listingId){
  const request=++availabilityRequestSequence;
  if(document.body.classList.contains('catalog-only')||document.body.classList.contains('listing-intake-only'))return;
  const disclosure=await apiJson('/api/listings/'+encodeURIComponent(listingId)+'/trader-disclosure').catch(()=>null);
  if(request!==availabilityRequestSequence)return;
  if(!listingBookingActionAllowed(listingId,disclosure))return openListingDetail(listingId);
  return window.rentinorbitOpenAvailabilityV145?.(listingId);
}

async function renderAvailabilityCalendar(){
  return window.rentinorbitRenderAvailabilityCalendar?.();
}

document.getElementById('refreshAvailabilityBtn')?.addEventListener('click',renderAvailabilityCalendar);
document.getElementById('closeAvailabilityModal')?.addEventListener('click',()=>{
  document.getElementById('availabilityModal').classList.remove('open');
});

const v24PreviousRenderListings = renderUniversalListings;
renderUniversalListings = function(items=loadUniversalListings()){
  v24PreviousRenderListings(items);
  const cards=[...document.querySelectorAll('.listing-card')];
  cards.forEach((card,idx)=>{
    const listing=items[idx];
    if(!listing) return;
    const btn=document.createElement('button');
    btn.className='secondary availability-btn';
    btn.type='button';
    btn.textContent='View availability';
    btn.addEventListener('click',()=>openAvailabilityCalendar(listing.id));
    card.appendChild(btn);
  });
};

// availability check for cards based on current dates/quantity
async function refreshCardAvailability(){
  await syncListingsToServer();
  const ctx=getCurrentSearchContext();
  if(!ctx.from || !ctx.to) return;

  const cards=[...document.querySelectorAll('.listing-card')];
  const listings=loadUniversalListings();

  for(let i=0;i<cards.length;i++){
    const card=cards[i];
    const title=card.querySelector('h4')?.textContent;
    const listing=listings.find(l=>l.title===title);
    if(!listing) continue;

    try{
      const a=await fetchAvailability(listing.id,ctx.from,ctx.to,ctx.qty||1);
      let line=card.querySelector('.live-availability-line');
      if(!line){
        line=document.createElement('div');
        line.className='price-preview-note live-availability-line';
        const box=card.querySelector('.price-preview-box') || card;
        box.appendChild(line);
      }
      line.textContent=a.available
        ? `${a.remainingQuantity} of ${a.totalQuantity} available for selected dates`
        : `Unavailable: only ${a.remainingQuantity} left for selected dates`;
      line.classList.toggle('error',!a.available);
      line.classList.toggle('ok',a.available);
    }catch{}
  }
}

['fromDate','toDate','quantitySearch','tripFromDate','tripToDate','tripQuantity'].forEach(id=>{
  document.getElementById(id)?.addEventListener('change',()=>setTimeout(refreshCardAvailability,50));
});

// Replace prototype final booking with atomic server booking when listing/date context exists.
bookingForm.addEventListener('submit',async(e)=>{
  e.preventDefault();
  e.stopImmediatePropagation();

  const pricing=refreshCheckoutTotals();
  if(!pricing.deliveryRule.eligible) return;

  const listing=activeCheckoutListing || inferCheckoutListing();
  const startDate=document.getElementById('rentalStart').value;
  const endDate=document.getElementById('rentalEnd').value;
  const trip=getTripContext();
  const quantity=Number(trip?.qty || 1);

  if(!listing || !startDate || !endDate){
    return;
  }

  const payBtn=document.getElementById('payBtn');
  const oldText=payBtn.textContent;
  payBtn.disabled=true;
  payBtn.textContent='Checking availability…';

  try{
    await syncListingsToServer();
    const result=await createRealBooking(listing.id,startDate,endDate,quantity);

    const code=result.booking?.bookingId || ('RB-'+Date.now());
    document.getElementById('bookingCode').textContent=code;
    renderReview();
    document.getElementById('successSummary').innerHTML=document.getElementById('reviewCard').innerHTML +
      `<div class="review-row"><span>Remaining quantity after booking</span><b>${result.availabilityAfter?.remainingQuantity ?? '—'}</b></div>`;
    bookingForm.style.display='none';
    successPanel.classList.add('show');
    cart=[];
    renderCart();
    await refreshCardAvailability();
  }catch(err){
    const note=document.getElementById('deliveryRuleNote');
    if(note){
      note.textContent=err.message || 'Selected quantity is no longer available.';
      note.className='delivery-rule-note error';
    }
  }finally{
    payBtn.disabled=false;
    payBtn.textContent=oldText;
  }
}, true);

syncListingsToServer().then(()=>refreshCardAvailability());


// --- V25: supplier inventory calendar + cancellation / return lifecycle ---

function supplierOwnedListings(){
  const supplier=currentSupplier?.();
  const email=supplier?.email || '';
  const all=loadUniversalListings();
  return all.filter(l=>email && String(l.ownerEmail||'').toLowerCase()===String(email).toLowerCase());
}

function initSupplierCalendarDates(){
  const fromEl=document.getElementById('supplierCalendarFrom');
  const toEl=document.getElementById('supplierCalendarTo');
  if(!fromEl||!toEl) return;
  // Date inputs represent local calendar days, not UTC instants.
  const localDay=(date)=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  if(!fromEl.value)fromEl.value=localDay(new Date());
  if(!toEl.value){
    const parts=fromEl.value.split('-').map(Number);
    const start=parts.length===3&&parts.every(Number.isInteger)
      ? new Date(parts[0],parts[1]-1,parts[2])
      : new Date();
    toEl.value=localDay(new Date(start.getFullYear(),start.getMonth(),start.getDate()+28));
  }
}

function populateSupplierCalendarListings(){
  const select=document.getElementById('supplierCalendarListing');
  if(!select) return;
  const current=select.value;
  const listings=supplierOwnedListings();
  select.innerHTML=listings.map(l=>`<option value="${escapeHtml(l.id)}">${escapeHtml(l.title)} · ${Number(l.quantity||0)} total</option>`).join('');
  if(listings.some(l=>String(l.id)===String(current))) select.value=current;
}

const SUPPLIER_CALENDAR_COPY={
  lt:{loading:'Įkeliamas kalendorius…',booked:'Rezervuota',free:'Laisva',total:'Iš viso vienetų',min:'Mažiausiai laisvų per laikotarpį',empty:'Šiam laikotarpiui datų nėra.',noListings:'Pasirinkite skelbimą.',invalid:'Pasirinkite tinkamą datų intervalą.',week:['Pr','An','Tr','Kt','Pn','Št','Sk'],end:'Nuomos pabaigos diena yra grąžinimo data ir paprastai nelaikoma užimta.'},
  en:{loading:'Loading calendar…',booked:'Booked',free:'Available',total:'Total units',min:'Lowest availability in period',empty:'No dates in selected period.',noListings:'Select a listing.',invalid:'Select a valid date range.',week:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],end:'The rental end date is the return date and is normally not counted as occupied.'},
  es:{loading:'Cargando calendario…',booked:'Reservado',free:'Disponible',total:'Unidades totales',min:'Mínimo disponible',empty:'No hay fechas.',noListings:'Selecciona un anuncio.',invalid:'Elige un intervalo válido.',week:['Lu','Ma','Mi','Ju','Vi','Sá','Do'],end:'La fecha final de alquiler corresponde a la devolución.'},
  de:{loading:'Kalender wird geladen…',booked:'Gebucht',free:'Verfügbar',total:'Gesamtbestand',min:'Mindestens verfügbar',empty:'Keine Tage im Zeitraum.',noListings:'Inserat auswählen.',invalid:'Gültigen Zeitraum wählen.',week:['Mo','Di','Mi','Do','Fr','Sa','So'],end:'Das Mietende ist der Rückgabetag und gilt normalerweise nicht als belegt.'},
  ru:{loading:'Загрузка календаря…',booked:'Занято',free:'Свободно',total:'Всего единиц',min:'Минимум свободных',empty:'Нет дат.',noListings:'Выберите объявление.',invalid:'Выберите верные даты.',week:['Пн','Вт','Ср','Чт','Пт','Сб','Вс'],end:'Дата окончания аренды — день возврата и обычно не считается занятой.'}
};
const SUPPLIER_DATE_BLOCK_COPY={
  lt:{block:'Blokuoti',unblock:'Atblokuoti',blocked:'Užblokuota',failed:'Nepavyko pakeisti datos.'},
  en:{block:'Block',unblock:'Unblock',blocked:'Blocked',failed:'Could not update the date.'},
  es:{block:'Bloquear',unblock:'Desbloquear',blocked:'Bloqueado',failed:'No se pudo actualizar la fecha.'},
  de:{block:'Sperren',unblock:'Freigeben',blocked:'Gesperrt',failed:'Das Datum konnte nicht geändert werden.'},
  ru:{block:'Заблокировать',unblock:'Разблокировать',blocked:'Заблокировано',failed:'Не удалось изменить дату.'}
};
let supplierCalendarRequestSequence=0;
async function renderSupplierAvailability(){
  const grid=document.getElementById('supplierCalendarGrid');
  const summary=document.getElementById('supplierCalendarSummary');
  const listingId=document.getElementById('supplierCalendarListing')?.value;
  const from=document.getElementById('supplierCalendarFrom')?.value;
  const to=document.getElementById('supplierCalendarTo')?.value;
  if(!grid||!summary)return;
  const language=window.RentInOrbitI18n?.getLanguage?.()||'lt';
  const locale={lt:'lt-LT',en:'en-GB',es:'es-ES',de:'de-DE',ru:'ru-RU'}[language]||'lt-LT';
  const c=SUPPLIER_CALENDAR_COPY[language]||SUPPLIER_CALENDAR_COPY.lt;
  const controls=SUPPLIER_DATE_BLOCK_COPY[language]||SUPPLIER_DATE_BLOCK_COPY.lt;
  const request=++supplierCalendarRequestSequence;
  if(!listingId){grid.innerHTML='<p>'+escapeHtml(c.noListings)+'</p>';summary.textContent='';return;}
  const parseDay=value=>{const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?date:null;};
  const fromDay=/^\d{4}-\d{2}-\d{2}$/.test(from||'')?parseDay(from):null;
  const toDay=/^\d{4}-\d{2}-\d{2}$/.test(to||'')?parseDay(to):null;
  const todayLocal=new Date();
  const todayKey=[todayLocal.getFullYear(),String(todayLocal.getMonth()+1).padStart(2,'0'),String(todayLocal.getDate()).padStart(2,'0')].join('-');
  const span=fromDay&&toDay?(toDay-fromDay)/86400000:null;
  if(!fromDay||!toDay||span<1||span>93||from<todayKey){
    grid.innerHTML='<p>'+escapeHtml(c.invalid)+'</p>';summary.textContent='';return;
  }
  grid.innerHTML='<p class="supplier-calendar-loading">'+escapeHtml(c.loading)+'</p>';
  try{
    const data=await apiJson(`/api/rentals/calendar?listingId=${encodeURIComponent(listingId)}&fromDate=${encodeURIComponent(from)}&toDate=${encodeURIComponent(to)}`,{cache:'no-store'});
    if(request!==supplierCalendarRequestSequence)return;
    const days=Array.isArray(data.days)?data.days:[];
    if(!days.length){grid.innerHTML='<p>'+escapeHtml(c.empty)+'</p>';summary.textContent='';return;}
    const firstDate=new Date(days[0].date+'T12:00:00Z');
    const gap=(firstDate.getUTCDay()+6)%7;
    const weekday=c.week.map((name,i)=>`<div class="supplier-calendar-weekday" role="columnheader" data-day="${i}">${escapeHtml(name)}</div>`).join('');
    const spaces=Array.from({length:gap},()=>'<div class="supplier-calendar-spacer" aria-hidden="true"></div>').join('');
    const fmt=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:'UTC'});
    const cards=days.map(day=>{
      const date=new Date(day.date+'T12:00:00Z');
      const occupied=Number(day.bookedQuantity||0),remaining=Number(day.remainingQuantity||0),total=Number(day.totalQuantity||0);
      const cls=availabilityClass(day);
      const display=fmt.format(date);
      return `<div class="supplier-cal-day ${cls}" role="gridcell" aria-label="${escapeHtml(display)}: ${escapeHtml(c.booked)} ${occupied}; ${escapeHtml(c.free)} ${remaining}">
        <b>${escapeHtml(display)}</b>
        <span class="supplier-calendar-status">${occupied>0?escapeHtml(c.booked)+': '+occupied:escapeHtml(c.free)+': '+remaining}</span>
        <small>${day.blocked?escapeHtml(controls.blocked):escapeHtml(c.free)+': '+remaining+' / '+total}</small>
        <button type="button" class="secondary" data-calendar-block="${escapeHtml(day.date)}" data-block-next="${!day.blocked}">${escapeHtml(day.blocked?controls.unblock:controls.block)}</button>
      </div>`;
    }).join('');
    grid.innerHTML=weekday+spaces+cards;
    for(const button of grid.querySelectorAll('[data-calendar-block]')){
      button.addEventListener('click',async ()=>{
        button.disabled=true;
        try{
          await apiJson('/api/supplier/listings/'+encodeURIComponent(listingId)+'/calendar-block',{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({date:button.dataset.calendarBlock,blocked:button.dataset.blockNext==='true'})
          });
          if(request===supplierCalendarRequestSequence)await renderSupplierAvailability();
        }catch{
          if(request===supplierCalendarRequestSequence)summary.textContent=controls.failed;
          button.disabled=false;
        }
      });
    }
    const lowest=Math.min(...days.map(d=>Number(d.remainingQuantity||0)));
    const total=Number(days[0]?.totalQuantity||0);
    summary.textContent=`${c.total}: ${total} · ${c.min}: ${lowest}. ${c.end}`;
  }catch(err){
    if(request!==supplierCalendarRequestSequence)return;
    grid.innerHTML=`<p class="webhook-error">${escapeHtml(err.message||c.empty)}</p>`;
    summary.textContent='';
  }
}
document.addEventListener('rentinorbit:language-changed',()=>{
  const section=document.getElementById('supplierAvailabilitySection');
  if(section?.classList.contains('supplier-v178-external-visible'))renderSupplierAvailability();
});

function initSupplierAvailability(){
  initSupplierCalendarDates();
  populateSupplierCalendarListings();
  renderSupplierAvailability();
}

['supplierCalendarListing','supplierCalendarFrom','supplierCalendarTo'].forEach(id=>{
  document.getElementById(id)?.addEventListener('change',renderSupplierAvailability);
});
document.getElementById('refreshSupplierAvailabilityBtn')?.addEventListener('click',renderSupplierAvailability);

const backendBookingStatusRequests=new Map();
async function updateBackendBookingStatus(bookingId,status,reason=null){
  const key=`${bookingId}:${status}`;
  if(backendBookingStatusRequests.has(key)) return backendBookingStatusRequests.get(key);
  const request=(async()=>{
    let supplierRiskConsent;
    if(status==='confirmed'){
      await ensureSupplierAccountRisk();
      const url='/api/rentals/bookings/'+encodeURIComponent(bookingId)+'/supplier-risk-consent';
      const data=await apiJson(url);
      supplierRiskConsent=await new Promise(resolve=>{
        const dialog=document.createElement('dialog');
        dialog.style.cssText='width:min(540px,92vw);max-height:85vh;overflow:auto;padding:24px;border:1px solid #aaa;border-radius:12px;color:#172019;background:#fff';
        const form=document.createElement('form');
        const h=document.createElement('h2');h.textContent='Patvirtinti nuomos užklausą';form.append(h);
        const summary=document.createElement('p');summary.textContent=data.summary;form.append(summary);
        const boxes=data.statements.map(statement=>{
          const label=document.createElement('label');label.style.cssText='display:flex;align-items:flex-start;gap:10px;margin:16px 0';
          const box=document.createElement('input');box.type='checkbox';box.required=true;box.style.cssText='width:20px;height:20px;flex-shrink:0';
          label.append(box,document.createTextNode(statement));form.append(label);return box;
        });
        const note=document.createElement('p');note.textContent='Patvirtinimas nepanaikina privalomų platformos pareigų pagal įstatymus.';form.append(note);
        const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Atšaukti';cancel.className='secondary';
        const submit=document.createElement('button');submit.type='submit';submit.textContent='Patvirtinti rezervaciją';submit.className='primary';submit.disabled=true;
        boxes.forEach(b=>b.addEventListener('change',()=>{submit.disabled=!boxes.every(x=>x.checked)}));
        form.append(cancel,submit);dialog.append(form);document.body.append(dialog);
        let result=null;
        form.addEventListener('submit',e=>{e.preventDefault();if(!boxes.every(x=>x.checked))return;result={version:data.version,digest:data.digest,answers:boxes.map(x=>x.checked)};dialog.close()});
        cancel.addEventListener('click',()=>dialog.close());
        dialog.addEventListener('close',()=>{dialog.remove();resolve(result)},{once:true});
        dialog.showModal();
      });
      if(!supplierRiskConsent)throw Error('Rezervacija nepatvirtinta.');
    }
    return apiJson(`/api/rentals/bookings/${encodeURIComponent(bookingId)}/status`,{
      method:'POST',body:JSON.stringify({status,reason,supplierRiskConsent})
    });
  })().finally(()=>backendBookingStatusRequests.delete(key));
  backendBookingStatusRequests.set(key,request);
  return request;
}

function lifecycleButtonsFor(booking){
  const id=booking.bookingId;
  if(!id) return '';

  if(booking.status==='pending'){
    return `<button class="mini-action accept backend-status-action" data-booking-id="${id}" data-status="confirmed">${escapeHtml(uiText('Confirm'))}</button>
            <button class="mini-action decline backend-status-action" data-booking-id="${id}" data-status="declined">${escapeHtml(uiText('Decline'))}</button>`;
  }
  if(booking.status==='confirmed'){
    return `<button class="mini-action backend-status-action" data-booking-id="${id}" data-status="active">${escapeHtml(uiText('Mark handed over'))}</button>
            <button class="mini-action decline backend-status-action" data-booking-id="${id}" data-status="cancelled">Cancel</button>`;
  }
  if(booking.status==='active'){
    return `<button class="mini-action accept backend-status-action" data-booking-id="${id}" data-status="returned">Mark returned</button>
            <button class="mini-action backend-status-action" data-booking-id="${id}" data-status="completed">${escapeHtml(uiText('Complete'))}</button>`;
  }
  if(booking.status==='returned'){
    return `<button class="mini-action accept backend-status-action" data-booking-id="${id}" data-status="completed">Complete</button>`;
  }
  return '';
}

async function loadBackendSupplierBookings(){
  const supplier=currentSupplier?.();
  const ownerEmail=supplier?.email || '';
  try{
    const data=await apiJson('/api/rentals/bookings');
    return data.bookings || [];
  }catch{
    return [];
  }
}

async function renderBackendBookingLifecycle(){
  const target=document.getElementById('supplierOrderSummary');
  if(!target) return;
}

document.addEventListener('click',async e=>{
  const btn=e.target.closest('.backend-status-action');
  if(!btn) return;

  btn.disabled=true;
  const status=btn.dataset.status;
  let reason=null;
  if(status==='cancelled'){
    reason=window.prompt(uiText('Cancellation reason (optional):'),'') || null;
  }

  try{
    const result=await updateBackendBookingStatus(btn.dataset.bookingId,status,reason);
    await refreshCardAvailability();
    await renderSupplierAvailability();

    const note=btn.closest('.supplier-order-actions') || btn.parentElement;
    if(note){
      const msg=document.createElement('div');
      msg.className='lifecycle-note';
      msg.textContent=`${uiText('Status updated to')} ${uiText(result.booking.status)}. ${uiText('Remaining quantity')}: ${result.availability?.remainingQuantity ?? '—'}.`;
      note.appendChild(msg);
    }
  }catch(err){
    alert(err.message);
  }finally{
    btn.disabled=false;
  }
});

const v25OriginalRefreshAuthUI=refreshAuthUI;
refreshAuthUI=function(){
  v25OriginalRefreshAuthUI();
  if(currentSupplier?.()){
    setTimeout(initSupplierAvailability,0);
  }
};

window.addEventListener('load',()=>setTimeout(initSupplierAvailability,100));


// Add real backend booking lifecycle panel to supplier modal when available.
const v25OriginalOpenSupplierOrder=openSupplierOrder;
openSupplierOrder=async function(bookingId){
  v25OriginalOpenSupplierOrder(bookingId);

  const supplier=currentSupplier?.();
  const ownerEmail=supplier?.email || '';
  try{
    const data=await apiJson('/api/rentals/bookings');
    const real=(data.bookings||[]).find(b=>String(b.bookingId)===String(bookingId));
    if(!real) return;

    const actions=document.getElementById('supplierOrderActions');
    actions.innerHTML=`
      <div>
        <b>${escapeHtml(uiText('Inventory booking status'))}: ${escapeHtml(uiText(real.status))}</b>
        <div class="lifecycle-actions">${lifecycleButtonsFor(real)}</div>
      </div>`;
  }catch{}
};


// --- V26: live customer booking data -> supplier order list ---
createRealBooking = async function(listingId,startDate,endDate,quantity=1,extra={}){
  return apiJson('/api/rentals/bookings',{
    method:'POST',
    body:JSON.stringify({
      listingId,startDate,endDate,quantity,
      status:'pending',
      ...extra
    })
  });
};

// Final checkout handler with delivery/customer metadata.
bookingForm.addEventListener('submit',async(e)=>{
  e.preventDefault();
  e.stopImmediatePropagation();

  const pricing=refreshCheckoutTotals();
  if(!pricing.deliveryRule.eligible) return;

  const listing=activeCheckoutListing || inferCheckoutListing();
  const startDate=document.getElementById('rentalStart').value;
  const endDate=document.getElementById('rentalEnd').value;
  const trip=getTripContext();
  const quantity=Number(trip?.qty || 1);
  const delivery=getDeliveryFormData();

  if(!listing || !startDate || !endDate) return;

  const payBtn=document.getElementById('payBtn');
  const oldText=payBtn.textContent;
  payBtn.disabled=true;
  payBtn.textContent='Checking availability…';

  const customerName =
    document.getElementById('customerName')?.value?.trim() ||
    delivery.bookingName || '';
  const customerEmail =
    document.getElementById('email')?.value?.trim() || '';
  const customerPhone =
    document.getElementById('phone')?.value?.trim() || '';

  try{
    await syncListingsToServer();
    const result=await createRealBooking(listing.id,startDate,endDate,quantity,{
      customerName,
      customerEmail,
      customerPhone,
      accommodationName:delivery.accommodationName,
      deliveryCity:document.getElementById('deliveryArea')?.value?.trim() || '',
      deliveryAddress:delivery.address,
      roomNumber:delivery.roomNumber,
      contactPerson:delivery.bookingName || customerName,
      deliveryInstructions:delivery.instructions,
      orderValue:pricing.total
    });

    const code=result.booking?.bookingId || ('RB-'+Date.now());
    document.getElementById('bookingCode').textContent=code;
    renderReview();
    document.getElementById('successSummary').innerHTML=
      document.getElementById('reviewCard').innerHTML +
      `<div class="review-row"><span>${escapeHtml(uiText('Booking status'))}</span><b>${escapeHtml(uiText('Pending supplier confirmation'))}</b></div>` +
      `<div class="review-row"><span>${escapeHtml(uiText('Remaining quantity'))}</span><b>${result.availabilityAfter?.remainingQuantity ?? '—'}</b></div>`;

    bookingForm.style.display='none';
    successPanel.classList.add('show');
    cart=[];
    renderCart();
    await refreshCardAvailability();
  }catch(err){
    const note=document.getElementById('deliveryRuleNote');
    if(note){
      note.textContent=err.message || 'Selected quantity is no longer available.';
      note.className='delivery-rule-note error';
    }
  }finally{
    payBtn.disabled=false;
    payBtn.textContent=oldText;
  }
}, true);

let liveSupplierBookings=[];

async function refreshLiveSupplierBookings(){
  const supplier=currentSupplier?.();
  const ownerEmail=supplier?.email || '';
  try{
    const data=await apiJson('/api/rentals/bookings');
    liveSupplierBookings=data.bookings||[];
  }catch{
    liveSupplierBookings=[];
  }
  return liveSupplierBookings;
}

function populateBookingCityFilter(){
  const select=document.getElementById('bookingCityFilter');
  if(!select) return;
  const current=select.value||'all';
  const cities=[...new Set(liveSupplierBookings.map(b=>b.deliveryCity).filter(Boolean))].sort();
  select.innerHTML=`<option value="all">${escapeHtml(uiText('All cities'))}</option>`+
    cities.map(c=>`<option value="${c}">${c}</option>`).join('');
  if(cities.includes(current)) select.value=current;
};

function liveFilteredBookings(){
  const status=document.getElementById('bookingFilter')?.value||'all';
  const city=document.getElementById('bookingCityFilter')?.value||'all';
  const date=document.getElementById('bookingDateFilter')?.value||'';

  return liveSupplierBookings.filter(b=>{
    if(status!=='all' && b.status!==status) return false;
    if(city!=='all' && b.deliveryCity!==city) return false;
    if(date && b.startDate!==date) return false;
    return true;
  });
}

renderBookings=async function(){
  await refreshLiveSupplierBookings();
  populateBookingCityFilter();

  const filtered=liveFilteredBookings();
  const rows=filtered.map(b=>`
    <tr>
      <td><b>${escapeHtml(b.customerName||b.contactPerson||uiText('Customer'))}</b></td>
      <td><code style="font-size:12px;overflow-wrap:anywhere;user-select:all">${escapeHtml(b.bookingId||'—')}</code><button class="secondary admin-copy-booking-id" type="button" data-booking-id="${escapeHtml(b.bookingId||'')}" aria-label="Kopijuoti užsakymo numerį" title="Kopijuoti užsakymo numerį" style="margin-left:6px;padding:5px 7px;font-size:12px">Kopijuoti</button></td>
      <td>${escapeHtml(b.title||uiText('Rental item'))} × ${b.quantity}</td>
      <td class="hotel-cell">
        <b>${b.accommodationName||'—'}</b>
        <small>${b.deliveryAddress||''}</small>
      </td>
      <td>${b.deliveryCity||'—'}</td>
      <td class="date-cell">${b.startDate||'—'}</td>
      <td class="contact-cell">${b.contactPerson||b.customerName||'—'}</td>
      <td><span class="status ${escapeHtml(b.status)}">${escapeHtml(uiText(b.status))}</span></td>
      <td><button class="view-order-btn" data-live-view-order="${escapeHtml(b.bookingId)}">${escapeHtml(uiText('View'))}</button></td>
    </tr>`).join('');

  document.getElementById('bookingTableBody').innerHTML=
    rows || `<tr><td colspan="9">${escapeHtml(uiText('No live bookings match the selected filters.'))}</td></tr>`;

  const summary=document.getElementById('bookingFilterSummary');
  if(summary) summary.textContent=`${uiText('Showing')} ${filtered.length} ${uiText('of')} ${liveSupplierBookings.length} ${uiText('live bookings')}`;

  document.querySelectorAll('[data-live-view-order]').forEach(btn=>{
    btn.addEventListener('click',()=>openLiveSupplierOrder(btn.dataset.liveViewOrder));
  });
  document.querySelectorAll('.admin-copy-booking-id').forEach(btn=>{
    btn.addEventListener('click',async()=>{
      const id=btn.dataset.bookingId;
      if(!id)return;
      try{await navigator.clipboard.writeText(id);btn.textContent='Nukopijuota';}
      catch{btn.textContent='Pažymėkite numerį';}
    });
  });
};

function liveOrderActions(b){
  return lifecycleButtonsFor(b);
}

function openLiveSupplierOrder(bookingId){
  const b=liveSupplierBookings.find(x=>String(x.bookingId)===String(bookingId));
  if(!b) return;

  document.getElementById('supplierOrderTitle').textContent=`${b.title||uiText('Rental item')} · ${b.customerName||uiText('Customer')}`;
  document.getElementById('supplierOrderSummary').innerHTML=`
    <div class="supplier-order-card">
      <h3>${escapeHtml(uiText('Booking'))}</h3>
      <div class="supplier-order-grid">
        <div><span>${escapeHtml(uiText('Booking ID'))}</span><b>${escapeHtml(b.bookingId)}</b></div>
        <div><span>${escapeHtml(uiText('Status'))}</span><b>${escapeHtml(uiText(b.status))}</b></div>
        <div><span>${escapeHtml(uiText('Rental dates'))}</span><b>${b.startDate} → ${b.endDate}</b></div>
        <div><span>${escapeHtml(uiText('Quantity'))}</span><b>${b.quantity}</b></div>
        <div><span>${escapeHtml(uiText('Order value'))}</span><b>${b.orderValue!=null?money(b.orderValue):'—'}</b></div>
        <div><span>${escapeHtml(uiText('Customer'))}</span><b>${b.customerName||'—'}</b></div>
      </div>
    </div>
    <div class="supplier-order-card">
      <h3>${escapeHtml(uiText('Handover details'))}</h3>
      <div class="supplier-order-grid">
        <div><span>${escapeHtml(uiText('Hotel / apartment'))}</span><b>${b.accommodationName||'—'}</b></div>
        <div><span>${escapeHtml(uiText('City'))}</span><b>${b.deliveryCity||'—'}</b></div>
        <div><span>${escapeHtml(uiText('Address'))}</span><b>${b.deliveryAddress||'—'}</b></div>
        <div><span>${escapeHtml(uiText('Room / apartment'))}</span><b>${b.roomNumber||uiText('Not provided')}</b></div>
        <div><span>${escapeHtml(uiText('Contact person'))}</span><b>${b.paymentStatus==='paid'?escapeHtml(b.contactPerson||b.customerName||'—'):'Pateikiama po apmokėjimo'}</b></div>
        <div><span>${escapeHtml(uiText('Phone'))}</span><b>${b.paymentStatus==='paid'?escapeHtml(b.customerPhone||'—'):'Kontaktai pateikiami tik po apmokėjimo'}</b></div>
        <div class="supplier-order-instructions"><span>${escapeHtml(uiText('Delivery instructions'))}</span><b>${b.deliveryInstructions||uiText('No special instructions')}</b></div>
      </div>
    </div>`;

  const actions=document.getElementById('supplierOrderActions');
  actions.innerHTML=`
    <div>
      <div class="lifecycle-actions">${liveOrderActions(b)}</div>
      <div class="lifecycle-note">${escapeHtml(uiText('Only valid next statuses are shown. Cancelled/declined/returned/completed bookings release inventory.'))}</div>
    </div>`;

  document.querySelectorAll('.backend-status-action').forEach(btn=>{
    btn.addEventListener('click',async()=>{
      btn.disabled=true;
      const status=btn.dataset.status;
      let reason=null;
      if(status==='cancelled') reason=window.prompt(uiText('Cancellation reason (optional):'),'')||null;
      try{
        await updateBackendBookingStatus(btn.dataset.bookingId,status,reason);
        await refreshLiveSupplierBookings();
        await renderBookings();
        await renderSupplierAvailability();
        openLiveSupplierOrder(btn.dataset.bookingId);
      }catch(err){
        alert(err.message);
      }finally{
        btn.disabled=false;
      }
    });
  });

  const modal=document.getElementById('supplierOrderModal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden','false');
  // Long supplier booking details must always open at the beginning.
  modal.scrollTop=0;
  requestAnimationFrame(()=>{ if(modal.classList.contains('open')) modal.scrollTop=0; });
}

['bookingFilter','bookingCityFilter','bookingDateFilter'].forEach(id=>{
  document.getElementById(id)?.addEventListener('change',()=>{
    saveBookingFilters();
    renderBookings();
  });
});

document.getElementById('clearBookingFiltersBtn')?.addEventListener('click',()=>{
  localStorage.removeItem(supplierFilterStorageKey());
  document.getElementById('bookingFilter').value='all';
  document.getElementById('bookingCityFilter').value='all';
  document.getElementById('bookingDateFilter').value='';
  renderBookings();
}, true);

const v26RefreshAuthUI=refreshAuthUI;
refreshAuthUI=function(){
  v26RefreshAuthUI();
  if(currentSupplier?.()){
    setTimeout(async()=>{
      loadBookingFilters();
      await renderBookings();
      initSupplierAvailability();
    },0);
  }
};

setTimeout(()=>renderBookings(),150);


// --- V27: cancellation policies, returns, listing details and reviews ---

function cancellationPolicyText(policy,version){
  if(policy==='full-before-start'||version==='commercial-full-refund-v1'){
    const locale=window.RentInOrbitI18n?.getLanguage?.()||'lt';
    const copy={
      lt:'Atšaukus iki nuomos pradžios ir daikto perdavimo grąžinama visa sumokėta nuomos suma. Privalomos vartotojų teisės galioja.',
      en:'Cancel before rental starts and before handover for a full refund of rent paid. Statutory consumer rights apply.',
      es:'Si cancelas antes del inicio del alquiler y de la entrega, se devuelve todo el alquiler pagado. Se aplican los derechos legales del consumidor.',
      de:'Bei Stornierung vor Mietbeginn und Übergabe wird die gezahlte Miete vollständig erstattet. Gesetzliche Verbraucherrechte gelten.',
      ru:'При отмене до начала аренды и передачи вещи возвращается вся уплаченная арендная плата. Действуют законные права потребителей.'
    };
    return copy[locale]||copy.en;
  }
  if(policy==='moderate' && version==='moderate-legacy-v1') return uiText('Moderate (original terms): full refund ≥72h; 50% 24–72h; otherwise non-refundable.');
  if(policy==='flexible') return uiText('Flexible: full refund ≥24h before start; 50% within 24h.');
  if(policy==='strict') return uiText('Strict: 50% refund ≥7 days before start; otherwise non-refundable.');
  return uiText('Moderate: 100% refund ≥48h; 75% 24–48h; 50% 12–24h; 0% <12h. No automatic cancellation after item handover.');
}



// Trader status is a separate marketplace declaration, not Stripe legal form.
function rioTraderDisclosureText(record){
 const kind=String(record?.status||record?.supplierTraderStatus||'undeclared');
 const verified=record?.verified===true||record?.supplierTraderVerified===true;
 if(kind==='trader')return {title:'Nuomotojas: verslininkas'+(verified?' (patikrintas)':' (deklaruotas, nepatikrintas)'),
  explanation:'Nuomojantis iš verslininko taikomos atitinkamos privalomos vartotojų teisės pagal konkrečią sutartį ir teisės aktus.'};
 if(kind==='private')return {title:'Nuomotojas: privatus asmuo (pagal deklaraciją)',
  explanation:'Specialios ES vartotojų teisės, taikomos sutartims su verslininkais, paprastai netaikomos privačių asmenų tarpusavio sandoriams. Kitos įstatymuose numatytos teisės išlieka.'};
 return {title:'Nuomotojo veiklos statusas nenurodytas',
  explanation:'Kol statusas neaiškus, negalime pasakyti, ar nuomotojas veikia kaip verslininkas. Teisės priklauso nuo faktinio jo veiklos pobūdžio.'};
}
function rioTraderNoticeMarkup(record){
 const info=rioTraderDisclosureText(record),identity=record?.publicIdentity||record?.supplierPublicIdentity;
 return '<strong>'+escapeHtml(info.title)+'</strong> — '+escapeHtml(info.explanation)+
  (identity?.legalName?'<p>Patikrintas nuomotojas: '+escapeHtml(identity.legalName)+'</p>':'');
}
let rioCheckoutDisclosureKey='',rioCheckoutDisclosureListing='';
async function rioRefreshCheckoutTraderDisclosure(){
 const ack=document.getElementById('rioCheckoutTraderAck'),notice=document.getElementById('rioCheckoutTraderNotice');
 if(!ack||!notice)return;
 const listing=activeCheckoutListing||inferCheckoutListing();
 if(!listing?.id){ack.disabled=true;ack.checked=false;rioCheckoutDisclosureKey='';rioCheckoutDisclosureListing='';notice.textContent='Pasirinkite skelbimą.';return;}
 const id=String(listing.id);
 if(rioCheckoutDisclosureListing!==id){ack.checked=false;ack.disabled=true;rioCheckoutDisclosureKey='';}
 rioCheckoutDisclosureListing=id;
 try{
  const record=await apiJson('/api/listings/'+encodeURIComponent(id)+'/trader-disclosure');
  if(rioCheckoutDisclosureListing!==id)return;
  const key=JSON.stringify([id,record.status,record.verified,record.publicIdentity?.legalName]);
  if(key!==rioCheckoutDisclosureKey)ack.checked=false;
  rioCheckoutDisclosureKey=key;
  notice.innerHTML=rioTraderNoticeMarkup(record);ack.disabled=false;
 }catch{
  ack.checked=false;ack.disabled=true;rioCheckoutDisclosureKey='';
  notice.textContent='Nepavyko patikrinti nuomotojo statuso. Rezervacijos pateikti negalima.';
 }
}
let listingDetailRequestSequence=0;
async function openListingDetail(listingId){
  const listing=loadUniversalListings().find(l=>String(l.id)===String(listingId)); if(!listing) return;
  const request=++listingDetailRequestSequence;
  ++availabilityRequestSequence;
  for(const id of ['detailRentBtn','detailAvailabilityBtn']){
    const button=document.getElementById(id);
    if(button)button.disabled=true;
  }
  let reviewData={reviews:[],summary:{reviewCount:0,averageRating:null}};
  let supplierTrust={verifiedSupplier:false};
  let authoritativeTrader={status:'undeclared',verified:false,publicIdentity:null};
  try{authoritativeTrader=await apiJson('/api/listings/'+encodeURIComponent(listingId)+'/trader-disclosure')}catch{}
  try{reviewData=await apiJson(`/api/rentals/reviews?listingId=${encodeURIComponent(listingId)}`)}catch{}
  try{supplierTrust=await apiJson(`/api/listings/${encodeURIComponent(listingId)}/reputation`)}catch{}
  if(request!==listingDetailRequestSequence)return;
  const ctx=getCurrentSearchContext(),preview=calculateListingPreview(listing,ctx);
  const rating=reviewData.summary?.averageRating,reviewCount=reviewData.summary?.reviewCount||0;
  const location=[listing.city,listing.country].filter(Boolean).join(', ');
  const fulfillment=[listing.pickupEnabled!==false?uiText('Pickup'):null,listing.deliveryEnabled?uiText('Delivery'):null].filter(Boolean);
  const quantity=Math.max(1,Number(ctx.qty||1)),dateReady=Boolean(ctx.from&&ctx.to);
  const detailLanguage=window.RentInOrbitI18n?.getLanguage()||document.documentElement.lang;
  const chooseRentalDates={lt:'Pasirinkite nuomos datas',en:'Choose rental dates',es:'Elige las fechas de alquiler',de:'Mietzeitraum auswählen',ru:'Выберите даты аренды'};
  const formatDetailMoney=new Intl.NumberFormat(detailLanguage,{style:'currency',currency:'EUR'}).format;
  const detailPrice=formatDetailMoney(Number(listing.priceDay||0));
  const detailPhoto=safeImageUrl(listing.coverPhoto||listing.photos?.[0]);
  const dateLabel=dateReady?`${escapeHtml(ctx.from)} → ${escapeHtml(ctx.to)}`:escapeHtml(chooseRentalDates[detailLanguage]||chooseRentalDates.en);
  const supplierName=listing.ownerName||listing.company||'RentInOrbit supplier';
  const supplierVerified=authoritativeTrader?.verified===true;
  const responseLabel=listing.bookingMode==='instant'?uiText('Instant Book'):`${uiText('Usually responds within')} ${Number(listing.supplierResponseHours||4)} ${uiText('active hours')}`;
  const catalogueBrowseOnly=!listingBookingActionAllowed(listingId,authoritativeTrader);
  const catalogueBookingNote={
    lt:'Dabar galite peržiūrėti skelbimą. Rezervacijos dar neįjungtos.',
    en:'You can view this listing. Bookings are not available yet.',
    es:'Puedes ver este anuncio. Las reservas aún no están disponibles.',
    de:'Du kannst dieses Inserat ansehen. Buchungen sind noch nicht verfügbar.',
    ru:'Объявление можно просмотреть. Бронирование пока недоступно.'
  };

  document.getElementById('listingDetailContent').dataset.sourceLang=String(listing.sourceLanguage||'');
  document.getElementById('listingDetailContent').innerHTML=`
    <div class="v92-listing-layout">
      <div class="v92-listing-main">
        ${detailPhoto?`<div class="v92-photo-stage"><img src="${detailPhoto}" alt="${escapeHtml(listing.title)}" style="width:100%;height:100%;object-fit:contain"></div>`:''}
        <div class="eyebrow">${escapeHtml(listing.category||'Rental item')}</div>
        <h2>${escapeHtml(listing.title)}</h2>
        ${listing.publicListingPath?`<div data-rio-p3-share-url="${escapeHtml(listing.publicListingPath)}" data-rio-p3-share-title="${escapeHtml(listing.title)}"></div>`:''}
        <div class="v92-listing-subline"><b>${rating?`★ ${Number(rating).toFixed(1)} · ${reviewCount} review${reviewCount===1?'':'s'}`:uiText('New listing')}</b><span>•</span><span>${escapeHtml(location||'Location shown after booking')}</span></div>
        <p class="v92-description">${escapeHtml(listing.description||'Rental listing')}</p>
        <section class="rio-trader-disclosure"><h3>Nuomotojas ir vartotojų teisės</h3><p>${rioTraderNoticeMarkup(authoritativeTrader)}</p></section>
        <div class="v92-trust-row" aria-label="Rental protections"><div><b>${escapeHtml(uiText('✓ Secure booking'))}</b><span>${escapeHtml(uiText('Protected checkout'))}</span></div><div><b>${supplierVerified?'✓ Verified supplier':escapeHtml(uiText('Supplier profile'))}</b><span>${escapeHtml(supplierName)}</span></div><div><b>${escapeHtml(responseLabel)}</b><span>${listing.bookingMode==='instant'?uiText('No approval wait'):uiText('08:00–22:00 local time; overnight paused')}</span></div><div><b>${escapeHtml(uiText('✓ Clear cancellation'))}</b><span>${escapeHtml(uiText('Full refund before rental starts'))}</span></div></div>
        <div class="v92-facts"><div><span>${escapeHtml(uiText('Available'))}</span><b>${Number(listing.quantity||1)} ${escapeHtml(uiText('unit'))}</b></div><div><span>${escapeHtml(uiText('Fulfilment'))}</span><b>${escapeHtml(fulfillment.join(' + ')||uiText('Pickup'))}</b></div><div><span>${escapeHtml(uiText('Deposit'))}</span><b>${listing.deposit?formatDetailMoney(Number(listing.deposit)):uiText('No deposit')}</b></div><div><span>${escapeHtml(uiText('Cancellation'))}</span><b>${escapeHtml(uiText('Full refund before rental starts'))}</b></div></div>
        <section class="v92-reviews"><div class="v92-section-head"><h3>${escapeHtml(uiText('Reviews'))}</h3><span>${rating?`★ ${Number(rating).toFixed(1)}`:uiText('Not rated yet')}</span></div><div class="listing-review-list">${reviewData.reviews?.length?reviewData.reviews.slice(0,4).map(r=>`<div class="listing-review"><b>${'★'.repeat(Math.max(0,Math.min(5,Number(r.rating)||0)))} · ${escapeHtml(r.customerName||'Customer')}</b><p>${escapeHtml(r.comment||'')}</p></div>`).join(''):`<p class="muted">${escapeHtml(uiText('No reviews yet. Be the first renter to review this item.'))}</p>`}</div></section>
      </div>
      <aside class="v92-booking-card" aria-label="Booking summary">
        <div class="v92-price"><b>${escapeHtml(detailPrice)}</b><span> / ${escapeHtml(detailLanguage==='lt'?'para':uiText('day'))}</span></div>${listing.priceWeek?`<p class="v92-weekly">Weekly rate €${Number(listing.priceWeek).toFixed(2)}</p>`:''}
        ${catalogueBrowseOnly?`<p class="v92-safe-note">${catalogueBookingNote[detailLanguage]||catalogueBookingNote.en}</p>`:`
        <button class="v92-selection" id="detailAvailabilityBtn" type="button"><span><small>${escapeHtml(uiText('DATES'))}</small><b>${dateLabel}</b></span><span>›</span></button>
        <div class="v92-selection v92-static"><span><small>${escapeHtml(uiText('QUANTITY'))}</small><b>${quantity}</b></span></div>
        <div class="v92-estimate"><span>${dateReady?uiText('Estimated rental total'):uiText('Estimated from current search')}</span><b>${dateReady?escapeHtml(formatDetailMoney(Number(preview.total||0))):'—'}</b></div>
        <button class="primary v92-rent-cta" type="button" id="detailRentBtn">${dateReady?uiText('Check availability & continue'):uiText('Choose dates')}</button>
        <p class="v92-nocharge">${escapeHtml(uiText('You won’t be charged yet.'))}</p><div class="v92-safe-note">${escapeHtml(uiText('🔒 Secure booking · Supplier confirmation · Cancellation policy shown before payment'))}</div>`}
      </aside>
    </div>`;
  const proceed=()=>openAvailabilityCalendar(listing.id);
  document.getElementById('detailAvailabilityBtn')?.addEventListener('click',proceed);document.getElementById('detailRentBtn')?.addEventListener('click',proceed);
  const modal=document.getElementById('listingDetailModal');modal.classList.add('open');modal.setAttribute('aria-hidden','false');setTimeout(()=>(document.getElementById('detailRentBtn')||document.getElementById('closeListingDetailModal'))?.focus(),0);
}
document.getElementById('closeListingDetailModal')?.addEventListener('click',()=>{
  ++listingDetailRequestSequence;
  ++availabilityRequestSequence;
  const modal=document.getElementById('listingDetailModal');
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden','true');
});

const v27RenderListings=renderUniversalListings;
renderUniversalListings=function(items=loadUniversalListings()){
  v27RenderListings(items);
  const cards=[...document.querySelectorAll('.listing-card')];
  cards.forEach((card,idx)=>{
    const listing=items[idx];
    if(!listing) return;
    if(card.querySelector('.detail-btn')) return;
    const btn=document.createElement('button');
    btn.className='secondary detail-btn';
    btn.type='button';
    btn.textContent='View details';
    btn.addEventListener('click',()=>openListingDetail(listing.id));
    card.appendChild(btn);

    const policy=document.createElement('div');
    policy.className='price-preview-note';
    policy.textContent=cancellationPolicyText(listing.cancellationPolicy||'full-before-start');
    card.appendChild(policy);
  });
};

async function cancelLiveBooking(bookingId){
  const details=await new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(540px,92vw);max-height:85vh;overflow:auto;padding:24px;border:1px solid #aaa;border-radius:12px;background:#fff;color:#172019';
    const form=document.createElement('form');
    const h=document.createElement('h2');h.textContent='Atšaukti rezervaciją';form.append(h);
    const p=document.createElement('p');p.textContent='Rezervacija '+bookingId+'. Pasirinkite atšaukimo priežastį.';form.append(p);
    const reasons=[['changed','Persigalvojau dėl nuomos'],['unavailable','Daiktas nebepasiekiamas'],['damaged','Daiktas sugedo'],['trust','Nesijaučiu užtikrintas dėl nuomos'],['personal','Asmeninės priežastys'],['other','Kita priežastis']];
    const select=document.createElement('select');select.required=true;select.setAttribute('aria-label','Atšaukimo priežastis');
    select.append(new Option('Pasirinkite priežastį',''));
    reasons.forEach(([id,label])=>select.append(new Option(label,id)));form.append(select);
    const other=document.createElement('textarea');other.hidden=true;other.maxLength=500;other.placeholder='Nurodykite priežastį';form.append(other);
    const label=document.createElement('label');label.style.cssText='display:flex;gap:10px;align-items:flex-start;margin:16px 0';
    const check=document.createElement('input');check.type='checkbox';check.required=true;
    label.append(check,document.createTextNode('Patvirtinu, kad rezervaciją atšaukiu savo iniciatyva ir suprantu, kad nuomininkui grąžinama visa sumokėta nuomos suma.'));form.append(label);
    const back=document.createElement('button');back.type='button';back.textContent='Grįžti';
    const submit=document.createElement('button');submit.type='submit';submit.textContent='Atšaukti rezervaciją';submit.className='primary';
    const sync=()=>{other.hidden=select.value!=='other';other.required=!other.hidden;submit.disabled=!select.value||!check.checked||(!other.hidden&&!other.value.trim());};
    select.addEventListener('change',sync);other.addEventListener('input',sync);check.addEventListener('change',sync);sync();
    form.append(back,submit);dialog.append(form);document.body.append(dialog);
    let result=null;
    form.addEventListener('submit',e=>{e.preventDefault();sync();if(submit.disabled)return;result={supplierCancellation:{version:'rio-supplier-cancel-lt-v1',reasonCode:select.value,otherReason:select.value==='other'?other.value.trim():null,accepted:true}};dialog.close();});
    back.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{dialog.remove();resolve(result)},{once:true});dialog.showModal();
  });
  if(!details)return null;
  return apiJson(`/api/rentals/bookings/${encodeURIComponent(bookingId)}/cancel`,{method:'POST',body:JSON.stringify(details)});
}

let pendingReturnDialog=null;

function closeReturnBookingDialog(details=null){
  const modal=document.getElementById('returnBookingModal');
  modal?.classList.remove('open');
  modal?.setAttribute('aria-hidden','true');
  const resolve=pendingReturnDialog;
  pendingReturnDialog=null;
  resolve?.(details);
}

function collectReturnBookingDetails(bookingId){
  if(pendingReturnDialog) closeReturnBookingDialog(null);
  const modal=document.getElementById('returnBookingModal');
  const form=document.getElementById('returnBookingForm');
  form?.reset();
  document.getElementById('returnBookingId').value=bookingId;
  document.getElementById('returnBookingError').textContent='';
  modal.classList.add('open');
  modal.setAttribute('aria-hidden','false');
  setTimeout(()=>document.getElementById('returnBookingCondition')?.focus(),0);
  return new Promise(resolve=>{ pendingReturnDialog=resolve; });
}

document.getElementById('returnBookingForm')?.addEventListener('submit',event=>{
  event.preventDefault();
  const condition=document.getElementById('returnBookingCondition').value;
  const notes=document.getElementById('returnBookingNotes').value.trim()||null;
  if(!['good','damaged','missing'].includes(condition)){
    document.getElementById('returnBookingError').textContent=uiText('Choose a valid return condition.');
    return;
  }
  closeReturnBookingDialog({condition,notes});
});
document.getElementById('closeReturnBookingModal')?.addEventListener('click',()=>closeReturnBookingDialog(null));
document.getElementById('cancelReturnBookingBtn')?.addEventListener('click',()=>closeReturnBookingDialog(null));

async function returnLiveBooking(bookingId){
  const details=await collectReturnBookingDetails(bookingId);
  if(!details) return null;
  return apiJson(`/api/rentals/bookings/${encodeURIComponent(bookingId)}/return`,{
    method:'POST',
    body:JSON.stringify(details)
  });
}

// Enrich lifecycle actions.
lifecycleButtonsFor=function(booking){
  const id=booking.bookingId;
  if(!id) return '';

  if(booking.status==='pending'){
    return `<button class="mini-action accept backend-status-action" data-booking-id="${id}" data-status="confirmed">${escapeHtml(uiText('Confirm'))}</button>
            <button class="mini-action decline backend-status-action" data-booking-id="${id}" data-status="declined">${escapeHtml(uiText('Decline'))}</button>
            <button class="mini-action decline cancel-booking-action" data-booking-id="${id}">${escapeHtml(uiText('Cancel + refund'))}</button>`;
  }
  if(booking.status==='confirmed'){
    return `<button class="mini-action backend-status-action" data-booking-id="${id}" data-status="active">${escapeHtml(uiText('Mark handed over'))}</button>
            <button class="mini-action decline cancel-booking-action" data-booking-id="${id}">${escapeHtml(uiText('Cancel + refund'))}</button>`;
  }
  if(booking.status==='active'){
    return `<button class="mini-action accept return-booking-action" data-booking-id="${id}">${escapeHtml(uiText('Mark returned'))}</button>
            <button class="mini-action backend-status-action" data-booking-id="${id}" data-status="completed">${escapeHtml(uiText('Complete'))}</button>`;
  }
  if(booking.status==='returned'){
    return `<button class="mini-action accept backend-status-action" data-booking-id="${id}" data-status="completed">Complete</button>`;
  }
  return '';
};

document.addEventListener('click',async e=>{
  const cancelBtn=e.target.closest('.cancel-booking-action');
  if(cancelBtn){
    cancelBtn.disabled=true;
    try{
      const result=await cancelLiveBooking(cancelBtn.dataset.bookingId);
      if(!result)return;
      alert(`${uiText('Booking cancelled. Customer refund:')} ${money(result.refundAmount||0)}.`);
      await refreshLiveSupplierBookings();
      await renderBookings();
      await renderSupplierAvailability();
    }catch(err){ alert(err.message); }
    finally{ cancelBtn.disabled=false; }
    return;
  }

  const returnBtn=e.target.closest('.return-booking-action');
  if(returnBtn){
    returnBtn.disabled=true;
    try{
      const result=await returnLiveBooking(returnBtn.dataset.bookingId);
      if(!result) return;
      await refreshLiveSupplierBookings();
      await renderBookings();
      await renderSupplierAvailability();
      openLiveSupplierOrder(returnBtn.dataset.bookingId);
    }catch(err){ alert(err.message); }
    finally{returnBtn.disabled=false;}
  }
});

// Add return/refund details into supplier order view by wrapping it.
const v27OpenLiveSupplierOrder=openLiveSupplierOrder;
openLiveSupplierOrder=function(bookingId){
  v27OpenLiveSupplierOrder(bookingId);
  const b=liveSupplierBookings.find(x=>String(x.bookingId)===String(bookingId));
  if(!b) return;
  const summary=document.getElementById('supplierOrderSummary');
  if(!summary) return;

  const extra=document.createElement('div');
  extra.className='supplier-order-card';
  extra.innerHTML=`
    <h3>${escapeHtml(uiText('Policy & return'))}</h3>
    <div class="supplier-order-grid">
      <div><span>${escapeHtml(uiText('Refund amount'))}</span><b>${b.refundAmount!=null?money(b.refundAmount):'—'}</b></div>
      <div><span>${escapeHtml(uiText('Return condition'))}</span><b>${escapeHtml(uiText(b.returnCondition||'—'))}</b></div>
      <div class="supplier-order-instructions"><span>${escapeHtml(uiText('Return notes'))}</span><b>${escapeHtml(String(b.returnNotes||'—'))}</b></div>
    </div>`;
  summary.appendChild(extra);
  // Read-only audit summary: display only stored booking timestamps.
  // Code consumption is stored separately and must not be inferred from status.
  const audit=document.createElement('div');
  audit.className='supplier-order-card';
  const fmt=value=>{
    if(!value)return 'Neužregistruota';
    const parsed=new Date(value);
    return Number.isNaN(parsed.getTime())?escapeHtml(String(value)):
      escapeHtml(new Intl.DateTimeFormat('lt-LT',{dateStyle:'medium',timeStyle:'medium',timeZone:'Europe/Vilnius'}).format(parsed));
  };
  const lines=[
    ['Rezervacija sukurta',fmt(b.createdAt)],
    ['Užsakymas atnaujintas',fmt(b.updatedAt)],
    ['Daikto grąžinimas',fmt(b.returnedAt)],
    ['Atšaukimas',fmt(b.cancelledAt)],
    ['Mokėjimo būsena',escapeHtml(String(b.paymentStatus||'Nežinoma'))],
    ['Stripe mokėjimo ID',escapeHtml(String(b.stripePaymentIntentId||'Nėra'))],
    ['Pinigų grąžinimo būsena',escapeHtml(String(b.refundStatus||'Neatlikta / nenurodyta'))],
    ['Stripe grąžinimo ID',escapeHtml(String(b.stripeRefundId||'Nėra'))]
  ];
  audit.innerHTML='<h3>Užsakymo įvykių suvestinė</h3>'+
    '<p class="muted">Rodomi saugomi duomenys. Kodo panaudojimo laikas ir veiksmų atlikėjai šioje suvestinėje nepatikrinti.</p>'+
    '<div class="supplier-order-grid">'+lines.map(([label,value])=>
      '<div><span>'+escapeHtml(label)+'</span><b>'+value+'</b></div>').join('')+'</div>';
  summary.appendChild(audit);
};

// Review modal API.
function openReviewModal(bookingId){
  document.getElementById('reviewBookingId').value=bookingId;
  document.getElementById('reviewModal').classList.add('open');
}
document.getElementById('closeReviewModal')?.addEventListener('click',()=>{
  const modal=document.getElementById('reviewModal');
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden','true');
});

document.getElementById('reviewForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  try{
    await apiJson('/api/rentals/reviews',{
      method:'POST',
      body:JSON.stringify({
        bookingId:document.getElementById('reviewBookingId').value,
        rating:Number(document.getElementById('reviewRating').value),
        comment:document.getElementById('reviewComment').value.trim()
      })
    });
    document.getElementById('reviewModal').classList.remove('open');
    alert('Review submitted.');
  }catch(err){
    alert(err.message);
  }
});

setTimeout(()=>renderUniversalListings(),120);


// --- V28: platform admin / moderation / disputes ---
function mountAdminEvidenceArchive(){
  if(document.getElementById('adminEvidenceArchive'))return;
  const kpi=document.getElementById('adminKpiBookings');
  const host=document.getElementById('adminListingsBody')?.closest('table')?.parentElement;
  if(!kpi||!host)return;
  const panel=document.createElement('section');panel.id='adminEvidenceArchive';
  panel.style.cssText='padding:16px;margin:16px 0;border:1px solid #d1d5db;border-radius:12px';
  const heading=document.createElement('h3');heading.textContent='Rezervacijos dokumentų archyvas';
  const label=document.createElement('label');label.textContent='Rezervacijos numeris';
  const input=document.createElement('input');input.id='adminEvidenceBookingId';input.type='text';input.maxLength=200;input.autocomplete='off';input.required=true;
  label.htmlFor=input.id;
  const status=document.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:12px';
  const buttons=[];
  async function download(format){
    const id=input.value.trim();if(!id){status.textContent='Įveskite rezervacijos numerį.';input.focus();return;}
    buttons.forEach(b=>b.disabled=true);status.textContent='Ruošiamas dokumentas…';
    let objectUrl;
    try{
      const route='/api/admin/rentals/'+encodeURIComponent(id)+'/evidence'+(format==='pdf'?'/pdf':'');
      const response=await fetch(route,{method:format==='pdf'?'POST':'GET',credentials:'same-origin',cache:'no-store'});
      if(!response.ok){
        const body=await response.json().catch(()=>({}));
        throw Error(response.status===404?'Rezervacija nerasta.':response.status===403||response.status===401?'Prieiga draudžiama.':body.error||'Dokumentas nepasiekiamas.');
      }
      const type=response.headers.get('content-type')||'';
      if(!type.includes(format==='pdf'?'application/pdf':'application/json'))throw Error('Netinkamas dokumento formatas.');
      const blob=await response.blob();
      const hash=response.headers.get('x-evidence-sha256');
      if(format==='pdf'&&hash&&globalThis.crypto?.subtle){
        const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
        const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
        if(hex!==hash)throw Error('Dokumento vientisumo patikra nepavyko.');
      }
      objectUrl=URL.createObjectURL(blob);
      const link=document.createElement('a');link.href=objectUrl;link.download='rentinorbit-'+id.replace(/[^a-zA-Z0-9_-]/g,'_')+'-evidence.'+format;
      document.body.append(link);link.click();link.remove();
      status.textContent='Dokumentas parengtas atsisiųsti.'+(hash?' SHA-256: '+hash:'');
    }catch(err){status.textContent=err.message;}finally{buttons.forEach(b=>b.disabled=false);if(objectUrl)setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);}
  }
  for(const [format,title] of [['pdf','Atsisiųsti PDF'],['json','Atsisiųsti JSON']]){
    const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent=title;
    button.addEventListener('click',()=>download(format));actions.append(button);buttons.push(button);
  }
  const retention=document.createElement('div');retention.setAttribute('aria-live','polite');retention.style.cssText='margin-top:12px;overflow-wrap:anywhere';
  const retentionButton=document.createElement('button');retentionButton.type='button';retentionButton.className='secondary';retentionButton.textContent='Patikrinti saugojimo terminą';
  actions.append(retentionButton);buttons.push(retentionButton);
  input.addEventListener('input',()=>{retention.replaceChildren();status.textContent='';});
  const holdLabels={OBLIGATIONS_NOT_COMPLETED:'Neužbaigti sutartiniai įsipareigojimai',DISPUTE_UNRESOLVED:'Neišspręstas ginčas',PAYMENT_REVIEW_REQUIRED:'Reikia patikrinti mokėjimą',REFUND_REVIEW_REQUIRED:'Reikia patikrinti pinigų grąžinimą',DEPOSIT_UNRESOLVED:'Neišspręstas užstatas',COMPLETION_PAYMENT_REVIEW_REQUIRED:'Nepatvirtinta galutinė mokėjimo būsena',PAYOUT_REVIEW_REQUIRED:'Reikia patikrinti nuomotojo išmoką',TERMINAL_PAID_BOOKING_REVIEW_REQUIRED:'Atšaukta arba pasibaigusi apmokėta rezervacija',PAYOUT_STATE_REVIEW_REQUIRED:'Neaiški išmokos būsena',CLOSURE_DATE_UNVERIFIED:'Nepatvirtinta įsipareigojimų pabaigos data'};
  retentionButton.addEventListener('click',async()=>{
    const id=input.value.trim();if(!id){status.textContent='Įveskite rezervacijos numerį.';input.focus();return;}
    buttons.forEach(b=>b.disabled=true);retention.replaceChildren();status.textContent='Tikrinamas saugojimo terminas…';
    try{
      const result=await apiJson('/api/admin/rentals/'+encodeURIComponent(id)+'/evidence/retention');
      if(input.value.trim()!==id)return;
      const line=(label,value)=>{const p=document.createElement('p');const strong=document.createElement('strong');strong.textContent=label+': ';p.append(strong,document.createTextNode(value));retention.append(p);};
      const date=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleDateString('lt-LT',{timeZone:'Europe/Vilnius'}):'Nenustatyta';
      line('Saugojimo būsena',({hold:'Terminas dar nepradėtas arba būtina papildoma patikra',retained:'Saugojimo laikotarpis dar nepasibaigęs',review_due:'Reikalinga saugojimo pagrindo peržiūra'})[result.status]||'Nežinoma');
      line('Preliminari įsipareigojimų pabaiga',date(result.provisionalClosureAt));
      line('Numatoma saugojimo peržiūra',date(result.reviewAt));
      for(const code of Array.isArray(result.holds)?result.holds:[])line('Patikros priežastis',holdLabels[code]||String(code));
      line('Automatinis ištrynimas','Neatliekamas. Būtina teisinė ir finansinė peržiūra.');
      status.textContent='Saugojimo informacija gauta.';
    }catch(err){if(input.value.trim()===id)status.textContent=err.status===404?'Rezervacija nerasta.':err.message;}
    finally{buttons.forEach(b=>b.disabled=false);}
  });
  panel.append(heading,label,input,actions,status,retention);host.before(panel);
}
const moderationLabels={
  lt:'Laukia patvirtinimo|Pavadinimas|Nuomotojas|Kategorija|Miestas|Aprašymas|Paros kaina|Savaitės kaina|Užstatas|Kiekis|Prieinamumas|Atsiėmimas|Pristatymas|Rezervavimas|Patvirtinti skelbimą|Atmesti skelbimą|Atmetimo priežastis|Patvirtinti atmetimą|Atšaukti|Uždaryti|Taip|Ne|Nenurodyta|Pagal užklausą|Momentinis|Padidinti nuotrauką|Veiksmo atlikti nepavyko|Skelbimas peržiūrėtas',
  en:'Pending approval|Title|Supplier|Category|City|Description|Daily price|Weekly price|Deposit|Quantity|Availability|Pickup|Delivery|Booking|Approve listing|Reject listing|Rejection reason|Confirm rejection|Cancel|Close|Yes|No|Not specified|On request|Instant|Enlarge photo|Action failed|Listing reviewed',
  es:'Pendiente de aprobación|Título|Arrendador|Categoría|Ciudad|Descripción|Precio diario|Precio semanal|Depósito|Cantidad|Disponibilidad|Recogida|Entrega|Reserva|Aprobar anuncio|Rechazar anuncio|Motivo del rechazo|Confirmar rechazo|Cancelar|Cerrar|Sí|No|Sin especificar|Bajo solicitud|Inmediata|Ampliar foto|No se pudo completar la acción|Anuncio revisado',
  de:'Wartet auf Freigabe|Titel|Vermieter|Kategorie|Stadt|Beschreibung|Tagespreis|Wochenpreis|Kaution|Menge|Verfügbarkeit|Abholung|Lieferung|Buchung|Anzeige freigeben|Anzeige ablehnen|Ablehnungsgrund|Ablehnung bestätigen|Abbrechen|Schließen|Ja|Nein|Nicht angegeben|Auf Anfrage|Sofort|Foto vergrößern|Aktion fehlgeschlagen|Anzeige geprüft',
  ru:'Ожидает одобрения|Название|Арендодатель|Категория|Город|Описание|Цена за сутки|Цена за неделю|Залог|Количество|Доступность|Самовывоз|Доставка|Бронирование|Одобрить объявление|Отклонить объявление|Причина отклонения|Подтвердить отклонение|Отмена|Закрыть|Да|Нет|Не указано|По запросу|Мгновенное|Увеличить фото|Не удалось выполнить действие|Объявление проверено'
};

async function loadAdminListingReviewQueue(){
  const queue=document.getElementById('adminListingReviewQueue');
  if(!queue)return;
  const {listings}=await apiJson('/api/admin/listing-reviews');
  const lang=window.RentInOrbitI18n?.getLanguage()||document.documentElement.lang;
  const [pending,,supplier,category,city,description,daily,weekly,deposit,quantity,availability,pickup,delivery,booking,approve,reject,reasonLabel,confirmReject,cancel,close,yes,no,unknown,request,instant,zoom,failed,reviewed]=(moderationLabels[lang]||moderationLabels.en).split('|');
  const elem=(tag,value,className)=>{
    const node=document.createElement(tag);
    if(value!=null)node.textContent=value;
    if(className)node.className=className;
    return node;
  };
  const button=(label,className)=>Object.assign(elem('button',label,className),{type:'button'});
  const euros=new Intl.NumberFormat(lang,{style:'currency',currency:'EUR'});
  const money=value=>value==null||value===''?unknown:euros.format(value);
  const flag=value=>value==null?unknown:value?yes:no;
  const count=elem('p',pending+': '+listings.length,'rio-review-count');
  count.setAttribute('role','status');
  queue.replaceChildren(count);
  const requested=new URLSearchParams(location.search).get('reviewListing');
  for(const {listingId,revision,listing,ownerEmail} of listings){
    const card=elem('article',null,'rio-review-card');
    card.dataset.reviewListing=listingId;
    const header=elem('header');
    header.append(elem('h4',listing.title),elem('span',pending,'rio-review-badge'));
    card.append(header);
    const gallery=elem('div',null,'rio-review-gallery');
    for(const url of listing.photos||[]){
      if(!/^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpe?g|webp)$/.test(url))continue;
      const thumbnail=button(null,'rio-review-photo');
      thumbnail.setAttribute('aria-label',zoom);
      thumbnail.append(Object.assign(elem('img'),{src:url,alt:listing.title,loading:'lazy'}));
      thumbnail.addEventListener('click',()=>{
        const dialog=elem('dialog',null,'rio-review-dialog');
        const dismiss=button(close);
        dismiss.addEventListener('click',()=>dialog.close());
        dialog.addEventListener('close',()=>{dialog.remove();thumbnail.focus();},{once:true});
        dialog.append(dismiss,Object.assign(elem('img'),{src:url,alt:listing.title}));
        document.body.append(dialog);
        dialog.showModal();
      });
      gallery.append(thumbnail);
    }
    if(gallery.childElementCount)card.append(gallery);
    const facts=elem('dl',null,'rio-review-facts');
    const categoryName=Array.from(document.querySelectorAll('#categorySelect option')).find(option=>option.value===listing.category)?.textContent;
    for(const [label,value] of [
      [supplier,ownerEmail||listing.ownerEmail],[category,categoryName],[city,listing.city],
      [daily,money(listing.priceDay)],[weekly,money(listing.priceWeek||null)],[deposit,money(listing.deposit)],
      [quantity,listing.quantity],[availability,listing.availabilityConfirmedAt?new Date(listing.availabilityConfirmedAt).toLocaleDateString(lang):unknown],
      [pickup,flag(listing.pickupEnabled)],[delivery,flag(listing.deliveryEnabled??listing.delivery)],
      [booking,listing.bookingMode==='instant'?instant:request]
    ]){
      const field=elem('div');
      field.append(elem('dt',label),elem('dd',value??unknown));
      facts.append(field);
    }
    const copy=elem('section',null,'rio-review-description');
    copy.append(elem('h5',description),elem('p',listing.description||unknown));
    const actions=elem('div',null,'rio-review-actions');
    const accept=button(approve,'rio-review-approve'), decline=button(reject,'rio-review-reject');
    const photoCheck=Object.assign(elem('input'),{type:'checkbox'});
    const photoLabel=elem('label');
    const photoText={lt:'Peržiūrėjau nuotraukas. Jose nėra kontaktų ar kvietimo tartis už platformos ribų.',en:'I checked the photos for contact details and off-platform requests.',es:'He revisado las fotos para descartar datos de contacto y acuerdos fuera de la plataforma.',de:'Ich habe die Fotos auf Kontaktdaten und Aufforderungen zur Umgehung der Plattform geprüft.',ru:'Я проверил фотографии на наличие контактов и предложений договориться вне платформы.'};
    photoLabel.append(photoCheck,document.createTextNode(' '+(photoText[lang]||photoText.en)));
    accept.disabled=true;
    photoCheck.addEventListener('change',()=>{accept.disabled=!photoCheck.checked;});
    actions.append(accept,decline);
    const rejection=elem('form',null,'rio-review-rejection');
    rejection.hidden=true;
    const label=elem('label',reasonLabel), reason=elem('textarea');
    Object.assign(reason,{required:true,maxLength:1000,rows:3});
    reason.addEventListener('input',()=>reason.setCustomValidity(''));
    label.append(reason);
    const submit=Object.assign(button(confirmReject,'rio-review-reject'),{type:'submit'}), back=button(cancel);
    const rejectionActions=elem('div',null,'rio-review-actions');
    rejectionActions.append(submit,back);
    rejection.append(label,rejectionActions);
    const result=elem('p');
    result.setAttribute('role','status');
    async function decide(status){
      const controls=[accept,decline,submit,back];
      controls.forEach(control=>control.disabled=true);
      try{
        await apiJson('/api/admin/listings/'+encodeURIComponent(listingId)+'/review',{
          method:'POST',body:JSON.stringify({revision,status,photosReviewed:photoCheck.checked,reason:status==='rejected'?reason.value.trim():''})
        });
      }catch(error){
        result.textContent=error.message||failed;
        controls.forEach(control=>control.disabled=false);
        accept.disabled=!photoCheck.checked;
        return;
      }
      card.remove();
      count.textContent=pending+': '+queue.querySelectorAll('.rio-review-card').length+' · '+reviewed;
      await loadAdminDashboard().catch(()=>{});
    }
    accept.addEventListener('click',()=>decide('approved'));
    decline.addEventListener('click',()=>{rejection.hidden=false;reason.focus();});
    back.addEventListener('click',()=>{rejection.hidden=true;decline.focus();});
    rejection.addEventListener('submit',event=>{
      event.preventDefault();
      if(!reason.value.trim()){reason.setCustomValidity(reasonLabel);reason.reportValidity();return;}
      decide('rejected');
    });
    card.append(facts,copy,photoLabel,actions,rejection,result);
    queue.append(card);
    if(requested===listingId){
      card.classList.add('rio-review-target');
      requestAnimationFrame(()=>card.scrollIntoView({block:'start'}));
    }
  }
}

async function loadAdminDashboard(){
  if(document.body.classList.contains('listing-intake-only')) return loadAdminListingReviewQueue();
  const data=await apiJson('/api/admin/dashboard');
  mountAdminEvidenceArchive();
  document.getElementById('adminKpiListings').textContent=data.kpis.listings;
  document.getElementById('adminKpiActiveListings').textContent=data.kpis.activeListings;
  document.getElementById('adminKpiBookings').textContent=data.kpis.bookings;
  document.getElementById('adminKpiDisputes').textContent=data.kpis.openDisputes;
  document.getElementById('adminKpiGmv').textContent=money(data.kpis.gmv);

  const supplierBody=document.getElementById('adminSuppliersBody');
  if(supplierBody) supplierBody.innerHTML=(data.suppliers||[]).map(s=>`<tr><td><b>${escapeHtml(s.businessName||s.displayName||s.email)}</b><small>${escapeHtml(s.email)}</small></td><td><span class="status ${escapeHtml(s.status)}">${escapeHtml(s.status)}</span></td><td>${Number(s.listingCount||0)} / ${Number(s.activeListingCount||0)} active</td><td>${s.lastConfirmedAt?escapeHtml(new Date(s.lastConfirmedAt).toLocaleDateString()):'—'}</td><td><button class="mini-action admin-invite-supplier" data-email="${escapeHtml(s.email)}">${s.status==='invited'?'Resend invite':'Send invite'}</button></td></tr>`).join('')||'<tr><td colspan="5">No pre-launch suppliers.</td></tr>';
  document.querySelectorAll('.admin-invite-supplier').forEach(btn=>btn.addEventListener('click',async()=>{await apiJson(`/api/admin/suppliers/${encodeURIComponent(btn.dataset.email)}/invite`,{method:'POST',body:'{}'});showToast('Activation invitation queued','success');await loadAdminDashboard();}));

  document.getElementById('adminListingsBody').innerHTML=data.listings.map(l=>`
    <tr>
      <td><b>${escapeHtml(l.title)}</b><small>${escapeHtml(l.listingId)}</small></td>
      <td>${escapeHtml(l.ownerEmail||'—')}</td>
      <td><span class="status ${escapeHtml(l.moderationStatus)}">${escapeHtml(l.moderationStatus)}</span><small>${escapeHtml(l.lifecycleStatus||'active')} · ${escapeHtml(l.bookingMode||'request')}</small></td>
      <td>
        <div class="moderation-actions">
          <button class="mini-action admin-listing-status" data-id="${escapeHtml(l.listingId)}" data-status="active">Activate</button>
          <button class="mini-action admin-listing-status" data-id="${escapeHtml(l.listingId)}" data-status="paused">Pause</button>
          <button class="mini-action decline admin-listing-status" data-id="${escapeHtml(l.listingId)}" data-status="blocked">Block</button>
        </div>
      </td>
    </tr>`).join('') || '<tr><td colspan="4">No listings.</td></tr>';

  await loadAdminListingReviewQueue();

  document.getElementById('adminDisputesBody').innerHTML=data.disputes.map(d=>`
    <tr>
      <td>${escapeHtml(d.disputeId)}</td>
      <td>${escapeHtml(d.bookingId)}</td>
      <td><b>${escapeHtml(d.reason)}</b><small>${escapeHtml(d.details||'')}</small></td>
      <td>${escapeHtml(d.status)}</td>
      <td>${d.status==='open'?`<button class="mini-action accept resolve-dispute-btn" data-id="${escapeHtml(d.disputeId)}">Resolve</button>`:'—'}</td>
    </tr>`).join('') || '<tr><td colspan="5">No disputes.</td></tr>';

  document.querySelectorAll('.admin-listing-status').forEach(btn=>{
    btn.addEventListener('click',async()=>{
      const reason=btn.dataset.status==='blocked' ? (prompt('Reason for blocking:','')||null) : null;
      await apiJson(`/api/admin/listings/${encodeURIComponent(btn.dataset.id)}/moderation`,{
        method:'POST',body:JSON.stringify({status:btn.dataset.status,reason})
      });
      await loadAdminDashboard();
    });
  });

  document.querySelectorAll('.resolve-dispute-btn').forEach(btn=>{
    btn.addEventListener('click',async()=>{
      const resolution=prompt('Resolution:','Resolved by admin')||'Resolved';
      await apiJson(`/api/admin/disputes/${encodeURIComponent(btn.dataset.id)}/resolve`,{
        method:'POST',body:JSON.stringify({resolution})
      });
      await loadAdminDashboard();
    });
  });
}

document.getElementById('refreshAdminBtn')?.addEventListener('click',loadAdminDashboard);

document.getElementById('adminSupplierForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const payload={email:document.getElementById('adminSupplierEmail').value.trim(),businessName:document.getElementById('adminSupplierBusiness').value.trim()||null,displayName:document.getElementById('adminSupplierName').value.trim()||null,phone:document.getElementById('adminSupplierPhone').value.trim()||null,country:document.getElementById('adminSupplierCountry').value.trim()||null,city:document.getElementById('adminSupplierCity').value.trim()||null};
  const msg=document.getElementById('adminSupplierMsg');
  try{await apiJson('/api/admin/suppliers',{method:'POST',body:JSON.stringify(payload)});msg.textContent='Supplier saved. No invitation was sent.';document.getElementById('adminListingSupplierEmail').value=payload.email;await loadAdminDashboard();}catch(err){msg.textContent=err.message;}
});
document.getElementById('inviteAllReadySuppliersBtn')?.addEventListener('click',async()=>{
  if(!confirm('Send activation invitations to all pre-launch suppliers now?')) return;
  const result=await apiJson('/api/admin/suppliers/invite-ready',{method:'POST',body:'{}'});showToast(`${result.queued} supplier invitations queued`,'success');await loadAdminDashboard();
});
document.getElementById('adminPrelaunchListingForm')?.addEventListener('submit',async e=>{
  e.preventDefault(); const email=document.getElementById('adminListingSupplierEmail').value.trim(); const msg=document.getElementById('adminListingMsg');
  const listing={title:document.getElementById('adminListingTitle').value.trim(),category:document.getElementById('adminListingCategory').value,city:document.getElementById('adminListingCity').value.trim(),country:'LT',quantity:Number(document.getElementById('adminListingQuantity').value||1),priceDay:Number(document.getElementById('adminListingPriceDay').value||0),priceWeek:Number(document.getElementById('adminListingPriceWeek').value||0),deposit:Number(document.getElementById('adminListingDeposit').value||0),bookingMode:document.getElementById('adminListingBookingMode').value,supplierResponseHours:Number(document.getElementById('adminListingResponseHours').value||4),description:document.getElementById('adminListingDescription').value.trim(),delivery:'Pickup only',accommodationDelivery:'no',cancellationPolicy:'moderate'};
  try{await apiJson(`/api/admin/suppliers/${encodeURIComponent(email)}/listings`,{method:'POST',body:JSON.stringify({listing})});msg.textContent='Hidden pre-launch listing saved.';e.currentTarget.reset();document.getElementById('adminListingCity').value='Klaipėda';await loadAdminDashboard();}catch(err){msg.textContent=err.message;}
});


// Supplier can open dispute on live booking.
const v28OpenLiveSupplierOrder=openLiveSupplierOrder;
openLiveSupplierOrder=function(bookingId){
  v28OpenLiveSupplierOrder(bookingId);
  const actions=document.getElementById('supplierOrderActions');
  if(!actions) return;
  const disputeBtn=document.createElement('button');
  disputeBtn.className='secondary';
  disputeBtn.type='button';
  disputeBtn.textContent=uiText('Open dispute');
  disputeBtn.addEventListener('click',async()=>{
    const reason=prompt(uiText('Dispute reason:'),uiText('Damage / missing item / payment issue'));
    if(!reason) return;
    const details=prompt(uiText('Details (optional):'),'')||null;
    try{
      await apiJson('/api/rentals/disputes',{
        method:'POST',
        body:JSON.stringify({bookingId,openedBy:'supplier',reason,details})
      });
      alert(uiText('Dispute opened.'));
      loadAdminDashboard();
    }catch(err){ alert(err.message); }
  });
  actions.appendChild(disputeBtn);
};

setTimeout(()=>loadAdminDashboard().catch(()=>{}),250);


// --- V29: customer "My bookings" end-to-end ---

function rememberCustomerEmail(){
  const email=document.getElementById('email')?.value?.trim();
  if(email) localStorage.setItem('rentinorbit_customer_email',email);
}

bookingForm.addEventListener('submit',rememberCustomerEmail,true);

function renderCustomerBookings(bookings=[]){
  const list=document.getElementById('customerBookingsList');
  if(!list) return;
  if(!bookings.length){
    list.innerHTML='<div class="customer-booking-card">No bookings yet.</div>';
    return;
  }
  list.innerHTML=bookings.map(b=>`
    <div class="customer-booking-card">
      <div class="customer-booking-head">
        <div><small>${escapeHtml(b.bookingId||'')}</small><h3>${escapeHtml(b.title||b.listingTitle||'Rental item')} × ${Number(b.quantity||1)}</h3></div>
        <span class="status ${escapeHtml(b.status||'pending')}">${escapeHtml(window.rentinorbitBookingStatus?.label?.(b)||b.status||'pending')}</span>
      </div>
      ${window.rentinorbitBookingStatus?.render?.(b,{compact:true})||''}
      <div class="customer-booking-grid">
        <div><span>Rental dates</span><b>${escapeHtml(b.startDate||'—')} → ${escapeHtml(b.endDate||'—')}</b></div>
        <div><span>Delivery</span><b>${escapeHtml(b.accommodationName||b.deliveryCity||'—')}</b></div>
        <div><span>Total</span><b>${b.orderValue!=null?money(b.orderValue):'—'}</b></div>
        <div><span>Payment</span><b>${escapeHtml(window.customerBookingPaymentCopy(b))}</b></div>
      </div><div class="v127-booking-state"><div><small>Next action</small><strong>${escapeHtml(window.customerBookingNextAction(b))}</strong></div><div><small>Security deposit</small><strong>${escapeHtml(window.customerBookingDepositCopy(b))}</strong></div></div>
    </div>`).join('');
}

async function loadCustomerBookings(){
  const list=document.getElementById('customerBookingsList');
  if(!list) return;

  list.innerHTML='<div class="customer-booking-card">Loading…</div>';

  if(currentServerUser){
    try{
      const data=await apiJson('/api/customer/bookings');
      renderCustomerBookings(data.bookings||[]);
      return data.bookings||[];
    }catch(err){
      list.innerHTML=`<div class="customer-booking-card">${escapeHtml(err.message||'Could not load bookings')}</div>`;
      return [];
    }
  }

  const email=document.getElementById('customerBookingsEmail')?.value?.trim()
    || localStorage.getItem('rentinorbit_customer_email') || '';
  if(!email){
    list.innerHTML='<div class="customer-booking-card">Sign in to see bookings on every device, or enter the email used for a guest booking.</div>';
    return [];
  }

  document.getElementById('customerBookingsEmail').value=email;
  localStorage.setItem('rentinorbit_customer_email',email);

  // Guest history is intentionally not exposed by email alone.
  // Existing access-token links remain the secure way to open guest bookings.
  list.innerHTML='<div class="customer-booking-card">For privacy, guest bookings are opened from their secure booking link. Sign in to keep your full booking history across devices.</div>';
  return [];
}
document.getElementById('loadCustomerBookingsBtn')?.addEventListener('click',loadCustomerBookings);
document.getElementById('refreshCustomerBookingsBtn')?.addEventListener('click',loadCustomerBookings);

const rememberedCustomerEmail=localStorage.getItem('rentinorbit_customer_email');
if(rememberedCustomerEmail && document.getElementById('customerBookingsEmail')){
  document.getElementById('customerBookingsEmail').value=rememberedCustomerEmail;
  setTimeout(()=>loadCustomerBookings(),300);
}

// Refresh customer bookings after review submission.
document.getElementById('reviewForm')?.addEventListener('submit',()=>{
  setTimeout(()=>loadCustomerBookings().catch(()=>{}),150);
});


// --- V30: real listing photo upload + gallery + favorites ---
let pendingListingPhotoUrls=[];

async function fileToDataUrl(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=reject;
    reader.readAsDataURL(file);
  });
}

async function uploadListingPhotos(files,isCurrent){
  const selected=[...files];
  if(selected.length<2||selected.length>5)
    throw new Error('Privaloma pasirinkti nuo 2 iki 5 nuotraukų.');
  const urls=[];
  for(const file of selected){
    if(!isCurrent())return [];
    const dataUrl=await fileToDataUrl(file);
    if(!isCurrent())return [];
    const result=await apiJson('/api/uploads/image',{
      method:'POST',
      body:JSON.stringify({dataUrl,fileName:file.name})
    });
    urls.push(result.url);
  }
  return urls;
}

document.getElementById('listingPhotos')?.addEventListener('change',async e=>{
  const input=e.target;
  const generation=++listingPhotoGeneration;
  const isCurrent=()=>generation===listingPhotoGeneration;
  const preview=document.getElementById('listingPhotoPreview');
  pendingListingPhotoUrls=[];
  preview.textContent=window.RentInOrbitI18n?.t?.('Uploading photos…')||'Įkeliamos nuotraukos…';
  input.dataset.uploading='true';
  try{
    const urls=await uploadListingPhotos(input.files,isCurrent);
    if(!isCurrent())return;
    pendingListingPhotoUrls=urls;
    preview.innerHTML=pendingListingPhotoUrls.map(url=>`<img src="${escapeHtml(url)}" alt="">`).join('');
  }catch(err){
    if(!isCurrent())return;
    pendingListingPhotoUrls=[];
    preview.textContent=err.message||'Nuotraukų įkelti nepavyko.';
  }finally{
    if(isCurrent())input.dataset.uploading='false';
  }
});



function favoriteIds(){
  try{return JSON.parse(localStorage.getItem('rentinorbit_favorites')||'[]');}
  catch{return [];}
}
function isFavorite(id){ return favoriteIds().map(String).includes(String(id)); }
function toggleFavorite(id){
  let ids=favoriteIds().map(String);
  const sid=String(id);
  ids=ids.includes(sid)?ids.filter(x=>x!==sid):[...ids,sid];
  localStorage.setItem('rentinorbit_favorites',JSON.stringify(ids));
  return ids.includes(sid);
}

const v30RenderListings=renderUniversalListings;
renderUniversalListings=function(items=loadUniversalListings()){
  v30RenderListings(items);
  const cards=[...document.querySelectorAll('.listing-card')];
  cards.forEach((card,idx)=>{
    const listing=items[idx];
    if(!listing) return;

    if(listing.coverPhoto && !card.querySelector('.listing-card-cover')){
      const img=document.createElement('img');
      img.className='listing-card-cover';
      img.src=listing.coverPhoto;
      img.alt=listing.title;
      card.prepend(img);
    }

    if(!card.querySelector('.favorite-btn')){
      const fav=document.createElement('button');
      fav.type='button';
      fav.className='favorite-btn'+(isFavorite(listing.id)?' active':'');
      fav.textContent=isFavorite(listing.id)?'♥':'♡';
      fav.title='Save to favorites';
      fav.addEventListener('click',()=>{
        const active=toggleFavorite(listing.id);
        fav.classList.toggle('active',active);
        fav.textContent=active?'♥':'♡';
      });
      card.appendChild(fav);
    }
  });
};

const v30OpenListingDetail=openListingDetail;
openListingDetail=async function(listingId){
  await v30OpenListingDetail(listingId);
  const listing=loadUniversalListings().find(l=>String(l.id)===String(listingId));
  if(!listing?.photos?.length) return;

  const content=document.getElementById('listingDetailContent');
  if(!content || content.querySelector('.listing-detail-gallery')) return;

  const gallery=document.createElement('div');
  gallery.className='listing-detail-gallery';
  gallery.innerHTML=listing.photos
    .map(url=>safeImageUrl(url))
    .filter(Boolean)
    .map(url=>`<img src="${escapeHtml(url)}" alt="${escapeHtml(listing.title)}" loading="lazy" decoding="async">`)
    .join('');
  content.prepend(gallery);
};

setTimeout(()=>renderUniversalListings(),150);


// --- V31: server-backed authentication and listing persistence ---
let serverUser=null;
// Canonical account alias used by later customer/search/booking features.
// Keep it synchronized with serverUser to avoid cross-version runtime regressions.

async function refreshServerUser(){
  try{
    const data=await apiJson('/api/auth/me');
    serverUser=data.user||null;
  }catch{
    serverUser=null;
  }
  currentServerUser=serverUser;
  if(activeCheckoutOwner!==null&&activeCheckoutOwner!==checkoutOwner())invalidateCheckout();
  prefillBookingFromAccount();

  document.body.classList.toggle('is-admin',serverUser?.role==='admin');
  const activeUser=serverUser||currentServerUser||null;
  document.body.classList.toggle('rio-authenticated',!!activeUser);
  document.body.classList.toggle('rio-supplier',activeUser?.role==='supplier');
  document.body.classList.toggle('rio-customer',activeUser?.role==='customer');
  const hasGuestBooking=Object.keys(bookingAccessMap?.()||{}).length>0;
  document.body.classList.toggle('rio-guest-booking',hasGuestBooking);
  const identityDialog=document.getElementById('personalSettingsDialog');
  if(identityDialog?.open&&identityDialog.dataset.owner!==String(activeUser?.userId||'')){
    identityDialog.close();
    identityDialog.querySelector('[data-personal-identity]').textContent='';
  }
  const bookingsBtn=document.getElementById('myBookingsBtn');
  if(bookingsBtn) bookingsBtn.hidden=!(activeUser||hasGuestBooking);
  document.getElementById('moreNotificationsBtn')?.toggleAttribute('hidden',!activeUser);
  document.dispatchEvent(new CustomEvent('rentinorbit:auth-ui-updated',{detail:{authenticated:!!activeUser,role:activeUser?.role||null,hasGuestBooking}}));

  if(serverUser){
    localStorage.setItem('rentinorbit_server_user',JSON.stringify(serverUser));
  }else{
    localStorage.removeItem('rentinorbit_server_user');
  }

  return serverUser;
}

currentSupplier=function(){
  if(serverUser && ['supplier','admin'].includes(serverUser.role)){
    return {
      id:serverUser.userId,
      email:serverUser.email,
      businessName:serverUser.businessName||serverUser.displayName||'Supplier',
      contactName:serverUser.displayName||'',
      country:serverUser.country||'LT',
      city:serverUser.city||'',
      role:serverUser.role
    };
  }
  try{
    const cached=JSON.parse(localStorage.getItem('rentinorbit_server_user')||'null');
    if(cached && ['supplier','admin'].includes(cached.role)){
      return {
        id:cached.userId,email:cached.email,
        businessName:cached.businessName||cached.displayName||'Supplier',
        contactName:cached.displayName||'',country:cached.country||'LT',
        city:cached.city||'',role:cached.role
      };
    }
  }catch{}
  return null;
};

async function serverLogin(email,password){
  const data=await apiJson('/api/auth/login',{
    method:'POST',
    body:JSON.stringify({email,password})
  });
  serverUser=data.user;
  currentServerUser=serverUser;
  await refreshServerUser();
  refreshAuthUI();
  return data.user;
}

let supplierAccountRiskPending=null;
async function ensureSupplierAccountRisk(){
  const owner=stripeStatusOwner();
  if(supplierAccountRiskPending)return supplierAccountRiskPending;
  supplierAccountRiskPending=(async()=>{
    const status=await apiJson('/api/supplier/account-risk-status');
    if(owner!==stripeStatusOwner())throw Error('Supplier session changed');
    if(status.accepted)return;
    const consent=await collectSupplierAccountRisk();
    if(owner!==stripeStatusOwner())throw Error('Supplier session changed');
    if(!consent)throw Error('Nuomotojo atsakomybės sąlygos nepatvirtintos.');
    await apiJson('/api/supplier/account-risk-consent',{method:'POST',body:JSON.stringify(consent)});
  })();
  try{return await supplierAccountRiskPending;}finally{supplierAccountRiskPending=null;}
}
async function collectSupplierAccountRisk(endpoint='/api/supplier/account-risk-terms',heading='Nuomotojo atsakomybės patvirtinimas',count=4){
  const terms=await apiJson(endpoint);
  if(!Array.isArray(terms.statements)||terms.statements.length!==count)throw Error('Nuomotojo sąlygos nepasiekiamos.');
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(540px,92vw);max-height:85vh;overflow:auto;padding:24px;border:1px solid #aaa;border-radius:12px;background:#fff;color:#172019';
    const form=document.createElement('form'),h=document.createElement('h2');
    h.textContent=heading;form.append(h);
    const boxes=terms.statements.map(statement=>{
      const label=document.createElement('label');label.style.cssText='display:flex;gap:10px;align-items:flex-start;margin:16px 0';
      const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.required=true;
      label.append(checkbox,document.createTextNode(statement));form.append(label);return checkbox;
    });
    const back=document.createElement('button');back.type='button';back.textContent='Grįžti';
    const submit=document.createElement('button');submit.type='submit';submit.textContent='Patvirtinti';submit.className='primary';submit.disabled=true;
    boxes.forEach(box=>box.addEventListener('change',()=>{submit.disabled=!boxes.every(x=>x.checked)}));
    form.append(back,submit);dialog.append(form);document.body.append(dialog);
    let result=null;
    form.addEventListener('submit',e=>{e.preventDefault();if(!boxes.every(x=>x.checked))return;result={version:terms.version,answers:boxes.map(x=>x.checked)};dialog.close();});
    back.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{dialog.remove();resolve(result)},{once:true});dialog.showModal();
  });
}
async function serverRegister(payload){
  if(payload.role!=='customer'){
    const supplierAccountRisk=await collectSupplierAccountRisk();
    if(!supplierAccountRisk)return null;
    payload={...payload,supplierAccountRisk};
  }
  const data=await apiJson('/api/auth/register',{
    method:'POST',
    body:JSON.stringify(payload)
  });
  serverUser=data.user;
  currentServerUser=serverUser;
  await refreshServerUser();
  refreshAuthUI();
  return data.user;
}

async function initializeSupplierInvitation(){
  const token=new URLSearchParams(location.search).get('supplier_invite');
  if(!token) return;
  const modal=document.getElementById('supplierActivationModal'), summary=document.getElementById('supplierActivationSummary');
  try{
    const data=await apiJson(`/api/supplier/activation/${encodeURIComponent(token)}`);
    if(summary) summary.textContent=`${data.supplier.businessName||data.supplier.displayName||data.supplier.email}: ${data.listingCount} ${uiText('prepared listings. Activate the account, then confirm availability before anything becomes public.')}`;
    modal?.classList.add('open'); modal?.setAttribute('aria-hidden','false');
    const form=document.getElementById('supplierActivationForm');
    form?.addEventListener('submit',async e=>{
      e.preventDefault(); const msg=document.getElementById('supplierActivationMsg');
      try{const supplierAccountRisk=await collectSupplierAccountRisk();if(!supplierAccountRisk)return;const result=await apiJson('/api/supplier/activation',{method:'POST',body:JSON.stringify({supplierAccountRisk,token,password:document.getElementById('supplierActivationPassword').value,termsAccepted:document.getElementById('supplierActivationTerms')?.checked===true})});serverUser=result.user;currentServerUser=result.user;localStorage.setItem('rentinorbit_server_user',JSON.stringify(result.user));msg.textContent=uiText('Account activated. Now confirm that your prepared listings are still available.');await hydrateListingsFromServer();setTimeout(()=>{modal?.classList.remove('open');location.href='/?view=supplier-listings&confirm-prelaunch=1';},700);}catch(err){msg.textContent=err.message;}
    });
  }catch(err){if(summary) summary.textContent=err.message;modal?.classList.add('open');}
}
setTimeout(()=>initializeSupplierInvitation(),100);

async function serverLogout(){
  invalidateCheckout();
  try{await apiJson('/api/auth/logout',{method:'POST',body:'{}'});}catch{}
  serverUser=null;
  currentServerUser=null;
  stripeStatusRequest++;
  stripeStatusLastOwner=null;
  applyStripeLiveStatus(null);
  localStorage.removeItem('rentinorbit_server_user');
  refreshAuthUI();
  document.body.classList.remove('is-admin');
}

// Capture existing supplier login form and use backend.
document.getElementById('supplierLoginForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  e.stopImmediatePropagation();
  const email=e.currentTarget.querySelector('input[type="email"]')?.value?.trim()||'';
  const password=e.currentTarget.querySelector('input[type="password"]')?.value||'';
  try{
    await serverLogin(email,password);
    document.getElementById('supplierAuthModal')?.classList.remove('open');
    await hydrateListingsFromServer();
    if(serverUser?.role==='admin') loadAdminDashboard().catch(()=>{});
  }catch(err){
    alert(err.message);
  }
}, true);

// Capture supplier registration.
document.getElementById('supplierRegisterForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  e.stopImmediatePropagation();
  const form=e.currentTarget;
  const inputs=[...form.querySelectorAll('input')];
  const email=form.querySelector('input[type="email"]')?.value?.trim()||'';
  const password=form.querySelector('input[type="password"]')?.value||'';
  const textValues=inputs.filter(i=>i.type==='text').map(i=>i.value.trim()).filter(Boolean);
  try{
    await serverRegister({
      email,password,role:'supplier',
      displayName:textValues[1]||textValues[0]||'Supplier',
      businessName:textValues[0]||'Rental business'
    });
    document.getElementById('supplierAuthModal')?.classList.remove('open');
    await hydrateListingsFromServer();
  }catch(err){alert(err.message);}
}, true);

// Capture logout buttons that exist in the old frontend.
document.addEventListener('click',e=>{
  const target=e.target;
  if(target?.id==='logoutBtn' || target?.dataset?.action==='logout'){
    e.preventDefault();
    e.stopImmediatePropagation();
    serverLogout();
  }
}, true);

let catalogRequestSequence=0;
async function hydrateListingsFromServer(){
  const request=++catalogRequestSequence;
  try{
    const data=await apiJson('/api/listings');
    const listings=purgeLegacyDemoListings(Array.isArray(data.listings)?data.listings:[]);
    if(request!==catalogRequestSequence)return loadUniversalListings();
    saveUniversalListings(listings);
    populateUniversalCities({preserve:true});
    const catalog=loadUniversalListings();
    const localMode=document.querySelector('.search-mode-tab.active')?.dataset.searchMode!=='trip';
    const visible=localSearchSubmitted&&localMode?filterLocalSearchListings(catalog):catalog;
    if(localSearchSubmitted&&localMode)void renderLocalSearchResults();
    else renderGeoAwareListings(visible);
    return catalog;
  }catch{
    return loadUniversalListings();
  }
}

// Enhance auth UI to show role and protect supplier sections.
const v31RefreshAuthUI=refreshAuthUI;
refreshAuthUI=function(){
  v31RefreshAuthUI();
  const supplier=currentSupplier();
  const authBtn=document.getElementById('supplierAuthBtn');
  if(authBtn && supplier){
    const accountName=supplier.businessName||supplier.displayName||supplier.email||'Account';
    authBtn.innerHTML=`${escapeHtml(accountName)} <span class="auth-role-badge">${supplier.role||'supplier'}</span>`;
  }else if(authBtn && serverUser?.role==='customer'){
    const accountName=serverUser.displayName||serverUser.email||'Account';
    authBtn.innerHTML=`${escapeHtml(accountName)} <span class="auth-role-badge">customer</span>`;
    authBtn.onclick=()=>document.getElementById('myBookingsBtn')?.click();
  }else if(authBtn && !serverUser){
    authBtn.textContent='Log in';
    authBtn.onclick=()=>openAuth('login');
  }
  document.body.classList.toggle('is-admin',serverUser?.role==='admin');
};

// Admin loader now only attempts when admin.
const v31LoadAdminDashboard=loadAdminDashboard;
loadAdminDashboard=async function(){
  if(serverUser?.role!=='admin') return;
  return v31LoadAdminDashboard();
};

(async()=>{
  await Promise.all([refreshServerUser(),hydrateListingsFromServer()]);
  refreshAuthUI();
  if(serverUser?.role==='admin') loadAdminDashboard().catch(()=>{});
})();


// --- V32: persistent Stripe Connect + booking PaymentIntent ---
let stripeClient=null;
let stripeElements=null;
let activePaymentToken=null;
let activePaymentBookingId=null;
let activePaymentPreauthorization=false;
let activePaymentStage=null;
let p2PaymentMount=null;
let p2PaymentGeneration=0;
let p2PaymentOwner=null;
document.addEventListener('rentinorbit:auth-ui-updated',()=>{
  if(p2PaymentOwner===null||p2PaymentOwner===checkoutOwner())return;
  p2PaymentGeneration++;p2PaymentMount?.destroy();p2PaymentMount=null;
  stripeClient=null;stripeElements=null;activePaymentToken=null;activePaymentBookingId=null;
  const panel=document.getElementById('securePaymentPanel');
  if(panel){panel.hidden=true;panel.setAttribute('aria-hidden','true');}
});
const sctDepositCopy={
  lt:['Užstato rezervavimas kortelėje','Pirmiausia patvirtinkite užstato rezervavimą. Nuomą apmokėsite atskirai.','Rezervuoti užstatą'],
  en:['Card deposit hold','Authorize the deposit first. You will pay for the rental separately.','Authorize deposit'],
  es:['Retención del depósito en la tarjeta','Autoriza primero el depósito. Pagarás el alquiler por separado.','Autorizar depósito'],
  de:['Kaution auf der Karte reservieren','Autorisiere zuerst die Kaution. Die Miete bezahlst du separat.','Kaution autorisieren'],
  ru:['Блокировка залога на карте','Сначала подтвердите блокировку залога. Аренду вы оплатите отдельно.','Заблокировать залог']
};

function demoPaymentCopy(){
  const lang=(document.documentElement.lang||'lt').slice(0,2);
  const copy={
    lt:{title:'DEMO mokėjimas',note:'Tai testinis mokėjimas. Jokie tikri pinigai nebus nuskaičiuoti.',scenario:'Scenarijus',ok:'Sėkmingas mokėjimas',fail:'Atmesta kortelė',pay:'Apmokėti testiniu mokėjimu',processing:'Vykdomas testinis mokėjimas…',paid:'Testinis mokėjimas sėkmingas. Tikri pinigai nenuskaičiuoti.',declined:'Testinis mokėjimas atmestas.',deposit:'Užstatas autorizuotas testiniu režimu — jis nėra nurašytas.'},
    en:{title:'DEMO payment',note:'This is a test payment. No real money will be charged.',scenario:'Scenario',ok:'Successful payment',fail:'Declined card',pay:'Pay with demo payment',processing:'Processing demo payment…',paid:'Demo payment succeeded. No real money was charged.',declined:'Demo payment was declined.',deposit:'Security deposit authorized in demo mode — it was not charged.'},
    es:{title:'Pago DEMO',note:'Este es un pago de prueba. No se cobrará dinero real.',scenario:'Escenario',ok:'Pago correcto',fail:'Tarjeta rechazada',pay:'Pagar en modo demo',processing:'Procesando pago demo…',paid:'Pago demo completado. No se cobró dinero real.',declined:'El pago demo fue rechazado.',deposit:'Depósito autorizado en modo demo — no se ha cobrado.'},
    de:{title:'DEMO-Zahlung',note:'Dies ist eine Testzahlung. Es wird kein echtes Geld belastet.',scenario:'Szenario',ok:'Erfolgreiche Zahlung',fail:'Karte abgelehnt',pay:'Demo-Zahlung ausführen',processing:'Demo-Zahlung wird verarbeitet…',paid:'Demo-Zahlung erfolgreich. Es wurde kein echtes Geld belastet.',declined:'Demo-Zahlung wurde abgelehnt.',deposit:'Kaution im Demo-Modus autorisiert — nicht belastet.'},
    ru:{title:'ДЕМО-платёж',note:'Это тестовый платёж. Реальные деньги не списываются.',scenario:'Сценарий',ok:'Успешный платёж',fail:'Карта отклонена',pay:'Оплатить в демо-режиме',processing:'Выполняется демо-платёж…',paid:'Демо-платёж успешен. Реальные деньги не списаны.',declined:'Демо-платёж отклонён.',deposit:'Залог авторизован в демо-режиме — деньги не списаны.'}
  };
  return copy[lang]||copy.en;
}

async function confirmDemoPayment(outcome='succeeded'){
  const state=document.getElementById('stripePaymentState');
  const copy=demoPaymentCopy();
  const btn=document.getElementById('confirmDemoPaymentBtn');
  if(btn)btn.disabled=true;
  if(state)state.textContent=copy.processing;
  try{
    const result=await apiJson('/api/payments/demo/confirm',{method:'POST',body:JSON.stringify({bookingId:activePaymentBookingId,paymentToken:activePaymentToken,outcome})});
    if(state)state.textContent=`${copy.paid}${result.deposit?.status==='authorized'?` ${copy.deposit}`:''}`;
    document.getElementById('v103PaymentStep')?.classList.add('done');
    loadCustomerBookings?.().catch?.(()=>{});
    document.dispatchEvent(new CustomEvent('rentinorbit:demo-payment-completed',{detail:result}));
  }catch(err){
    if(state)state.textContent=err.message||copy.declined;
    if(btn)btn.disabled=false;
  }
}

function loadStripeJs(){
  return new Promise((resolve,reject)=>{
    if(window.Stripe) return resolve();
    const existing=document.querySelector('script[data-rentinorbit-stripe]');
    if(existing){
      existing.addEventListener('load',resolve,{once:true});
      existing.addEventListener('error',reject,{once:true});
      return;
    }
    const s=document.createElement('script');
    s.src='https://js.stripe.com/v3/';
    s.async=true;
    s.dataset.rentinorbitStripe='1';
    s.onload=resolve;
    s.onerror=()=>reject(new Error('Could not load Stripe.js'));
    document.head.appendChild(s);
  });
}

async function prepareStripePayment(bookingId,paymentToken){
  const generation=++p2PaymentGeneration;
  p2PaymentOwner=checkoutOwner();
  const current=()=>generation===p2PaymentGeneration&&p2PaymentOwner===checkoutOwner();
  p2PaymentMount?.destroy();p2PaymentMount=null;
  stripeClient=null;stripeElements=null;
  window.rioP2Cards?.checkout({hide:true});

  const panel=document.getElementById('securePaymentPanel');
  const message=document.getElementById('securePaymentMessage');
  const state=document.getElementById('stripePaymentState');
  const breakdown=document.getElementById('paymentBreakdown');

  activePaymentBookingId=bookingId;
  activePaymentToken=paymentToken;

  /* STAGING_TERMINAL_PAYMENT_GUARD_V1 */
  try{
    const truthUrl='/api/customer/bookings/'+encodeURIComponent(bookingId)+(paymentToken?('?accessToken='+encodeURIComponent(paymentToken)):'');
    const truth=await apiJson(truthUrl,{cache:'no-store'});
    if(!current())return;
    const truthBooking=truth?.booking||truth||{};
    const truthStatus=String(truthBooking?.status||'').toLowerCase();
    const truthPayment=String(truthBooking?.paymentStatus||truthBooking?.payment_status||'').toLowerCase();
    if(['cancelled','declined','expired'].includes(truthStatus) || truthPayment==='refunded'){
      if(panel){
        panel.hidden=true;
        panel.style.display='none';
        panel.setAttribute('aria-hidden','true');
      }
      if(message) message.textContent='';
      if(state) state.textContent='';
      try{
        const cleanUrl=new URL(window.location.href);
        cleanUrl.searchParams.delete('pay');
        window.history.replaceState({},'',cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);
      }catch{}
      return;
    }
  }catch(err){
    console.warn('terminal payment guard truth check failed',err?.message||err);
  }

  try{
    const config=await apiJson('/api/config');
    if(!current())return;
    const intent=await apiJson('/api/payments/create-intent',{
      method:'POST',
      body:JSON.stringify({bookingId,paymentToken})
    });

    if(!current())return;
    activePaymentPreauthorization=!!intent.preauthorization;
    activePaymentStage=intent.paymentStage||null;
    if(intent.demo || config.demoPaymentsEnabled){
      const copy=demoPaymentCopy();
      const container=document.getElementById('stripePaymentElement');
      const confirmStripe=document.getElementById('confirmStripePaymentBtn');
      if(confirmStripe)confirmStripe.hidden=true;
      breakdown.innerHTML=`
        <div><span>Customer total</span><b>${money(intent.amount)}</b></div>
        <div><span>Platform fee</span><b>${money(intent.platformFee)}</b></div>
        <div><span>Supplier share</span><b>${money(intent.supplierAmount)}</b></div>
        ${Number(intent.securityDeposit||0)>0?`<div><span>Security deposit hold</span><b>${money(intent.securityDeposit)}</b></div>`:''}`;
      panel.hidden=false;
      message.innerHTML=`<strong>${copy.title}</strong><br>${copy.note}`;
      state.textContent='';
      container.innerHTML=`<div class="demo-payment-box"><label>${copy.scenario}<select id="demoPaymentScenario"><option value="succeeded">${copy.ok}</option><option value="failed">${copy.fail}</option></select></label><button type="button" class="primary" id="confirmDemoPaymentBtn">${copy.pay}</button></div>`;
      container.querySelector('#confirmDemoPaymentBtn')?.addEventListener('click',()=>confirmDemoPayment(container.querySelector('#demoPaymentScenario')?.value||'succeeded'));
      return;
    }

    if(!config.stripeConfigured || !config.stripePublishableKey){
      panel.hidden=false;
      message.textContent='Booking created. Stripe payment is not configured on this server yet.';
      state.textContent='Payment setup is incomplete. Please contact RentInOrbit support.';
      document.getElementById('confirmStripePaymentBtn').hidden=true;
      return;
    }

    // Do not remount Stripe PaymentElement for an already succeeded or
    // processing intent: the customer must never be prompted to pay twice.
    if(intent.status==='succeeded' || intent.status==='processing'){
      panel.hidden=false;
      message.textContent=intent.status==='succeeded'
        ? 'Stripe patvirtino, kad nuomos mokėjimas atliktas.'
        : 'Stripe vis dar apdoroja mokėjimą.';
      state.textContent=intent.status==='succeeded'
        ? 'Papildomai mokėti nereikia. Užsakymo būsena bus atnaujinta.'
        : 'Dar kartą nemokėkite. Patikrinkite užsakymo būseną vėliau.';
      const container=document.getElementById('stripePaymentElement');
      if(container)container.innerHTML='';
      document.getElementById('confirmStripePaymentBtn').hidden=true;
      return;
    }
    if(intent.preauthorization && intent.status==='requires_capture'){
      panel.hidden=false;
      message.textContent='Mokėjimo suma rezervuota kortelėje. Toliau laukiama nuomotojo patvirtinimo.';
      state.textContent='Papildomai mokėti nereikia.';
      document.getElementById('confirmStripePaymentBtn').hidden=true;
      return;
    }
    await loadStripeJs();
    if(!current())return;
    if(intent.paymentFlow==='separate_charges_and_transfers'){
      if(intent.stripeAccountId)throw new Error('Platform payment must not use a connected account context');
      stripeClient=Stripe(config.stripePublishableKey);
    }else{
      if(!intent.stripeAccountId) throw new Error('Supplier Stripe account context is missing');
      stripeClient=Stripe(config.stripePublishableKey,{stripeAccount:intent.stripeAccountId});
    }
    const useSavedCards=config.testCardWalletEnabled===true&&String(config.stripePublishableKey).startsWith('pk_test_')&&
      intent.paymentFlow==='separate_charges_and_transfers'&&activePaymentStage!=='deposit'&&intent.customerSessionClientSecret;
    stripeElements=stripeClient.elements(useSavedCards
      ?{clientSecret:intent.clientSecret,customerSessionClientSecret:intent.customerSessionClientSecret}
      :{clientSecret:intent.clientSecret});

    const container=document.getElementById('stripePaymentElement');
    container.innerHTML='';
    const paymentElement=stripeElements.create('payment');
    paymentElement.mount('#stripePaymentElement');
    p2PaymentMount=paymentElement;
    window.rioP2Cards?.checkout({deposit:activePaymentStage==='deposit',unavailable:intent.savedCardsUnavailable===true});

    const depositCopy=sctDepositCopy[document.documentElement.lang]||sctDepositCopy.en;
    breakdown.innerHTML=activePaymentStage==='deposit'?`<div><span>${depositCopy[0]}</span><b>${money(intent.amount)}</b></div>`:`
      <div><span>Customer total</span><b>${money(intent.amount)}</b></div>
      <div><span>Platform fee</span><b>${money(intent.platformFee)}</b></div>
      <div><span>${intent.paymentFlow==='separate_charges_and_transfers'?'Nuomotojo dalis (Stripe kaštus dengia platforma)':'Supplier share'}</span><b>${money(intent.supplierAmount)}</b></div>`;
    panel.hidden=false;
    message.textContent=activePaymentStage==='deposit'?depositCopy[1]:intent.preauthorization
      ? 'Patvirtinkite kortelę dabar. Nuomos mokestis bus tik rezervuotas; nuskaičiavimas įvyks automatiškai nuomotojui patvirtinus.'
      : 'Saugiai apmokėkite nuomą per Stripe.';
    state.textContent='';
    const paymentButton=document.getElementById('confirmStripePaymentBtn');
    paymentButton.hidden=false;
    paymentButton.disabled=false;
    paymentButton.textContent=activePaymentStage==='deposit'?depositCopy[2]:intent.preauthorization?'Rezervuoti nuomos sumą kortelėje':'Apmokėti nuomą';
  }catch(err){
    if(!current())return;
    panel.hidden=false;
    message.textContent=window.rioSelfServiceText('paymentUnavailable');
    state.textContent=window.rioP2PaymentText?.error(err,activePaymentStage,'initialize')||window.rioSelfServiceText('paymentUnavailable');
    document.getElementById('confirmStripePaymentBtn').hidden=true;
  }
}

// Stripe may report succeeded before the asynchronous booking webhook is saved.
// Refresh the renter's card from the server; never infer paid solely from Stripe.js.
async function refreshRenterBookingAfterPayment(bookingId,token){
  const state=document.getElementById('stripePaymentState');
  const cardSelector='.customer-booking-card[data-booking-id]';
  const fromServer='/api/customer/bookings/'+encodeURIComponent(bookingId)+(token?'?accessToken='+encodeURIComponent(token):'');
  for(let attempt=0;attempt<12;attempt++){
    try{
      const data=await apiJson(fromServer,{cache:'no-store'});
      const b=data?.booking||{};
      const payment=String(b.paymentStatus||b.payment_status||'').toLowerCase();
      if(payment==='paid'||payment==='succeeded'){
        if(state)state.textContent='Mokėjimas patvirtintas. Tikrinama nuomos sutartis ir išdavimo kodas…';
        await loadUnifiedCustomerBookings();
        const card=[...document.querySelectorAll(cardSelector)].find(el=>el.dataset.bookingId===bookingId);
        if(card){
          card.scrollIntoView({behavior:'smooth',block:'center'});
          // The renter must personally accept their contract before any code is issued.
          if(typeof syncRenterTrustButton==='function')await syncRenterTrustButton(card);
          await new Promise(resolve=>setTimeout(resolve,150));
          const accept=card.querySelector('[data-rio-trust-renter="accept"]');
          const pickup=card.querySelector('[data-rio-trust-renter="pickup"]');
          const nextAction=accept
            ? 'Mokėjimas atliktas. Patvirtinkite nuomos sutartį savo užsakyme, kad galėtumėte gauti išdavimo kodą.'
            : pickup?'Mokėjimas atliktas. Spauskite „Gauti išdavimo kodą“ prie savo užsakymo.'
            : 'Mokėjimas atliktas. Jei kodo veiksmo nematote, patikrinkite sutarties būseną.';
          const notification=document.createElement('p');
          notification.className='rio-renter-postpayment-notice';
          notification.setAttribute('role','status');
          notification.textContent=nextAction;
          (card.querySelector('.customer-booking-actions')||card).prepend(notification);
          if(state)state.textContent=nextAction;
        }
        return;
      }
      if(['failed','refunded','cancelled'].includes(payment)){
        if(state)state.textContent='Mokėjimo būsena serveryje: '+payment+'. Nevykdykite pakartotinio mokėjimo nepatikrinę užsakymo.';
        return;
      }
    }catch(err){
      if(attempt===11&&state)state.textContent='Stripe pranešė apie mokėjimo patvirtinimą, tačiau užsakymo duomenų nepavyko patikrinti. Dar kartą nemokėkite.';
    }
    await new Promise(resolve=>setTimeout(resolve,1500));
  }
  if(state)state.textContent='Stripe patvirtino mokėjimą. Laukiama, kol serveris atnaujins užsakymą. Dar kartą nemokėkite; patikrinkite užsakymą vėliau.';
}

document.getElementById('confirmStripePaymentBtn')?.addEventListener('click',async()=>{
  if(!stripeClient||!stripeElements) return;
  const btn=document.getElementById('confirmStripePaymentBtn');
  const state=document.getElementById('stripePaymentState');
  btn.disabled=true;
  const generation=p2PaymentGeneration;
  state.textContent=activePaymentPreauthorization?'Rezervuojama suma kortelėje…':'Vykdomas mokėjimas…';

  try{
    const {error,paymentIntent}=await stripeClient.confirmPayment({
      elements:stripeElements,
      confirmParams:{return_url:window.location.href},
      redirect:'if_required'
    });
    if(generation!==p2PaymentGeneration)return;
    if(error){
      state.textContent=window.rioP2PaymentText?.error(error,activePaymentStage,'confirm')||window.rioSelfServiceText('paymentUnavailable');
      btn.disabled=false;
    }else if(activePaymentStage==='deposit'&&paymentIntent?.status==='requires_capture'){
      btn.hidden=true;
      await prepareStripePayment(activePaymentBookingId,activePaymentToken);
    }else if(activePaymentPreauthorization && paymentIntent?.status==='requires_capture'){
      state.textContent='Suma rezervuota. Laukiama nuomotojo patvirtinimo. Daugiau mokėti nereikia.';
      btn.hidden=true;
    }else if(paymentIntent?.status==='succeeded'){
      state.textContent='Stripe patvirtino mokėjimą. Atnaujinami užsakymo duomenys…';
      btn.hidden=true;
      await refreshRenterBookingAfterPayment(activePaymentBookingId,activePaymentToken);
    }else{
      state.textContent=uiText('Payment is processing. Do not pay again.');
      btn.disabled=true;
    }
  }catch(err){
    if(generation!==p2PaymentGeneration)return;
    state.textContent=window.rioP2PaymentText?.error(err,activePaymentStage,'confirm')||window.rioSelfServiceText('paymentUnavailable');
    btn.disabled=true;
  }
});

// Attach payment initialization to the latest booking success.
const rentinorbitPaymentWatchers=new Map();
async function waitForSupplierApprovalThenPay(bookingId,paymentToken){
  if(!bookingId||!paymentToken||rentinorbitPaymentWatchers.has(bookingId))return;
  let attempts=0;
  const tick=async()=>{
    attempts++;
    try{
      const truth=await apiJson(`/api/customer/bookings/${encodeURIComponent(bookingId)}?accessToken=${encodeURIComponent(paymentToken)}`,{cache:'no-store'});
      const status=String(truth?.booking?.status||'pending').toLowerCase();
      if(status==='confirmed'){
        rentinorbitPaymentWatchers.delete(bookingId);
        await prepareStripePayment(bookingId,paymentToken);
        return;
      }
      if(['declined','cancelled','expired'].includes(status)){rentinorbitPaymentWatchers.delete(bookingId);return;}
    }catch(_){}
    if(attempts<720){
      const t=setTimeout(tick,5000);
      rentinorbitPaymentWatchers.set(bookingId,t);
    }else rentinorbitPaymentWatchers.delete(bookingId);
  };
  rentinorbitPaymentWatchers.set(bookingId,true);
  tick();
}
document.addEventListener('rentinorbit:booking-created',async e=>{
  const {bookingId,paymentToken,supplierResponseDueAt}=e.detail||{};
  if(!bookingId||!paymentToken)return;
  try{
    const config=await apiJson('/api/config',{cache:'no-store'});
    if(supplierResponseDueAt && !config.rentalPreauthEnabled){
      waitForSupplierApprovalThenPay(bookingId,paymentToken);
      return;
    }
    await prepareStripePayment(bookingId,paymentToken);
  }catch(err){
    console.warn('Unable to initialize booking authorization',err?.message||err);
  }
});

// Patch the booking confirmation flow by observing the booking code/data from API.
// We retain the original checkout logic; this wrapper emits the event after the real booking call.
const v32CreateRealBooking=createRealBooking;
createRealBooking=async function(listingId,startDate,endDate,quantity=1,extra={}){
  const result=await v32CreateRealBooking(listingId,startDate,endDate,quantity,extra);
  setTimeout(()=>{
    document.dispatchEvent(new CustomEvent('rentinorbit:booking-created',{
      detail:{bookingId:result.booking?.bookingId,paymentToken:result.paymentToken,supplierResponseDueAt:result.booking?.supplierResponseDueAt||null}
    }));
  },0);
  return result;
};


// --- V33 authoritative checkout ---
// Earlier MVP iterations registered multiple listeners on the same form.
// Replace the interactive checkout nodes with clean clones so only this
// final handler controls the live flow.
let liveBookingForm=null;

function bookingAccessMap(){
  try{return JSON.parse(localStorage.getItem('rentinorbit_booking_access')||'{}');}
  catch{return {};}
}
function saveBookingAccess(bookingId,accessToken){
  if(!bookingId||!accessToken) return;
  const map=bookingAccessMap();
  map[bookingId]=accessToken;
  localStorage.setItem('rentinorbit_booking_access',JSON.stringify(map));
}
function bookingAccessToken(bookingId){
  return bookingAccessMap()[bookingId]||'';
}

function authoritativeCustomerData(){
  const first=document.getElementById('firstName')?.value?.trim()||'';
  const last=document.getElementById('lastName')?.value?.trim()||'';
  return {
    name:`${first} ${last}`.trim(),
    email:document.getElementById('email')?.value?.trim()||'',
    phone:document.getElementById('phone')?.value?.trim()||''
  };
}

function openAuthoritativeCheckout(listing=null,draft=null){
  clearCheckoutFields();
  activeCheckoutOwner=checkoutOwner();
  activeCheckoutQuantity=null;
  activeCheckoutQuantity=draft?.quantity||checkoutQuantity();
  if(draft)cart=[{name:listing.title,price:0}];
  fillCheckout(listing);
  // Hidden legacy compatibility inputs must not rehydrate hotel data.
  if(document.getElementById('hotelName'))document.getElementById('hotelName').value='';
  if(draft){
    checkoutInput('rentalStart').value=draft.from;
    checkoutInput('rentalEnd').value=draft.to;
    checkoutInput('rentalStartTime').value=draft.time;
    checkoutInput('rioCheckoutHandoverMethod').value=draft.method;
    checkoutInput('accommodationType').value=draft.method;
  }
  refreshCheckoutTotals();
  refreshLithuaniaHandoverFields();
  prefillBookingFromAccount();
  checkoutInput('checkoutResumeSignIn').hidden=Boolean(checkoutOwner())||!activeCheckoutListing;
  checkoutInput('bookingSuccess')?.classList.remove('show');
  liveBookingForm.style.display='block';
  showStep(1);
  modal.classList.add('open');
  modal.setAttribute('aria-hidden','false');
}
function wireAuthoritativeCheckout(){
  const oldForm=document.getElementById('bookingForm');
  if(!oldForm) return;

  const cleanForm=oldForm.cloneNode(true);
  oldForm.replaceWith(cleanForm);
  liveBookingForm=cleanForm;

  const oldCheckout=document.getElementById('checkoutBtn');
  if(oldCheckout){
    const cleanCheckout=oldCheckout.cloneNode(true);
    oldCheckout.replaceWith(cleanCheckout);
    cleanCheckout.addEventListener('click',()=>{
      if(!cart.length) return;
      checkoutSignInDraft=null;
      const listingId=getTripContext()?.listingId;
      const listing=listingId?loadUniversalListings().find(l=>String(l.id)===String(listingId)):inferCheckoutListing();
      if(!listing){showToast(window.rioSelfServiceText('unavailableListing'),'error',3200);return;}
      openAuthoritativeCheckout(listing);
    });
  }

  checkoutInput('checkoutResumeSignIn').addEventListener('click',()=>{
    if(checkoutOwner()||!activeCheckoutListing)return;
    const method=checkoutInput('rioCheckoutHandoverMethod').value;
    checkoutSignInDraft={listingId:String(activeCheckoutListing.id),from:checkoutInput('rentalStart').value,
      to:checkoutInput('rentalEnd').value,time:checkoutInput('rentalStartTime').value,
      quantity:checkoutQuantity(),method:checkoutMethods.includes(method)?method:checkoutMethods[0],createdAt:Date.now()};
    clearCheckoutFields();
    activeCheckoutOwner=null;
    activeCheckoutListing=null;
    activeCheckoutQuantity=null;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden','true');
    openAuth('login');
  });
  cleanForm.querySelectorAll('.next-step').forEach(btn=>{
    btn.addEventListener('click',async()=>{
      const pricing=refreshCheckoutTotals();
      if((bookingStep===1 || bookingStep===2) && !pricing.deliveryRule.eligible) return;
      if(!validateStep(bookingStep)) return;
      if(bookingStep===1){
        const listing=activeCheckoutListing || inferCheckoutListing();
        const startDate=document.getElementById('rentalStart')?.value||'';
        const endDate=document.getElementById('rentalEnd')?.value||'';
        const quantity=checkoutQuantity();
        btn.disabled=true;
        try{
          const available=await window.rentinorbitCheckoutAvailabilityPreflight?.({listing,startDate,endDate,quantity});
          if(!available) return;
        }finally{btn.disabled=false;}
      }
      if(bookingStep===4) renderReview();
      // Skip redundant contact step only when every required field is valid.
      const nextStep=(bookingStep===2 && prefillBookingFromAccount())?4:Number(btn.dataset.next);
      showStep(nextStep);
    });
  });

  cleanForm.querySelectorAll('.prev-step').forEach(btn=>{
    btn.addEventListener('click',()=>showStep(Number(btn.dataset.prev)));
  });

  for(const [id,other] of [['rioCheckoutHandoverMethod','accommodationType'],['accommodationType','rioCheckoutHandoverMethod']]){
    checkoutInput(id).addEventListener('change',()=>{
      checkoutInput(other).value=checkoutInput(id).value;
      if(checkoutInput(id).value==='Pickup from owner')checkoutInput('deliveryAddress').value='';
      refreshCheckoutTotals();
      refreshLithuaniaHandoverFields();
    });
  }
  ['accommodationType','deliveryArea','hotelName','rentalStart','rentalEnd'].forEach(id=>{
    document.getElementById(id)?.addEventListener('input',refreshCheckoutTotals);
    document.getElementById(id)?.addEventListener('change',refreshCheckoutTotals);
  });

  const renterKindField=document.getElementById('customerLegalKind');
  function updateRenterBusinessCheckout(){
    const company=renterKindField?.value==='company';
    const nameLabel=document.getElementById('customerCompanyNameLabel');
    const companyInput=document.getElementById('customerCompanyName');
    const notice=document.getElementById('checkoutB2bTaxNotice');
    if(nameLabel)nameLabel.hidden=!company;
    if(companyInput)companyInput.required=company;
    if(notice)notice.hidden=!company;
  }
  renterKindField?.addEventListener('change',updateRenterBusinessCheckout);
  updateRenterBusinessCheckout();

  cleanForm.addEventListener('submit',async e=>{
    e.preventDefault();
    if(!lockBookingSubmit(cleanForm)) return;

    const pricing=refreshCheckoutTotals();
    if(!pricing.deliveryRule.eligible){ unlockBookingSubmit(cleanForm); return; }
    if(!validateStep(5)){ unlockBookingSubmit(cleanForm); return; }

    const listing=activeCheckoutListing || inferCheckoutListing();
    const startDate=document.getElementById('rentalStart')?.value||'';
    const endDate=document.getElementById('rentalEnd')?.value||'';
    const quantity=checkoutQuantity();
    const delivery=getDeliveryFormData();
    const pickupOnly=/pickup|atsiim|atsiėm/i.test(document.getElementById('accommodationType')?.value||'');
    const customer=authoritativeCustomerData();
    const submitError=document.getElementById('checkoutSubmitError');
    if(submitError){submitError.hidden=true;submitError.textContent='';}

    if(!listing || !startDate || !endDate){ unlockBookingSubmit(cleanForm); return; }

    const payBtn=document.getElementById('payBtn');
    const oldText=payBtn?.textContent||'Reserve & continue';
    if(payBtn){
      payBtn.disabled=true;
      payBtn.textContent='Checking availability…';
    }

    try{
      const result=await createBookingWithSafeRetry({
          listingId:listing.id,
          startDate,endDate,quantity,
          rentalStartTime:document.getElementById('rentalStartTime')?.value||null,
          status:'pending',
          customerName:customer.name,
          customerEmail:customer.email,
          customerPhone:customer.phone,
          customerLegalKind:document.getElementById('customerLegalKind')?.value||'individual',
          customerCompanyName:document.getElementById('customerLegalKind')?.value==='company'?(document.getElementById('customerCompanyName')?.value.trim()||''):null,
          // For pickup, optional meeting details must not be billed as delivery.
          accommodationName:pickupOnly?null:delivery.accommodationName,
          deliveryCity:pickupOnly?'':(document.getElementById('deliveryArea')?.value?.trim()||''),
          deliveryAddress:pickupOnly?null:delivery.address,
          roomNumber:delivery.roomNumber,
          contactPerson:delivery.bookingName || customer.name,
          deliveryInstructions:delivery.instructions,
          orderValue:pricing.total,
          termsAccepted:document.getElementById('termsCheck')?.checked===true
        });

      checkoutSignInDraft=null;
      renderBookingConfirmation(result);
      const bookingId=result.booking?.bookingId;
      const accessToken=result.paymentToken;
      saveBookingAccess(bookingId,accessToken);
      if(customer.email) localStorage.setItem('rentinorbit_customer_email',customer.email);

      document.getElementById('bookingCode').textContent=bookingId || `RA-${Date.now()}`;
      renderReview();
      document.getElementById('successSummary').innerHTML=
        document.getElementById('reviewCard').innerHTML+
        `<div class="review-row"><span>${escapeHtml(bookingLabel('Booking status'))}</span><b>${escapeHtml(bookingLabel('Pending supplier confirmation'))}</b></div>`+
        `<div class="review-row"><span>${escapeHtml(bookingLabel('Remaining quantity'))}</span><b>${result.availabilityAfter?.remainingQuantity ?? '—'}</b></div>`;

      liveBookingForm.style.display='none';
      document.getElementById('bookingSuccess')?.classList.add('show');
      // The confirmation is taller than the viewport. Always reveal its beginning.
      const checkoutDialog=document.getElementById('checkoutModal');
      const checkoutPanel=checkoutDialog?.querySelector('.checkout-panel');
      if(checkoutDialog) checkoutDialog.scrollTop=0;
      if(checkoutPanel) checkoutPanel.scrollTop=0;
      requestAnimationFrame(()=>{
        if(checkoutDialog) checkoutDialog.scrollTop=0;
        if(checkoutPanel) checkoutPanel.scrollTop=0;
      });
      cart=[];
      renderCart();
      await refreshCardAvailability();

      document.dispatchEvent(new CustomEvent('rentinorbit:booking-created',{
        detail:{bookingId,paymentToken:accessToken,supplierResponseDueAt:result.booking?.supplierResponseDueAt||null}
      }));
      clearCheckoutFields();
      activeCheckoutQuantity=null;
      loadCustomerBookingsSecure().catch(()=>{});
      unlockBookingSubmit(cleanForm,{completed:true});
    }catch(err){
      const errorBox=document.getElementById('checkoutSubmitError');
      if(errorBox){errorBox.textContent=err?.message||'Nepavyko pateikti rezervacijos.';errorBox.hidden=false;}
      else console.error('Booking submission failed',err?.message);
    }finally{
      unlockBookingSubmit(cleanForm);
      if(payBtn){
        payBtn.disabled=false;
        payBtn.textContent=oldText;
      }
    }
  });
}


function authFeedback(form,key='',fieldId=null){
  if(!form)return;
  const msg=form.querySelector('small[role="alert"]');
  if(msg)msg.textContent=key?window.rioSelfServiceText(key):'';
  form.querySelectorAll('[data-auth-error]').forEach(field=>{delete field.dataset.authError;field.removeAttribute('aria-invalid');});
  const field=fieldId&&form.querySelector('#'+fieldId);
  if(field){field.setAttribute('aria-invalid','true');field.dataset.authError='';field.focus();}
}
function wireAuthoritativeAuth(){
  const oldLogin=document.getElementById('supplierLoginForm');
  if(oldLogin){
    const form=oldLogin.cloneNode(true);
    oldLogin.replaceWith(form);
    form.addEventListener('input',()=>authFeedback(form));
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      authFeedback(form);
      const email=form.querySelector('input[type="email"]')?.value?.trim()||'';
      const password=form.querySelector('#loginPassword')?.value||'';
      try{
        await serverLogin(email,password);
        closeAuth({preserveCheckout:true});
        await hydrateListingsFromServer();
        const resumed=await resumeCheckoutAfterAuthentication();
        await renderBookings();
        if(typeof showToast==='function') showToast(uiText('Signed in successfully.'),'success',2200);
        if(!resumed&&serverUser?.role==='supplier') document.getElementById('supplier-dashboard')?.scrollIntoView({behavior:'smooth'});
        if(serverUser?.role==='admin') loadAdminDashboard().catch(()=>{});
      }catch(err){authFeedback(form,err.status===401||err.message==='Invalid email or password'?'invalidLogin':'authFailed','loginPassword');}
    });
  }

  const oldRegister=document.getElementById('supplierRegisterForm');
  if(oldRegister){
    const form=oldRegister.cloneNode(true);
    oldRegister.replaceWith(form);
    form.addEventListener('input',()=>authFeedback(form));
    const guardedInputs=[...form.querySelectorAll('input[readonly]')];
    guardedInputs.forEach(input=>{
      input.dataset.registrationAutofillGuard='';
      input.addEventListener('focus',()=>{input.readOnly=false;});
    });
    form.querySelector('#regRole').addEventListener('change',updateRegistrationRoleUI);
    const submit=form.querySelector('button[type="submit"]');
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(submit.disabled)return;
      // Browsers exclude read-only controls from required-field validation.
      authFeedback(form);
      const untouched=guardedInputs.find(input=>input.required&&input.readOnly&&!input.value);
      if(untouched){
        untouched.focus();
        untouched.reportValidity();
        return;
      }
      if(!window.RentInOrbitPasswords.checkRegistration(form)){
        form.querySelector('#regPasswordConfirmation').reportValidity();
        return;
      }
      const email=form.querySelector('#regEmail').value.trim();
      const password=form.querySelector('#regPassword').value;
      const role=document.getElementById('regRole')?.value==='supplier'?'supplier':'customer';
      const profileName=document.getElementById('regBusinessName')?.value?.trim()
        || document.getElementById('regContactName')?.value?.trim()
        || 'RentInOrbit user';
      const contactName=role==='supplier'?(document.getElementById('regContactName')?.value?.trim()||profileName):profileName;
      submit.disabled=true;
      try{
        const user=await serverRegister({
          email,password,role,
          displayName:contactName,businessName:role==='supplier'?profileName:null,
          country:role==='supplier'?document.getElementById('regCountry')?.value||null:null,
          city:role==='supplier'?document.getElementById('regArea')?.value?.trim()||null:null,
          termsAccepted:document.getElementById('regTerms')?.checked===true
        });
        if(!user)return;
        closeAuth({preserveCheckout:true});
        await hydrateListingsFromServer();
        const resumed=await resumeCheckoutAfterAuthentication();
        if(typeof showToast==='function') showToast(uiText('Account created — you are now signed in.'),'success',2600);
        if(!resumed&&role==='supplier') document.getElementById('supplier-dashboard')?.scrollIntoView({behavior:'smooth'});
      }catch(err){authFeedback(form,err.code==='EMAIL_EXISTS'?'emailExists':'authFailed',err.code==='EMAIL_EXISTS'?'regEmail':null);}
      finally{submit.disabled=false;}
    });
  }
}


function renterMayCancelBookingV197(booking){
  if(!['pending','confirmed'].includes(String(booking?.status||'')))return false;
  const start=booking?.rentalStartAt
    ? new Date(booking.rentalStartAt)
    : new Date(String(booking?.startDate||'')+'T00:00:00Z');
  return Number.isFinite(start.getTime()) && start.getTime()>Date.now();
}

async function loadCustomerBookingsSecure(){
  const list=document.getElementById('customerBookingsList');
  if(!list) return;

  const access=bookingAccessMap();
  const entries=Object.entries(access);
  if(!entries.length){
    list.innerHTML='<div class="customer-booking-card">No bookings saved on this device yet.</div>';
    return;
  }

  list.innerHTML='<div class="customer-booking-card">Loading…</div>';
  const bookings=[];

  for(const [bookingId,token] of entries){
    try{
      const data=await apiJson(`/api/customer/bookings/${encodeURIComponent(bookingId)}?accessToken=${encodeURIComponent(token)}`);
      if(data.booking) bookings.push(data.booking);
    }catch{}
  }

  bookings.sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));

  list.innerHTML=bookings.map(b=>{
    const canCancel=renterMayCancelBookingV197(b);
    const canReview=['returned','completed'].includes(b.status);
    return `
      <div class="customer-booking-card">
        <div class="customer-booking-head">
          <div>
            <small>${b.bookingId}</small>
            <h3>${b.title||'Rental item'} × ${b.quantity}</h3>
          </div>
          <span class="status ${b.status}">${b.status}</span>
        </div>
        <div class="customer-booking-grid">
          <div><span>Rental dates</span><b>${b.startDate} → ${b.endDate}</b></div>
          <div><span>Delivery</span><b>${b.accommodationName||b.deliveryCity||'—'}</b></div>
          <div><span>Total</span><b>${b.orderValue!=null?money(b.orderValue):'—'}</b></div>
          <div><span>Refund</span><b>${b.refundAmount!=null?money(b.refundAmount):'—'}</b></div>
        </div>
        <p class="muted">${cancellationPolicyText(b.cancellationPolicySnapshot||b.cancellationPolicy||'moderate',b.cancellationPolicyVersion)}</p>
        <div class="customer-booking-actions">
          ${canCancel?`<button class="secondary secure-customer-cancel" data-id="${b.bookingId}">Cancel booking</button>`:''}
          ${canReview?`<button class="primary secure-customer-review" data-id="${b.bookingId}">Leave review</button>`:''}
        </div>
      </div>`;
  }).join('') || '<div class="customer-booking-card">No accessible bookings found.</div>';

  document.querySelectorAll('.secure-customer-cancel').forEach(btn=>{
    btn.addEventListener('click',async()=>{
      const id=btn.dataset.id;
      const token=bookingAccessToken(id);
      const reason=prompt('Cancellation reason (optional):','')||null;
      try{
        const result=await apiJson(`/api/rentals/bookings/${encodeURIComponent(id)}/cancel`,{
          method:'POST',
          body:JSON.stringify({reason,accessToken:token})
        });
        alert(`Booking cancelled. Refund: ${money(result.refundAmount||0)}.`);
        const clean=new URL(window.location.href);
        clean.searchParams.delete('pay');
        window.history.replaceState({},'',clean.toString());
        await loadCustomerBookingsSecure();
        await refreshCardAvailability();
        setTimeout(()=>window.location.reload(),250);
      }catch(err){alert(err.message);}
    });
  });

  document.querySelectorAll('.secure-customer-review').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const id=btn.dataset.id;
      document.getElementById('reviewBookingId').value=id;
      document.getElementById('reviewModal').classList.add('open');
    });
  });
}

// Override old email-based portal loader.
loadCustomerBookings=loadCustomerBookingsSecure;

document.getElementById('loadCustomerBookingsBtn')?.addEventListener('click',loadCustomerBookingsSecure);
document.getElementById('refreshCustomerBookingsBtn')?.addEventListener('click',loadCustomerBookingsSecure);

// Secure review submission by replacing the old form node.
function wireSecureReviewForm(){
  const old=document.getElementById('reviewForm');
  if(!old) return;
  const form=old.cloneNode(true);
  old.replaceWith(form);
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const bookingId=document.getElementById('reviewBookingId').value;
    try{
      await apiJson('/api/rentals/reviews',{
        method:'POST',
        body:JSON.stringify({
          bookingId,
          accessToken:bookingAccessToken(bookingId),
          rating:Number(document.getElementById('reviewRating').value),
          comment:document.getElementById('reviewComment').value.trim()
        })
      });
      document.getElementById('reviewModal').classList.remove('open');
      showToast('Review published. Thank you.','success',1800);
      form.reset();
      await loadCustomerBookingsSecure();
    }catch(err){
      const message=String(err.message||'Unable to submit review');
      if(/already been reviewed|REVIEW_ALREADY_EXISTS/i.test(message)){
        document.getElementById('reviewModal').classList.remove('open');
        showToast('You have already reviewed this booking.','error',2200);
        await loadCustomerBookingsSecure();
      }else{
        showToast(message,'error',2400);
      }
    }
  });
}


function updateRegistrationRoleUI(){
  const role=document.getElementById('regRole')?.value||'customer';
  document.querySelectorAll('[data-supplier-register-field]').forEach(el=>{
    el.hidden=role!=='supplier';
    el.querySelectorAll('[data-required-for-supplier]').forEach(input=>{input.required=role==='supplier';});
  });
  const note=document.getElementById('registerNextNote');
  if(note){
    const key=role==='supplier'?'Next: publish your first rental item and configure availability.':'Next: browse rentals, save bookings and message suppliers.';
    note.dataset.i18nText=key;
    note.textContent=uiText(key);
  }
}
setTimeout(updateRegistrationRoleUI,0);

// V33 final boot.
(async()=>{
  wireAuthoritativeCheckout();
  wireAuthoritativeAuth();
  wireSecureReviewForm();
  wireSecureCustomerPortalButtons();
  await refreshServerUser();
  refreshAuthUI();
  loadCustomerBookingsSecure().catch(()=>{});
})();


function wireSecureCustomerPortalButtons(){
  for(const id of ['loadCustomerBookingsBtn','refreshCustomerBookingsBtn']){
    const old=document.getElementById(id);
    if(!old) continue;
    const btn=old.cloneNode(true);
    old.replaceWith(btn);
    btn.addEventListener('click',loadCustomerBookingsSecure);
  }
}


// --- V34: booking hold countdown ---
let bookingHoldTimer=null;

function startBookingHoldCountdown(expiresAt){
  const state=document.getElementById('stripePaymentState');
  if(!state || !expiresAt) return;
  if(bookingHoldTimer) clearInterval(bookingHoldTimer);

  const tick=()=>{
    const ms=new Date(expiresAt).getTime()-Date.now();
    if(ms<=0){
      clearInterval(bookingHoldTimer);
      state.textContent='Reservation hold expired. Inventory has been released; create a new reservation to pay.';
      const btn=document.getElementById('confirmStripePaymentBtn');
      if(btn) btn.disabled=true;
      return;
    }
    const min=Math.floor(ms/60000);
    const sec=Math.floor((ms%60000)/1000);
    state.textContent=`Inventory reserved for ${min}:${String(sec).padStart(2,'0')} more.`;
  };
  tick();
  bookingHoldTimer=setInterval(tick,1000);
}

const v34CreateRealBooking=createRealBooking;
createRealBooking=async function(listingId,startDate,endDate,quantity=1,extra={}){
  const result=await v34CreateRealBooking(listingId,startDate,endDate,quantity,extra);
  if(result.booking?.expiresAt) startBookingHoldCountdown(result.booking.expiresAt);
  return result;
};


// --- V35: notification center + booking timeline ---
async function loadSupplierNotifications(){
  if(!currentSupplier()) return;
  const list=document.getElementById('supplierNotificationList');
  if(!list) return;

  try{
    const data=await apiJson('/api/supplier/notifications?limit=100');
    const notifications=data.notifications||[];
    const unread=notifications.filter(n=>!n.readAt).length;
    document.getElementById('supplierUnreadCount').textContent=unread;

    list.innerHTML=notifications.map(n=>`
      <div class="notification-item ${n.readAt?'':'unread'}">
        <div>
          <h4>${escapeHtml(localizeLateReturnNotice(n).title)}</h4>
          <p>${escapeHtml(localizeLateReturnNotice(n).message)}</p>
          <small>${new Date(n.createdAt).toLocaleString()}</small>
        </div>
        ${n.readAt?'':`<button class="mini-action mark-notification-read" data-id="${n.notificationId}">Mark read</button>`}
      </div>`).join('') || '<div class="notification-item">No notifications yet.</div>';

    document.querySelectorAll('.mark-notification-read').forEach(btn=>{
      btn.addEventListener('click',async()=>{
        await apiJson(`/api/supplier/notifications/${encodeURIComponent(btn.dataset.id)}/read`,{
          method:'POST',body:'{}'
        });
        await loadSupplierNotifications();
      });
    });
  }catch(err){
    list.innerHTML=`<div class="notification-item">${escapeHtml(err.message||"Could not load notifications")}</div>`;
  }
}

document.getElementById('refreshNotificationsBtn')?.addEventListener('click',loadSupplierNotifications);

const v35RefreshAuthUI=refreshAuthUI;
refreshAuthUI=function(){
  v35RefreshAuthUI();
  if(currentSupplier()) setTimeout(()=>loadSupplierNotifications(),0);
};

// Secure customer portal with timeline enrichment.
const v35CustomerLoader=loadCustomerBookingsSecure;
loadCustomerBookingsSecure=async function(){
  const list=document.getElementById('customerBookingsList');
  if(!list) return;

  const access=bookingAccessMap();
  const entries=Object.entries(access);
  if(!entries.length){
    list.innerHTML='<div class="customer-booking-card">No bookings saved on this device yet.</div>';
    return;
  }

  const records=[];
  for(const [bookingId,token] of entries){
    try{
      const data=await apiJson(`/api/customer/bookings/${encodeURIComponent(bookingId)}?accessToken=${encodeURIComponent(token)}`);
      if(data.booking) records.push({booking:data.booking,timeline:data.timeline||[]});
    }catch{}
  }
  records.sort((a,b)=>String(b.booking.createdAt||'').localeCompare(String(a.booking.createdAt||'')));

  list.innerHTML=records.map(({booking:b,timeline})=>{
    const canCancel=renterMayCancelBookingV197(b);
    const canReview=['returned','completed'].includes(b.status);
    return `
      <div class="customer-booking-card">
        <div class="customer-booking-head">
          <div><small>${b.bookingId}</small><h3>${b.title||'Rental item'} × ${b.quantity}</h3></div>
          <span class="status ${b.status}">${b.status}</span>
        </div>
        <div class="customer-booking-grid">
          <div><span>Rental dates</span><b>${b.startDate} → ${b.endDate}</b></div>
          <div><span>Delivery</span><b>${b.accommodationName||b.deliveryCity||'—'}</b></div>
          <div><span>Total</span><b>${b.orderValue!=null?money(b.orderValue):'—'}</b></div>
          <div><span>Refund</span><b>${b.refundAmount!=null?money(b.refundAmount):'—'}</b></div>
        </div>
        <div class="booking-timeline">
          ${timeline.map(t=>`
            <div class="booking-timeline-item">
              <b>${escapeHtml(t.title)}</b>
              <span>${escapeHtml(t.message)} · ${escapeHtml(new Date(t.createdAt).toLocaleString())}</span>
            </div>`).join('')}
        </div>
        <div class="customer-booking-actions">
          ${canCancel?`<button class="secondary secure-customer-cancel" data-id="${b.bookingId}">Cancel booking</button>`:''}
          ${canReview?`<button class="primary secure-customer-review" data-id="${b.bookingId}">Leave review</button>`:''}
        </div>
      </div>`;
  }).join('');

  document.querySelectorAll('.secure-customer-cancel').forEach(btn=>{
    btn.addEventListener('click',async()=>{
      const id=btn.dataset.id;
      const reason=prompt('Cancellation reason (optional):','')||null;
      try{
        await apiJson(`/api/rentals/bookings/${encodeURIComponent(id)}/cancel`,{
          method:'POST',
          body:JSON.stringify({reason,accessToken:bookingAccessToken(id)})
        });
        await loadCustomerBookingsSecure();
        await refreshCardAvailability();
      }catch(err){alert(err.message);}
    });
  });
  document.querySelectorAll('.secure-customer-review').forEach(btn=>{
    btn.addEventListener('click',()=>{
      document.getElementById('reviewBookingId').value=btn.dataset.id;
      document.getElementById('reviewModal').classList.add('open');
    });
  });
};

setTimeout(()=>loadSupplierNotifications().catch(()=>{}),300);


// --- V36 output escaping for user-provided marketplace content ---
function escapeHtml(value){
  return String(value??'')
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'","&#039;");
}

function safeImageUrl(value){
  const v=String(value||'');
  return /^\/uploads\/[a-zA-Z0-9._-]+$/.test(v) ? v : '';
}

// Localize RentInOrbit system labels; supplier-entered listing content stays in its original language.
function uiText(key,vars){
  return window.RentInOrbitI18n?.t?.(key,vars)||key;
}

const listingRenderPageSize=24;
let listingRenderLimit=listingRenderPageSize, renderedListingKey='';
// Final sanitized listing renderer.
renderUniversalListings=function(items=loadUniversalListings()){
  const grid=document.getElementById('listingPreviewGrid');
  if(!grid) return;
  const ctx=getCurrentSearchContext();
  const cleanItems=purgeLegacyDemoListings(items);

  const key=cleanItems.map(item=>item.id).join('|');
  if(key!==renderedListingKey){renderedListingKey=key;listingRenderLimit=listingRenderPageSize;}
  document.getElementById('rioLoadMoreListings')?.remove();
  if(cleanItems.length>listingRenderLimit){
    const labels={lt:'Rodyti daugiau skelbimų',en:'Show more listings',es:'Mostrar más anuncios',de:'Mehr Anzeigen anzeigen',ru:'Показать ещё объявления'};
    const more=document.createElement('button');
    more.id='rioLoadMoreListings';more.className='secondary';more.type='button';
    more.textContent=labels[window.RentInOrbitI18n?.getLanguage()]||labels.en;
    more.addEventListener('click',()=>{listingRenderLimit+=listingRenderPageSize;renderUniversalListings(items);});
    grid.after(more);
  }
  if(!cleanItems.length){
    const template=document.getElementById('listingEmptyStateTemplate');
    grid.innerHTML=template?.innerHTML||`<div class="empty-state"><h3>${escapeHtml(uiText('No rentals found'))}</h3><p>${escapeHtml(uiText('Try a larger radius, different dates, or another category.'))}</p></div>`;
    grid.querySelector('#resetSearchFromEmpty')?.addEventListener('click',()=>resetDiscoveryFilters());
    return;
  }

  const money=new Intl.NumberFormat(window.RentInOrbitI18n?.getLanguage?.()||'lt',{style:'currency',currency:'EUR'});
  grid.innerHTML=cleanItems.slice(0,listingRenderLimit).map(l=>{
    const preview=calculateListingPreview(l,ctx);
    const zones=normalizeDeliveryZones(l.deliveryZones);
    const cover=safeImageUrl(l.coverPhoto||l.photos?.[0]);
    const favorite=isFavorite(l.id);
    const ownerLabel=l.ownerType==='business'?uiText('Business'):uiText('Individual');
    const leadTime=uiText(l.deliveryLeadTime||'Same day');
    const deliveryValue=ctx.mode==='trip'
      ? (preview.eligible?`€${preview.delivery.toFixed(2)}`:uiText('Not available'))
      : uiText('Calculated at checkout');

    return `
      <div class="listing-card" data-listing-id="${escapeHtml(l.id)}" data-source-lang="${escapeHtml(l.sourceLanguage||'')}">
        <div class="listing-card-media">
          ${cover?`<img class="listing-card-cover" src="${cover}" alt="${escapeHtml(l.title)}" loading="lazy" decoding="async" width="640" height="400">`:`<div class="listing-card-placeholder" aria-hidden="true"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25"><path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/></svg></div>`}
          <button class="favorite-btn ${favorite?'active':''}" type="button" data-favorite-id="${escapeHtml(l.id)}" aria-pressed="${favorite?'true':'false'}" aria-label="${escapeHtml(uiText(favorite?'Remove from favorites':'Save to favorites'))}">${favorite?'♥':'♡'}</button>
        </div>
        <div class="listing-card-overview">
          <h4 data-i18n-skip>${escapeHtml(l.title)}</h4>
          <div class="listing-card-facts">
            <small class="listing-card-location">${l.city?`<span data-i18n-skip>${escapeHtml(l.city)}</span><span aria-hidden="true"> · </span>`:''}<span>${escapeHtml(ownerLabel)}</span></small>
            <div class="listing-card-rate"><b data-i18n-skip>${escapeHtml(money.format(Number(l.priceDay||0)))}</b><small>${escapeHtml(uiText('Per day'))}</small></div>
          </div>
        </div>
        <p ${l.description?'data-i18n-skip':''}>${escapeHtml(l.description||uiText('Local rental listing'))}</p>

        <div class="listing-meta">
          <div><span>${escapeHtml(uiText('Available'))}</span><b>${Number(l.quantity||0)}</b></div>
          <div><span>${escapeHtml(uiText('Per week'))}</span><b>${l.priceWeek?`€${Number(l.priceWeek).toFixed(2)}`:'—'}</b></div>
          <div><span>${escapeHtml(uiText('Deposit'))}</span><b>${l.deposit?`€${Number(l.deposit).toFixed(2)}`:'—'}</b></div>
        </div>

        ${(l.accommodationDelivery==='yes'||l.accommodationDelivery===true)?`
          <div class="delivery-info-box">
            <b>${escapeHtml(uiText('Hotel / apartment delivery'))}</b>
            <div class="delivery-info-grid">
              <div><span>${escapeHtml(uiText('Zones'))}</span><strong>${escapeHtml(zones.length?zones.join(', '):(l.city||''))}</strong></div>
              <div><span>${escapeHtml(uiText('Delivery fee'))}</span><strong>€${Number(l.hotelDeliveryFee||0).toFixed(2)}</strong></div>
              <div><span>${escapeHtml(uiText('Minimum order'))}</span><strong>€${Number(l.minOrder||0).toFixed(2)}</strong></div>
              <div><span>${escapeHtml(uiText('Lead time'))}</span><strong>${escapeHtml(leadTime)}</strong></div>
            </div>
          </div>`:''}

        <div class="price-preview-box">
          <div class="price-preview-row"><span>${escapeHtml(uiText('Rental estimate'))}</span><b>€${preview.rental.toFixed(2)}</b></div>
          <div class="price-preview-row"><span>${escapeHtml(uiText('Delivery'))}</span><b>${escapeHtml(deliveryValue)}</b></div>
          <div class="price-preview-row total"><span>${escapeHtml(uiText('Estimated total'))}</span><b>€${preview.total.toFixed(2)}</b></div>
          <div class="price-preview-note ${preview.eligible?'ok':'error'}">${escapeHtml(localizePreviewNote(preview,ctx))}</div>
        </div>

        <button class="secondary detail-btn" type="button" data-detail-id="${escapeHtml(l.id)}">${escapeHtml(uiText('View details'))}</button>
        <button class="secondary availability-btn" type="button" data-availability-id="${escapeHtml(l.id)}">${escapeHtml(uiText('View availability'))}</button>
        <div class="price-preview-note">${escapeHtml(cancellationPolicyText(l.cancellationPolicy||'full-before-start'))}</div>
      </div>`;
  }).join('');

  grid.querySelectorAll('[data-favorite-id]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const active=toggleFavorite(btn.dataset.favoriteId);
      btn.classList.toggle('active',active);
      btn.textContent=active?'♥':'♡';
      btn.setAttribute('aria-pressed',active?'true':'false');
      btn.setAttribute('aria-label',uiText(active?'Remove from favorites':'Save to favorites'));
    });
  });
  grid.querySelectorAll('[data-detail-id]').forEach(btn=>{
    btn.addEventListener('click',()=>openListingDetail(btn.dataset.detailId));
  });
  grid.querySelectorAll('[data-availability-id]').forEach(btn=>{
    btn.addEventListener('click',()=>openAvailabilityCalendar(btn.dataset.availabilityId));
  });
};

async function checkPlatformHealth(){
  const target=document.getElementById('platformHealthResult');
  if(!target) return;
  target.textContent='Checking…';
  try{
    const data=await apiJson('/api/health');
    target.innerHTML=`
      <span class="${data.ok?'health-ok':'health-error'}">${data.ok?'Healthy':'Problem detected'}</span><br>
      Database: ${escapeHtml(data.database)}<br>
      Stripe: ${escapeHtml(data.stripe)}<br>
      Version: ${escapeHtml(data.version)}<br>
      ${escapeHtml(data.timestamp)}`;
  }catch(err){
    target.innerHTML=`<span class="health-error">${escapeHtml(err.message)}</span>`;
  }
}
document.getElementById('checkPlatformHealthBtn')?.addEventListener('click',checkPlatformHealth);


// --- V37: distance search + List/Map results ---
const CITY_COORDS={
  'klaipėda':[55.7033,21.1443],
  'vilnius':[54.6872,25.2797],
  'kaunas':[54.8985,23.9036],
  'palanga':[55.9175,21.0686],
  'magaluf':[39.5102,2.5357],
  'palma nova':[39.5246,2.5388],
  'palma':[39.5696,2.6502],
  'santa ponça':[39.5084,2.4760],
  'alcúdia':[39.8533,3.1214],
  'barcelona':[41.3874,2.1686],
  'madrid':[40.4168,-3.7038],
  'lisbon':[38.7223,-9.1393],
  'lisboa':[38.7223,-9.1393],
  'rome':[41.9028,12.4964],
  'roma':[41.9028,12.4964]
};

let userGeo=null;
let userGeoFromDevice=false;
let resultsMap=null;
let resultsMarkerLayer=null;
let currentResultItems=[];

function normalizeCityKey(v){
  return String(v||'').trim().toLowerCase();
}

function listingCoordinates(listing){
  const lat=listing.latitude==null||String(listing.latitude).trim()===''?NaN:Number(listing.latitude);
  const lng=listing.longitude==null||String(listing.longitude).trim()===''?NaN:Number(listing.longitude);
  if(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180){
    return [lat,lng];
  }
  return CITY_COORDS[normalizeCityKey(listing.city)]||null;
}

function haversineKm(a,b){
  if(!a||!b) return null;
  const R=6371;
  const toRad=d=>d*Math.PI/180;
  const dLat=toRad(b[0]-a[0]);
  const dLon=toRad(b[1]-a[1]);
  const lat1=toRad(a[0]);
  const lat2=toRad(b[0]);
  const h=Math.sin(dLat/2)**2+
    Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
}

function listingDistanceKm(listing){
  if(!userGeo) return null;
  const coords=listingCoordinates(listing);
  return coords?haversineKm(userGeo,coords):null;
}

function getGeoFilteredSortedListings(items){
  const country=document.getElementById('countrySelect')?.value||'LT';
  const city=document.getElementById('citySelect')?.value||'';
  let result=items.filter(listing=>listing.country===country&&(!city||listing.city===city));
  const sort=document.getElementById('listingSort')?.value||'relevance';

  result=result.map(l=>({...l,_distanceKm:listingDistanceKm(l)}));

  if(sort==='distance'){
    result.sort((a,b)=>(a._distanceKm??Infinity)-(b._distanceKm??Infinity));
  }else if(sort==='price_asc'){
    result.sort((a,b)=>Number(a.priceDay||0)-Number(b.priceDay||0));
  }else if(sort==='price_desc'){
    result.sort((a,b)=>Number(b.priceDay||0)-Number(a.priceDay||0));
  }

  return result;
}

function setGeoStatus(text,isError=false){
  const el=document.getElementById('geoStatus');
  if(!el) return;
  el.textContent=text;
  el.classList.toggle('error',isError);
}

document.getElementById('useMyLocationBtn')?.addEventListener('click',()=>{
  if(!navigator.geolocation){
    setGeoStatus('Geolocation is not supported by this browser.',true);
    return;
  }
  setGeoStatus('Getting location…');
  navigator.geolocation.getCurrentPosition(pos=>{
    userGeo=[pos.coords.latitude,pos.coords.longitude];
    userGeoFromDevice=true;
    setGeoStatus(`Location set · accuracy ±${Math.round(pos.coords.accuracy)} m`);
    renderGeoAwareListings(loadUniversalListings());
  },err=>{
    setGeoStatus(err.message||'Could not access location.',true);
  },{
    enableHighAccuracy:false,
    timeout:10000,
    maximumAge:300000
  });
});

document.getElementById('useListingLocationBtn')?.addEventListener('click',()=>{
  if(!navigator.geolocation){
    alert('Geolocation is not supported by this browser.');
    return;
  }
  navigator.geolocation.getCurrentPosition(pos=>{
    document.getElementById('listingLatitude').value=pos.coords.latitude.toFixed(6);
    document.getElementById('listingLongitude').value=pos.coords.longitude.toFixed(6);
  },err=>alert(err.message||'Could not access location.'),{
    enableHighAccuracy:true,timeout:10000,maximumAge:60000
  });
});

function renderResultsMap(items){
  const shell=document.getElementById('resultsMapShell');
  if(!shell || shell.hidden || !window.L) return;

  if(!resultsMap){
    resultsMap=L.map('resultsMap',{scrollWheelZoom:true});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19,
      attribution:'&copy; OpenStreetMap contributors'
    }).addTo(resultsMap);
    resultsMarkerLayer=L.layerGroup().addTo(resultsMap);
  }

  resultsMarkerLayer.clearLayers();
  const points=[];
  const countEl=document.getElementById('v101MapCount'); if(countEl) countEl.textContent=`${items.length} place${items.length===1?'':'s'}`;

  if(userGeo){
    L.circleMarker(userGeo,{
      radius:7,
      weight:2,
      fillOpacity:.8
    }).bindPopup('Your location').addTo(resultsMarkerLayer);
    points.push(userGeo);
  }

  items.forEach(l=>{
    const coords=listingCoordinates(l);
    if(!coords) return;
    const distance=l._distanceKm!=null?`${l._distanceKm.toFixed(1)} km away`:'';
    const marker=L.marker(coords).bindPopup(`<div class="map-popup"><b>${escapeHtml(l.title)}</b><small>${escapeHtml(l.city||'')}</small><small>€${Number(l.priceDay||0).toFixed(2)} / day</small>${distance?`<small>${escapeHtml(distance)}</small>`:''}</div>`).addTo(resultsMarkerLayer);
    marker.on('click',()=>renderMapListingPreviewV101(l));
    points.push(coords);
  });

  if(points.length===1){
    resultsMap.setView(points[0],12);
  }else if(points.length>1){
    resultsMap.fitBounds(points,{padding:[28,28],maxZoom:13});
  }else{
    resultsMap.setView([54.7,24.0],6);
  }
  setTimeout(()=>resultsMap.invalidateSize(),50);
}

function renderGeoAwareListings(items=loadUniversalListings()){
  const filtered=getGeoFilteredSortedListings(items);
  currentResultItems=filtered;

  // Use the sanitized V36 renderer as the base.
  renderUniversalListingsBaseV37(filtered);

  document.querySelectorAll('.listing-card').forEach(card=>{
    const id=card.dataset.listingId;
    const listing=filtered.find(l=>String(l.id)===String(id));
    if(!listing || listing._distanceKm==null) return;
    const pill=document.createElement('div');
    pill.className='distance-pill';
    pill.textContent=`${listing._distanceKm.toFixed(1)} ${uiText('km away')}`;
    const title=card.querySelector('h4');
    title?.insertAdjacentElement('afterend',pill);
  });

  renderResultsMap(filtered);
}

// Capture the previous secure renderer once, then make geo-aware rendering authoritative.
const renderUniversalListingsBaseV37=renderUniversalListings;
renderUniversalListings=function(items=loadUniversalListings()){
  renderGeoAwareListings(items);
};

document.getElementById('listingSort')?.addEventListener('change',()=>renderGeoAwareListings(filterLocalSearchListings(loadUniversalListings())));

document.querySelectorAll('[data-results-view]').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('[data-results-view]').forEach(b=>b.classList.toggle('active',b===btn));
    const mapMode=btn.dataset.resultsView==='map';
    document.getElementById('resultsMapShell').hidden=!mapMode;
    document.getElementById('listingPreviewGrid').hidden=mapMode;
    if(mapMode) renderResultsMap(currentResultItems.length?currentResultItems:loadUniversalListings());
  });
});



// Use selected city center as a fallback for distance-sort if the user has not shared precise location.
function setGeoFromSelectedCity(){
  if(userGeoFromDevice) return;
  const city=document.getElementById('citySelect')?.value || '';
  const coords=CITY_COORDS[normalizeCityKey(city)];
  if(coords){
    userGeo=[...coords];
    setGeoStatus(uiText('Using {city} city center',{city}));
  }else userGeo=null;
}
document.getElementById('citySelect')?.addEventListener('change',()=>{
  setGeoFromSelectedCity();
  renderGeoAwareListings(loadUniversalListings());
});

// Initial map/search render.
setTimeout(()=>{
  setGeoFromSelectedCity();
  renderGeoAwareListings(loadUniversalListings());
},350);



// --- V39: motion, sticky-header state and mobile navigation ---
function initV39Polish(){
  const topbar=document.querySelector('.topbar');

  const updateTopbar=()=>{
    topbar?.classList.toggle('scrolled',window.scrollY>12);
  };
  updateTopbar();
  window.addEventListener('scroll',updateTopbar,{passive:true});

  const revealTargets=[
    ...document.querySelectorAll(
      '.section-head,.product,.listing-card,.step,.plan,.dashboard-panel,.payment-card,.inventory-card,.notification-item,.customer-booking-card,.admin-card'
    )
  ];

  if('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    revealTargets.forEach(el=>el.classList.add('reveal-ready'));
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting){
          entry.target.classList.add('reveal-visible');
          observer.unobserve(entry.target);
        }
      });
    },{threshold:.08,rootMargin:'0px 0px -30px 0px'});
    revealTargets.forEach(el=>observer.observe(el));
  }else{
    revealTargets.forEach(el=>el.classList.add('reveal-visible'));
  }

  const accountBtn=document.getElementById('mobileAccountBtn');
  accountBtn?.addEventListener('click',()=>{
    document.getElementById('supplierAuthBtn')?.click();
  });

  const mobileItems=[...document.querySelectorAll('.mobile-nav-item[data-mobile-section]')];
  mobileItems.forEach(item=>{
    item.addEventListener('click',()=>{
      document.querySelectorAll('.mobile-nav-item').forEach(x=>x.classList.remove('active'));
      item.classList.add('active');
    });
  });

  const watchedSections=[
    ['browse',document.getElementById('browse')],
    ['how',document.getElementById('how')],
    ['pricing',document.getElementById('pricing')]
  ].filter(([,el])=>el);

  if('IntersectionObserver' in window && watchedSections.length){
    const navObserver=new IntersectionObserver(entries=>{
      const visible=entries
        .filter(e=>e.isIntersecting)
        .sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
      if(!visible) return;
      const id=visible.target.id;
      document.querySelectorAll('.mobile-nav-item').forEach(x=>x.classList.remove('active'));
      document.querySelector(`.mobile-nav-item[data-mobile-section="${id}"]`)?.classList.add('active');
    },{threshold:[.2,.45,.7]});
    watchedSections.forEach(([,el])=>navObserver.observe(el));
  }
}

window.addEventListener('DOMContentLoaded',initV39Polish);


// --- V40: quick categories, empty state, skeletons, toasts ---
function ensureToastStack(){
  let stack=document.querySelector('.toast-stack');
  if(!stack){
    stack=document.createElement('div');
    stack.className='toast-stack';
    document.body.appendChild(stack);
  }
  return stack;
}
function showToast(message,type='success',duration=2600){
  const stack=ensureToastStack();
  const el=document.createElement('div');
  el.className=`toast ${type}`;
  el.textContent=message;
  stack.appendChild(el);
  setTimeout(()=>el.remove(),duration);
}

function renderEmptyListingState(){
  const grid=document.getElementById('listingPreviewGrid');
  const tpl=document.getElementById('listingEmptyStateTemplate');
  if(!grid||!tpl) return;
  grid.innerHTML='';
  grid.appendChild(tpl.content.cloneNode(true));
  document.getElementById('resetSearchFromEmpty')?.addEventListener('click',()=>{
    document.getElementById('citySelect').value='';
    setGeoFromSelectedCity();
    document.getElementById('listingSort').value='relevance';
    document.querySelectorAll('.quick-category').forEach(b=>b.classList.remove('active'));
    renderGeoAwareListings(loadUniversalListings());
  });
}

const v40BaseGeoRender=renderGeoAwareListings;
renderGeoAwareListings=function(items=loadUniversalListings()){
  const filtered=getGeoFilteredSortedListings(items);
  currentResultItems=filtered;
  if(!filtered.length){
    renderEmptyListingState();
    renderResultsMap(filtered);
    return;
  }
  return v40BaseGeoRender(items);
};

document.querySelectorAll('.quick-category').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const category=btn.dataset.quickCategory;
    const wasActive=btn.classList.contains('active');
    document.querySelectorAll('.quick-category').forEach(b=>b.classList.remove('active'));
    if(wasActive){
      renderGeoAwareListings(loadUniversalListings());
      return;
    }
    btn.classList.add('active');
    const items=loadUniversalListings().filter(l=>l.category===category);
    renderGeoAwareListings(items);
    showToast(`${category} selected`,'success',1500);
  });
});

// Friendly toasts for common actions.
document.addEventListener('click',e=>{
  if(e.target.closest('.favorite-btn')){
    setTimeout(()=>showToast('Favorites updated','success',1200),20);
  }
  if(e.target.closest('.mark-notification-read')){
    setTimeout(()=>showToast('Notification marked as read','success',1200),20);
  }
});

// Installable PWA. Search opens directly; no first-run mode selection.
let deferredInstallPrompt=null;

window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  deferredInstallPrompt=event;
  const btn=document.getElementById('installAppBtn');
  if(btn) btn.hidden=false;
});

document.getElementById('installAppBtn')?.addEventListener('click',async()=>{
  if(!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt=null;
  document.getElementById('installAppBtn').hidden=true;
});

window.addEventListener('appinstalled',()=>{
  showToast(uiText('RentInOrbit installed'),'success',1800);
});

if('serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('/service-worker.js?v=204').catch(err=>{
      console.warn('Service worker registration failed',err);
    });
  });
}

// --- V42: persistent saved searches ---
function currentSearchSnapshot(){
  return {
    city:document.getElementById('citySelect')?.value||'',
    sort:document.getElementById('listingSort')?.value||'relevance',
    mode:document.querySelector('.search-mode-tab.active')?.dataset.searchMode||'local',
    category:document.querySelector('.quick-category.active')?.dataset.quickCategory||''
  };
}
function applySearchSnapshot(q={}){
  if(document.getElementById('citySelect')) document.getElementById('citySelect').value=q.city||'';
  if(q.sort && document.getElementById('listingSort')) document.getElementById('listingSort').value=q.sort;
  document.querySelectorAll('.quick-category').forEach(b=>b.classList.toggle('active',b.dataset.quickCategory===q.category));
  document.querySelector(`[data-search-mode="${q.mode||'local'}"]`)?.click();
  setGeoFromSelectedCity();
  const items=q.category
    ? loadUniversalListings().filter(l=>l.category===q.category)
    : loadUniversalListings();
  renderGeoAwareListings(items);
}
async function loadSavedSearches(){
  const target=document.getElementById('savedSearchList');
  if(!target) return;
  if(!currentServerUser){
    target.innerHTML=`<div class="saved-search-item">${escapeHtml(uiText('Sign in to sync saved searches.'))}</div>`;
    return;
  }
  try{
    const data=await apiJson('/api/customer/saved-searches');
    const items=data.savedSearches||[];
    target.innerHTML=items.map(s=>`
      <div class="saved-search-item">
        <div><b>${escapeHtml(s.name)}</b><small>${escapeHtml([s.query?.city,s.query?.category].filter(Boolean).join(' · ')||uiText('Custom search'))}</small></div>
        <div class="saved-search-actions">
          <button class="secondary load-saved-search" data-id="${escapeHtml(s.savedSearchId)}">${escapeHtml(uiText('Open'))}</button>
          <button class="secondary delete-saved-search" data-id="${escapeHtml(s.savedSearchId)}">${escapeHtml(uiText('Delete'))}</button>
        </div>
      </div>`).join('')||`<div class="saved-search-item">${escapeHtml(uiText('No saved searches yet.'))}</div>`;
    target.querySelectorAll('.load-saved-search').forEach(btn=>btn.addEventListener('click',()=>{
      const s=items.find(x=>x.savedSearchId===btn.dataset.id);
      if(s) applySearchSnapshot(s.query);
    }));
    target.querySelectorAll('.delete-saved-search').forEach(btn=>btn.addEventListener('click',async()=>{
      await apiJson(`/api/customer/saved-searches/${encodeURIComponent(btn.dataset.id)}`,{method:'DELETE'});
      showToast(uiText('Saved search deleted'),'success',1200);
      loadSavedSearches();
    }));
  }catch(err){target.innerHTML=`<div class="saved-search-item">${escapeHtml(err.message)}</div>`}
}
document.getElementById('saveCurrentSearchBtn')?.addEventListener('click',async()=>{
  if(!currentServerUser){
    showToast(uiText('Sign in to save searches'),'error',1800);
    document.getElementById('supplierAuthBtn')?.click();
    return;
  }
  const q=currentSearchSnapshot();
  const defaultName=[q.city,q.category].filter(Boolean).join(' · ')||uiText('Saved search');
  const name=prompt(uiText('Name this search:'),defaultName);
  if(!name) return;
  try{
    await apiJson('/api/customer/saved-searches',{method:'POST',body:JSON.stringify({name,query:q})});
    showToast(uiText('Search saved'),'success',1500);
  }catch(err){showToast(err.message,'error')}
});
document.getElementById('openSavedSearchesBtn')?.addEventListener('click',()=>{
  const drawer=document.getElementById('savedSearchDrawer');
  drawer.hidden=false; loadSavedSearches();
});
document.getElementById('closeSavedSearchesBtn')?.addEventListener('click',()=>{
  document.getElementById('savedSearchDrawer').hidden=true;
});

const v42RenderGeo=renderGeoAwareListings;
renderGeoAwareListings=function(items=loadUniversalListings()){
  const filtered=getGeoFilteredSortedListings(items);
  const count=document.getElementById('resultCount');
  if(count){
    count.setAttribute('role','status');
    count.setAttribute('aria-live','polite');
    count.textContent=`${filtered.length} ${uiText(filtered.length===1?'rental found':'rentals found')}`;
  }

  // Preserve the caller's narrowed dataset (for example a quick-category search).
  // The older geo wrapper recomputed from its argument, so passing the original
  // collection here could silently re-introduce items that the caller filtered out.
  return v42RenderGeo(filtered);
};

// --- V46: unified account + guest booking portal ---
function localizeBookingTimelineMessage(message){
  const source=String(message||'');
  if(!source)return '';
  const exact=uiText(source);
  if(exact!==source)return exact;
  // Variable booking details are kept unchanged; only fixed English phrases are translated.
  return source
    .replace(/^Your reservation is pending\. Inventory is held until payment expiry\.?$/i,uiText('Your reservation is pending. Inventory is held until payment expiry.'))
    .replace(/^Test Supplier request(?:ed)? (\d+) × (.+) for (\d{4}-\d{2}-\d{2} → \d{4}-\d{2}-\d{2})\.?$/i,(_,quantity,item,dates)=>
      `${uiText('Booking request:')} ${quantity} × ${item} · ${dates}`);
}
let unifiedCustomerBookingsLoadVersion=0;
async function loadUnifiedCustomerBookings(){
  const loadVersion=++unifiedCustomerBookingsLoadVersion;
  const list=document.getElementById('customerBookingsList');
  if(!list) return;
  list.innerHTML=`<div class="customer-booking-card">${escapeHtml(uiText('Loading…'))}</div>`;

  const records=new Map();
  if(currentServerUser){
    try{
      const data=await apiJson('/api/customer/bookings');
      for(const booking of (data.bookings||[])) records.set(booking.bookingId,{booking,timeline:[]});
    }catch{}
  }

  // Guest access belongs to the unauthenticated renter session, not to every
  // signed-in account sharing this browser's localStorage. A supplier must
  // never inherit renter actions from a previous guest/session.
  if(!currentServerUser){
    for(const [bookingId,token] of Object.entries(bookingAccessMap())){
      try{
        const data=await apiJson(`/api/customer/bookings/${encodeURIComponent(bookingId)}?accessToken=${encodeURIComponent(token)}`);
        if(data.booking) records.set(bookingId,{booking:data.booking,timeline:data.timeline||[],guestAccess:data.guestAccess||null});
      }catch{}
    }
  }

  if(loadVersion!==unifiedCustomerBookingsLoadVersion)return;
  const selectedFilter=window.customerBookingFilter||'all';
  const allRows=[...records.values()].sort((a,b)=>String(b.booking.createdAt||'').localeCompare(String(a.booking.createdAt||'')));const rows=selectedFilter==='all'||typeof window.customerBookingBucket!=='function'?allRows:allRows.filter(x=>window.customerBookingBucket(x.booking)===selectedFilter);const count=document.getElementById('v127BookingCount');if(count)count.textContent=`${rows.length} ${uiText('of')} ${allRows.length}`;
  if(!rows.length){
    window.rentinorbitBookingCommandSelect?.(null);
    list.innerHTML=`<div class="customer-booking-card"><h3>${escapeHtml(uiText('No bookings yet'))}</h3><p class="muted">${escapeHtml(uiText(currentServerUser?'Bookings made with this account will appear here.':'Sign in for cross-device booking history, or open a guest booking from its secure link.'))}</p></div>`;
    return;
  }

  list.innerHTML=rows.map(({booking:b,timeline,guestAccess})=>{
    const canCancel=renterMayCancelBookingV197(b);
    const bookingStatus=String(b.status||'pending').toLowerCase();
    const canReview=['returned','completed'].includes(bookingStatus);
    const canDispute=['active','returned','completed','cancelled','canceled','declined'].includes(bookingStatus);
    const paymentStatus=String(b.paymentStatus||b.payment_status||'unpaid').toLowerCase();
    const canPayNow=bookingStatus==='confirmed' && ['unpaid','requires_payment_method','requires_confirmation'].includes(paymentStatus);
    return `<div class="customer-booking-card" data-rio-authenticated-customer-booking="${currentServerUser?'true':'false'}" data-booking-id="${escapeHtml(b.bookingId)}" data-booking-status="${escapeHtml(bookingStatus)}" data-payment-status="${escapeHtml(String(b.paymentStatus||'').toLowerCase())}" data-listing-id="${escapeHtml(b.listingId||'')}">
      <div class="customer-booking-head"><div><small>${escapeHtml(b.bookingId)}</small><h3>${escapeHtml(b.title||b.listingTitle||'Rental item')} × ${Number(b.quantity||1)}</h3></div><span class="status ${escapeHtml(b.status||'pending')}">${escapeHtml(uiText(b.status||'pending'))}</span></div>
      <p class="rio-booking-next">${escapeHtml(window.customerBookingNextAction?.(b)||'')}</p>
      ${currentServerUser?`<p><a data-contract-withdrawal href="/contract-withdrawal?reference=${encodeURIComponent(b.bookingId)}">${escapeHtml(window.contractWithdrawalLabel?.()||'Atsisakyti sutarties čia')}</a></p>`:''}
      <div class="customer-booking-grid">
        <div><span>${escapeHtml(uiText('Rental dates'))}</span><b>${escapeHtml(b.startDate||'—')} → ${escapeHtml(b.endDate||'—')}</b></div>
        <div><span>${escapeHtml(uiText('Delivery'))}</span><b>${escapeHtml(b.accommodationName||b.deliveryCity||'—')}</b></div>
        <div><span>${escapeHtml(uiText('Total'))}</span><b>${b.orderValue!=null?money(b.orderValue):'—'}</b></div>
        <div><span>${escapeHtml(uiText('Payment'))}</span><b>${escapeHtml(window.customerBookingPaymentCopy?.(b)||b.paymentStatus||'—')}</b></div>
        <div><span>${escapeHtml(uiText('Security deposit'))}</span><b>${escapeHtml(window.customerBookingDepositCopy?.(b)||b.securityDepositStatus||'—')}</b></div>
      </div>
      ${timeline.length?`<div class="booking-timeline">${timeline.map(t=>`<div class="booking-timeline-item"><b>${escapeHtml(uiText(t.title))}</b><span>${escapeHtml(localizeBookingTimelineMessage(t.message))} · ${escapeHtml(new Date(t.createdAt).toLocaleString())}</span></div>`).join('')}</div>`:''}
      <div class="renter-alternatives-slot" data-booking-alternatives="${escapeHtml(b.bookingId)}"></div>
      <div class="customer-booking-actions">
        <button class="secondary v203-select-booking" type="button" data-id="${escapeHtml(b.bookingId)}" aria-expanded="false">${escapeHtml(uiText('View details'))}</button>
        ${canPayNow?`<button class="primary v231-pay-booking" type="button" data-id="${escapeHtml(b.bookingId)}">${escapeHtml(uiText('Pay now'))}</button>`:''}
        <details class="rio-extra-booking-actions"><summary>${escapeHtml(uiText('More actions'))}</summary><div class="rio-extra-actions-inner">
        ${canCancel?`<button class="secondary v46-cancel-booking" data-id="${escapeHtml(b.bookingId)}">${escapeHtml(uiText('Cancel booking'))}</button>`:''}
        ${canReview?`<button class="primary v46-review-booking" data-id="${escapeHtml(b.bookingId)}">${escapeHtml(uiText('Leave review'))}</button>`:''}
        <button class="secondary v172-view-agreement" data-id="${escapeHtml(b.bookingId)}">${escapeHtml(uiText('View agreement'))}</button>
        ${currentServerUser && ['paid','succeeded'].includes(paymentStatus) &&
        !['cancelled','declined','expired'].includes(bookingStatus) &&
        !b.stripeRefundId && !(Number(b.refundAmount||0)>0)?
          `<a class="secondary" href="/api/rentals/bookings/${encodeURIComponent(b.bookingId)}/transaction-confirmation.pdf" target="_blank" rel="noopener">${escapeHtml(window.rioSelfServiceText('receipt'))}</a>`:''}
        ${currentServerUser&&b.paymentStatus==='paid'&&['confirmed','active','returned','completed'].includes(b.status)?`<button class="secondary v172-booking-message" data-id="${escapeHtml(b.bookingId)}" data-listing-id="${escapeHtml(b.listingId||'')}">${escapeHtml(uiText('Messages'))}</button>`:''}
        ${canDispute?`<button class="secondary v89-open-dispute" data-id="${escapeHtml(b.bookingId)}">${escapeHtml(uiText('Report a problem'))}</button>`:''}
        ${currentServerUser && !guestAccess?.revoked?`<button class="secondary v88-revoke-guest" data-id="${escapeHtml(b.bookingId)}">${escapeHtml(uiText('Revoke guest link'))}</button>`:''}
        ${currentServerUser && guestAccess?.revoked?`<span class="muted">${escapeHtml(uiText('Guest link revoked'))}</span>`:''}
        </div></details>
      </div>
      <section class="rio-selected-booking-details" hidden aria-live="polite" style="margin-top:12px;padding:14px 16px;border:1px solid #b9ccec;border-radius:12px;background:#eef4ff;color:#102550">
        <strong class="rio-selected-booking-heading"></strong>
        <p class="rio-selected-booking-summary" style="margin:8px 0 0"></p>
        <p class="rio-selected-booking-note" style="margin:8px 0 0"></p>
      </section>
    </div>`;
  }).join('');
  // Keep the supplementary status panel synchronized with the booking selected in this list.
  const selectBookingForCommand=(bookingId,scroll=false)=>{
    const row=rows.find(x=>String(x.booking.bookingId)===String(bookingId));
    if(!row)return;
    window.rentinorbitSelectedBookingId=String(row.booking.bookingId);
    window.rentinorbitBookingCommandSelect?.(row.booking);
    document.dispatchEvent(new CustomEvent('rentinorbit:booking-selected',{detail:{booking:row.booking}}));
    list.querySelectorAll('.customer-booking-card').forEach(card=>{
      card.classList.toggle('v203-booking-selected',card.dataset.bookingId===window.rentinorbitSelectedBookingId);
    });
    // Show the selected booking's details in its own card. Scrolling to the global
    // command panel after every card previously landed beside unrelated alternatives.
    if(scroll){
      const card=[...list.querySelectorAll('.customer-booking-card')].find(el=>el.dataset.bookingId===String(bookingId));
      list.querySelectorAll('.rio-selected-booking-details').forEach(el=>{el.hidden=true});
      list.querySelectorAll('.v203-select-booking').forEach(el=>el.setAttribute('aria-expanded','false'));
      const panel=card?.querySelector('.rio-selected-booking-details');
      if(panel){
        const b=row.booking;
        const status=String(b.status||'pending').toLowerCase();
        panel.querySelector('.rio-selected-booking-heading').textContent=String(b.title||b.listingTitle||uiText('Rental item'))+' · '+String(b.bookingId||'');
        panel.querySelector('.rio-selected-booking-summary').textContent=uiText(status)+' · '+String(window.customerBookingPaymentCopy?.(b)||b.paymentStatus||'—');
        panel.querySelector('.rio-selected-booking-note').textContent=window.customerBookingNextAction?.(b)||'';
        panel.hidden=false;
        card.querySelector('.v203-select-booking')?.setAttribute('aria-expanded','true');
        panel.scrollIntoView({behavior:'smooth',block:'nearest'});
      }
    }
  };
  list.querySelectorAll('.v203-select-booking').forEach(button=>{
    button.addEventListener('click',()=>selectBookingForCommand(button.dataset.id,true));
  });
  // Booking-scoped renter messages. The authenticated server session chooses
  // sender identity; never send a caller-supplied sender email or role.
  list.querySelectorAll('.v172-booking-message').forEach(button=>{
    button.addEventListener('click',async event=>{
      event.preventDefault();
      if(button.disabled)return;
      const card=button.closest('.customer-booking-card');
      if(!card)return;
      let panel=card.querySelector('.rio-booking-chat');
      if(panel){panel.hidden=!panel.hidden;return}
      button.disabled=true;
      panel=document.createElement('section');
      panel.className='rio-booking-chat';
      panel.setAttribute('aria-label','Rezervacijos žinutės');
      panel.style.cssText='margin-top:12px;padding:14px;border:1px solid #b9ccec;border-radius:12px;background:#eef4ff;color:#102550';
      panel.innerHTML='<h4>Žinutės nuomotojui</h4><div class="rio-chat-history" aria-live="polite"></div><form class="rio-chat-form"><label for="rio-chat-text-'+escapeHtml(button.dataset.id)+'">Jūsų žinutė</label><textarea id="rio-chat-text-'+escapeHtml(button.dataset.id)+'" required maxlength="2000" rows="3" style="width:100%"></textarea><div><button type="submit" class="primary">Siųsti</button> <span class="rio-chat-status" role="status"></span></div></form>';
      card.appendChild(panel);
      const history=panel.querySelector('.rio-chat-history');
      const form=panel.querySelector('form');
      const input=form.querySelector('textarea');
      const send=form.querySelector('button');
      const status=form.querySelector('.rio-chat-status');
      const render=messages=>{
        history.replaceChildren();
        for(const msg of messages||[]){
          const p=document.createElement('p');
          const who=document.createElement('strong');
          who.textContent=msg.senderEmail===String(currentServerUser?.email||'').toLowerCase()?'Jūs: ':'Kita šalis: ';
          p.append(who,document.createTextNode(String(msg.body||'')));
          history.appendChild(p);
        }
        if(!history.childNodes.length)history.textContent='Žinučių dar nėra.';
      };
      let conversationId='';
      try{
        const created=await apiJson('/api/conversations',{method:'POST',body:JSON.stringify({listingId:button.dataset.listingId,bookingId:button.dataset.id})});
        conversationId=created.conversation?.conversationId||'';
        if(!conversationId)throw new Error('Pokalbio sukurti nepavyko');
        const data=await apiJson('/api/conversations/'+encodeURIComponent(conversationId)+'/messages');
        render(data.messages);
      }catch(err){
        status.textContent=String(err.message||'Nepavyko atidaryti žinučių.');
        form.hidden=true;
      }finally{button.disabled=false}
      let pendingKey=null,pendingBody='';
      form.addEventListener('submit',async e=>{
        e.preventDefault();
        const body=input.value.trim();
        if(!body||body.length>2000||!conversationId)return;
        if(send.disabled)return;
        if(!pendingKey||pendingBody!==body){
          pendingKey='rio_'+crypto.randomUUID();
          pendingBody=body;
        }
        send.disabled=true;
        status.textContent='Siunčiama…';
        try{
          await apiJson('/api/conversations/'+encodeURIComponent(conversationId)+'/messages',{
            method:'POST',body:JSON.stringify({body,clientMessageId:pendingKey})
          });
          pendingKey=null;pendingBody='';
          input.value='';
          const data=await apiJson('/api/conversations/'+encodeURIComponent(conversationId)+'/messages');
          render(data.messages);
          status.textContent='Išsiųsta.';
        }catch(err){status.textContent=String(err.message||'Nepavyko išsiųsti. Bandykite dar kartą.')}
        finally{send.disabled=false}
      });
    });
  });
  // A confirmed unpaid booking must remain payable when the customer returns
  // after supplier approval or reopens the page on another device.
  // Resume payment in the selected renter booking; never navigate away and
  // race the legacy deep-link handlers which clear ?pay= before Stripe mounts.
  list.querySelectorAll('.v231-pay-booking').forEach(button=>{
    button.addEventListener('click',async event=>{
      event.preventDefault();
      if(button.disabled)return;
      const bookingId=String(button.dataset.id||'');
      const card=button.closest('.customer-booking-card');
      const panel=document.getElementById('securePaymentPanel');
      if(!bookingId||!card||!panel)return;
      button.disabled=true;
      const originalLabel=button.textContent;
      button.textContent=window.rioSelfServiceText('loadingPayment');
      try{
        // One shared Stripe payment panel belongs to the active booking card.
        if(panel.parentElement!==card)card.appendChild(panel);
        panel.classList.add('staging-deeplink-payment-inline');
        panel.style.display='';
        panel.hidden=false;
        panel.setAttribute('aria-hidden','false');
        const notice=document.getElementById('securePaymentMessage');
        if(notice)notice.textContent=window.rioSelfServiceText('loadingPayment');
        const state=document.getElementById('stripePaymentState');
        if(state)state.textContent='';
        const accessToken=typeof bookingAccessToken==='function'?bookingAccessToken(bookingId)||'':'';
        await prepareStripePayment(bookingId,accessToken);
        if(!panel.hidden){
          panel.style.display='';
          panel.scrollIntoView({behavior:'smooth',block:'center'});
        }
      }catch(error){
        panel.hidden=false;
        panel.style.display='';
        const state=document.getElementById('stripePaymentState');
        const notice=document.getElementById('securePaymentMessage');
        if(notice)notice.textContent=window.rioSelfServiceText('paymentUnavailable');
        if(state)state.textContent='';
        panel.scrollIntoView({behavior:'smooth',block:'center'});
      }finally{
        button.disabled=false;
        button.textContent=originalLabel;
      }
    });
  });
  selectBookingForCommand(rows.some(x=>String(x.booking.bookingId)===window.rentinorbitSelectedBookingId)
    ?window.rentinorbitSelectedBookingId:rows[0].booking.bookingId);
  await window.rentinorbitAlternatives?.hydrate?.(list,rows.map(x=>x.booking));

  list.querySelectorAll('.v46-cancel-booking').forEach(btn=>btn.addEventListener('click',async()=>{
    const id=btn.dataset.id;
    if(!confirm(window.rioSelfServiceText('cancelSummary')))return;
    const input=prompt(uiText('Cancellation reason (optional):'),'');
    if(input===null)return;
    const reason=input.trim()||null;
    try{
      const result=await apiJson(`/api/rentals/bookings/${encodeURIComponent(id)}/cancel`,{method:'POST',body:JSON.stringify({reason,accessToken:bookingAccessToken(id)})});
      showToast(`${uiText('Booking cancelled. Refund:')} ${money(result.refundAmount||0)}.`,'success',2200);
      const clean=new URL(window.location.href);
      clean.searchParams.delete('pay');
      window.history.replaceState({},'',clean.toString());
      await loadUnifiedCustomerBookings();
      await refreshCardAvailability();
      setTimeout(()=>window.location.reload(),250);
    }catch(err){showToast(err.message,'error',2200)}
  }));
  list.querySelectorAll('.v89-open-dispute').forEach(btn=>btn.addEventListener('click',async()=>{
    const bookingId=btn.dataset.id;
    const reason=prompt(uiText('What went wrong?'),uiText('Item damaged / missing / payment / service issue'));
    if(!reason?.trim()) return;
    const details=prompt(uiText('Add details (optional):'),'')||null;
    btn.disabled=true;
    try{
      await apiJson('/api/rentals/disputes',{
        method:'POST',
        body:JSON.stringify({bookingId,openedBy:'customer',reason:reason.trim(),details,accessToken:bookingAccessToken(bookingId)})
      });
      showToast(uiText('Problem reported. RentInOrbit support can now review the case.'),'success',2200);
      btn.textContent=uiText('Problem reported');
      btn.disabled=true;
    }catch(err){
      const message=String(err.message||uiText('Unable to report problem'));
      if(/already open|DISPUTE_ALREADY_OPEN/i.test(message)){
        showToast(uiText('A dispute is already open for this booking.'),'error',2200);
        btn.textContent=uiText('Problem already reported');
        btn.disabled=true;
      }else{
        showToast(message,'error',2400);
        btn.disabled=false;
      }
    }
  }));
    list.querySelectorAll('.v88-revoke-guest').forEach(btn=>btn.addEventListener('click',async()=>{
    if(!confirm(uiText('Revoke the secure guest link for this booking? Anyone using the old link will lose access.'))) return;
    btn.disabled=true;
    try{
      await apiJson(`/api/customer/bookings/${encodeURIComponent(btn.dataset.id)}/revoke-guest-link`,{method:'POST'});
      delete bookingAccessMap()[btn.dataset.id];
      const map=bookingAccessMap(); delete map[btn.dataset.id]; saveBookingAccessMap(map);
      showToast(uiText('Guest link revoked'),'success',1600);
      await loadUnifiedCustomerBookings();
    }catch(err){showToast(err.message||uiText('Unable to revoke guest link'),'error',2200)}
    finally{btn.disabled=false}
  }));
    list.querySelectorAll('.v46-review-booking').forEach(btn=>btn.addEventListener('click',()=>{
    const form=document.getElementById('reviewForm');
    form?.reset();
    document.getElementById('reviewBookingId').value=btn.dataset.id;
    const modal=document.getElementById('reviewModal');
    modal.classList.add('open');
    modal.setAttribute('aria-hidden','false');
    setTimeout(()=>document.getElementById('reviewRating')?.focus(),0);
  }));
}

window.loadUnifiedCustomerBookings=loadUnifiedCustomerBookings;
loadCustomerBookings=loadUnifiedCustomerBookings;
loadCustomerBookingsSecure=loadUnifiedCustomerBookings;
document.getElementById('loadCustomerBookingsBtn')?.addEventListener('click',loadUnifiedCustomerBookings);
document.getElementById('refreshCustomerBookingsBtn')?.addEventListener('click',loadUnifiedCustomerBookings);

// --- V52: authentication ergonomics ---
for(const id of ['authEmail','registerEmail']){
  const el=document.getElementById(id);
  if(el){ el.autocomplete='email'; el.inputMode='email'; el.autocapitalize='none'; el.spellcheck=false; }
}
for(const id of ['loginPassword','authPassword']){
  const el=document.getElementById(id);
  if(el) el.autocomplete='current-password';
}
const registerPasswordV52=document.getElementById('registerPassword');
if(registerPasswordV52) registerPasswordV52.autocomplete='new-password';


// --- V56 customer experience shell: clearer discovery, mobile filter summary, trust copy ---
(function rentinorbitV56CustomerUX(){
  const qs=(s,r=document)=>r.querySelector(s);
  const qsa=(s,r=document)=>[...r.querySelectorAll(s)];

  function enhanceSearch(){
    const search=qs('#searchInput, input[type="search"], input[name="q"]');
    if(search){
      if(!search.hasAttribute('aria-label')){
        search.setAttribute('aria-label',uiText('Search rentals'));
        search.dataset.v56LocalizedAria='true';
      }
      search.setAttribute('autocomplete','off');
      search.setAttribute('enterkeyhint','search');
      if(!search.placeholder) search.placeholder='What do you need to rent?';
    }
    // Do not impose a global tomorrow minimum on every date field.
    // Search, booking and return flows own their individual date constraints.
  }

  function updateCustomerPromise(){
    const bar=qs('.v56-customer-promise');
    if(!bar) return;
    bar.innerHTML=`<span>✓ ${escapeHtml(uiText('Clear total price'))}</span><span>✓ ${escapeHtml(uiText('Secure booking record'))}</span><span>✓ ${escapeHtml(uiText('Pickup or delivery details before payment'))}</span>`;
  }

  function addCustomerPromise(){
    if(qs('.v56-customer-promise')){updateCustomerPromise();return;}
    const target=qs('main') || document.body;
    const bar=document.createElement('div');
    bar.className='v56-customer-promise';
    bar.setAttribute('role','note');
    const landing=qs('.hero',target);
    if(landing)landing.after(bar);
    else target.prepend(bar);
    updateCustomerPromise();
  }

  function enhanceCards(){
    qsa('.listing-card,.card,[data-listing-id]').forEach(card=>{
      if(card.dataset.v56Enhanced) return;
      card.dataset.v56Enhanced='1';
      card.setAttribute('tabindex', card.getAttribute('tabindex') || '0');
      card.setAttribute('role', card.getAttribute('role') || 'group');
      // Preserve the visible, localized price as the accessible name.
      // A generic "Rental price" aria-label previously hid its amount.
    });
  }

  function mobileFilterSummary(){
    if(qs('.v56-mobile-summary')) return;
    const filters=qs('.filters,.search-filters,#filters');
    if(!filters) return;
    const summary=document.createElement('button');
    summary.type='button';
    summary.className='v56-mobile-summary';
    const filterLabels={
      lt:['Filtrai · vieta · datos · kiekis','Uždaryti filtrus'],
      en:['Filters · location · dates · quantity','Close filters'],
      es:['Filtros · lugar · fechas · cantidad','Cerrar filtros'],
      de:['Filter · Ort · Daten · Menge','Filter schließen'],
      ru:['Фильтры · место · даты · количество','Закрыть фильтры']
    };
    const updateLabel=()=>{
      const lang=String(document.documentElement.lang||'en').toLowerCase().split('-')[0];
      const labels=filterLabels[lang]||filterLabels.en;
      summary.textContent=filters.classList.contains('v56-mobile-open')?labels[1]:labels[0];
    };
    summary.setAttribute('aria-expanded','false');
    updateLabel();
    summary.onclick=()=>{
      const open=filters.classList.toggle('v56-mobile-open');
      summary.setAttribute('aria-expanded',String(open));
      updateLabel();
    };
    document.addEventListener('rentinorbit:language-changed',updateLabel);
    filters.parentNode.insertBefore(summary,filters);
  }

  function observeResults(){
    const root=qs('#results,.results,.listings-grid') || document.body;
    new MutationObserver(()=>enhanceCards()).observe(root,{childList:true,subtree:true});
  }

  function init(){
    enhanceSearch(); addCustomerPromise(); enhanceCards(); mobileFilterSummary(); observeResults();
    document.addEventListener('rentinorbit:language-changed',()=>{
      updateCustomerPromise();
      const search=qs('#searchInput, input[type="search"], input[name="q"]');
      if(search?.dataset.v56LocalizedAria==='true') search.setAttribute('aria-label',uiText('Search rentals'));
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();


// Re-render dynamic catalog text after a language switch. Static DOM i18n
// alone cannot update prices, availability labels or server-backed listing cards
// already built by the legacy renderers.
document.addEventListener('rentinorbit:language-changed',()=>{
  try{
    if(document.getElementById('listingPreviewGrid') && typeof renderGeoAwareListings==='function')
      renderGeoAwareListings(currentResultItems);
  }catch(err){console.warn('Catalog locale refresh skipped',err)}
  const bookings=document.getElementById('customerBookingsSection');
  if(bookings && (bookings.classList.contains('customer-bookings-open') || document.body.classList.contains('customer-bookings-open'))){
    loadUnifiedCustomerBookings().catch(()=>{});
  }
});

// --- V81: canonical startup deep-link router ---
async function handleCustomerDeepLinkV81(){
  try {
  const qs=new URLSearchParams(window.location.search);
  const bookingId=String(qs.get('booking')||'').trim();
  const access=String(qs.get('access')||'').trim();
  const view=String(qs.get('view')||'').trim();
  const listingId=String(qs.get('listing')||'').trim();

  if(listingId){
    for(let attempt=0;attempt<12;attempt++){
      const listing=loadUniversalListings().find(l=>String(l.id)===listingId);
      if(listing){
        await openListingDetail(listingId);
        const clean=new URL(window.location.href);clean.searchParams.delete('listing');
        history.replaceState({},document.title,clean.pathname+clean.search+clean.hash);
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,150));
    }
  }

  if(bookingId && access){
    await refreshServerUser();
    // Persist the guest credential only in the existing per-booking access store.
    saveBookingAccess(bookingId,access);
    try{
      await apiJson(`/api/customer/bookings/${encodeURIComponent(bookingId)}?accessToken=${encodeURIComponent(access)}`);
      await loadUnifiedCustomerBookings();
      document.getElementById('myBookingsBtn')?.click();
      showToast('Secure booking opened','success',1600);
    }catch(err){
      showToast(err.message||'This secure booking link is invalid or has been revoked.','error',2600);
    }finally{
      // Remove the credential from the visible address bar/history after consumption.
      const clean=new URL(window.location.href);
      clean.searchParams.delete('access');
      clean.searchParams.delete('booking');
      history.replaceState({},document.title,clean.pathname+clean.search+clean.hash);
    }
    return;
  }

  if(view==='supplier-payouts'||['return','refresh'].includes(qs.get('stripe'))){
    // Defer routing until every deferred supplier UI module has registered its listeners.
    await rioSupplierUiReady;
    await refreshServerUser();
    if(!['supplier','admin'].includes(currentServerUser?.role)){showToast('Sign in as the supplier to open payout settings.','error',2600);return;}
    const toggle=document.getElementById('supplierDashboardToggle');
    if(toggle&&toggle.getAttribute('aria-expanded')!=='true')toggle.click();
    stripeOnboardingNotice=[qs.get('stripe_onboarding'),qs.get('stripe'),qs.get('stripe_dashboard')].includes('refresh')?'expired':null;
    document.dispatchEvent(new CustomEvent('rentinorbit:open-supplier-payouts'));
    await refreshLiveStripeStatus();
    const clean=new URL(window.location.href);['view','stripe_onboarding','stripe','stripe_dashboard'].forEach(k=>clean.searchParams.delete(k));history.replaceState({},document.title,clean.pathname+clean.search+clean.hash);return;
  }
  if(view==='my-bookings'){
    const targetBooking=qs.get('booking')||'',payNow=qs.get('pay')==='1';
    // The bookings shell opens only for verified session/guest state. Startup
    // auth is asynchronous; route only after it has refreshed the UI guards.
    await refreshServerUser();
    await loadUnifiedCustomerBookings();
    document.getElementById('myBookingsBtn')?.click();
    if(targetBooking){
      document.querySelector(`.customer-booking-card[data-booking-id="${CSS.escape(targetBooking)}"]`)?.scrollIntoView({behavior:'smooth',block:'center'});
      if(payNow&&typeof prepareStripePayment==='function'){try{await prepareStripePayment(targetBooking,bookingAccessToken(targetBooking)||'');document.getElementById('securePaymentPanel')?.scrollIntoView({behavior:'smooth',block:'center'});}catch(err){showToast(err.message||'Unable to open payment.','error',2600);}}
    }
    const clean=new URL(window.location.href);['view','booking','pay'].forEach(k=>clean.searchParams.delete(k));history.replaceState({},document.title,clean.pathname+clean.search+clean.hash);return;
  } /* STAGING_BOOKING_PAYMENT_DEEPLINK_V2 */

  if(view==='supplier-bookings'){
    await refreshServerUser();
    if(!currentSupplier?.()){
      showToast('Sign in as the supplier to open booking management.','error',2600);
      return;
    }
    if(typeof refreshLiveSupplierBookings==='function'){
      await refreshLiveSupplierBookings();
    }
    await renderBookings();

    if(bookingId && typeof openLiveSupplierOrder==='function'){
      let opened=false;
      for(let attempt=0;attempt<8;attempt++){
        const found=Array.isArray(liveSupplierBookings)
          && liveSupplierBookings.some(b=>String(b.bookingId)===String(bookingId));
        if(found){
          openLiveSupplierOrder(bookingId);
          opened=true;
          break;
        }
        if(typeof refreshLiveSupplierBookings==='function') await refreshLiveSupplierBookings();
        await new Promise(resolve=>setTimeout(resolve,120));
      }
      if(opened){
        const clean=new URL(window.location.href);
        clean.searchParams.delete('view');
        clean.searchParams.delete('booking');
        history.replaceState({},document.title,clean.pathname+clean.search+clean.hash);
        return;
      }
      showToast('Booking could not be opened automatically. It is still available in supplier bookings.','error',2600);
    }

    const bookingSection=document.getElementById('supplierBookingsSection')
      || document.getElementById('bookingFilter')?.closest('section')
      || document.getElementById('bookingFilter')?.parentElement;
    bookingSection?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    document.getElementById('bookingFilter')?.focus({preventScroll:true});
    const clean=new URL(window.location.href);
    clean.searchParams.delete('view');
    history.replaceState({},document.title,clean.pathname+clean.search+clean.hash);
  }
  } finally { document.documentElement.classList.remove('rentinorbit-route-loading'); }
}

if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',()=>handleCustomerDeepLinkV81().catch(()=>{}),{once:true});
}else{
  handleCustomerDeepLinkV81().catch(()=>{});
}

// V93 — live supplier command center
function updateSupplierCommandCenterV93(){
  const bookings=Array.isArray(liveSupplierBookings)?liveSupplierBookings:[];
  const pending=bookings.filter(b=>b.status==='pending');
  const confirmed=bookings.filter(b=>b.status==='confirmed');
  const active=bookings.filter(b=>b.status==='active');
  const returned=bookings.filter(b=>['returned','completed'].includes(b.status));
  const revenue=bookings.filter(b=>['confirmed','active','returned','completed'].includes(b.status))
    .reduce((sum,b)=>sum+Math.max(0,Number(b.orderValue||0)),0);
  const totalQty=bookings.reduce((sum,b)=>sum+Math.max(0,Number(b.quantity||0)),0);
  const busyQty=bookings.filter(b=>['confirmed','active'].includes(b.status))
    .reduce((sum,b)=>sum+Math.max(0,Number(b.quantity||0)),0);
  const util=totalQty?Math.round((busyQty/totalQty)*100):0;
  const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value};
  set('kpiRevenue',money(revenue)); set('kpiBookings',String(confirmed.length+active.length));
  set('kpiPending',String(pending.length)); set('kpiUtil',`${util}%`);
  set('v93PendingCount',String(pending.length));set('v93UpcomingCount',String(confirmed.length));
  set('v93ActiveCount',String(active.length));set('v93ReturnedCount',String(returned.length));
  set('kpiPendingNote',pending.length?`${pending.length} request${pending.length===1?'':'s'} need a decision`:'Nothing waiting');
  set('kpiBookingsNote',`${confirmed.length} confirmed · ${active.length} active`);
  set('kpiRevenueNote',`${bookings.length} live booking${bookings.length===1?'':'s'} tracked`);  window.dispatchEvent(new CustomEvent('rentinorbit:supplier-bookings',{detail:{bookings:bookings.map(b=>({bookingId:b.bookingId,title:b.title,status:b.status,startDate:b.startDate,orderValue:Number(b.orderValue||0),platformFeeAmount:Number(b.platformFeeAmount||0),supplierAmount:Number(b.supplierAmount||0),paymentStatus:b.paymentStatus}))}}));
}
const v93RenderBookings=renderBookings;
renderBookings=async function(){
  await v93RenderBookings();
  updateSupplierCommandCenterV93();
};
document.querySelectorAll('[data-v93-filter]').forEach(card=>card.addEventListener('click',()=>{
  const filter=document.getElementById('bookingFilter');
  if(filter){filter.value=card.dataset.v93Filter;filter.dispatchEvent(new Event('change'))}
  document.getElementById('bookingTableBody')?.closest('.dashboard-panel')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
}));
document.getElementById('v93RefreshOps')?.addEventListener('click',()=>renderBookings());

// V94 — authoritative supplier inventory/pricing workspace
let v94SupplierListings=[];
async function loadSupplierInventoryV94(){
  const body=document.getElementById('v94InventoryBody');if(!body)return;
  body.innerHTML='<tr><td colspan="7">Kraunami skelbimai…</td></tr>';
  try{
    const data=await apiJson('/api/supplier/listings');
    // Archived records remain in the audit database, not in active inventory.
    v94SupplierListings=(Array.isArray(data.listings)?data.listings:[])
      .filter(l=>!['archived','deleted'].includes(String(l.lifecycleStatus||'').toLowerCase()) && String(l.moderationStatus||'active')!=='paused');
    const activeListings=v94SupplierListings.filter(l=>l.reviewStatus==='approved'&&l.active!==false&&
      (l.lifecycleStatus||'active')==='active'&&(l.moderationStatus||'active')==='active');
    const units=activeListings.reduce((n,l)=>n+Math.max(0,Number(l.quantity||0)),0);
    const capacity=activeListings.reduce((n,l)=>n+Math.max(0,Number(l.quantity||0))*Math.max(0,Number(l.priceDay||0)),0);
    const avg=activeListings.length?activeListings.reduce((n,l)=>n+Math.max(0,Number(l.priceDay||0)),0)/activeListings.length:0;
    const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v};
    set('v94ListingCount',String(activeListings.length));set('v94UnitCount',String(units));
    set('v94AvgRate',money(avg));set('v94DailyCapacity',money(capacity));
    const activeIds=new Set(activeListings.map(l=>l.id));
    window.dispatchEvent(new CustomEvent('rentinorbit:supplier-inventory',{detail:{listings:v94SupplierListings.map(l=>({id:l.id,title:l.title,status:l.status,active:activeIds.has(l.id),quantity:Number(l.quantity||0),priceDay:Number(l.priceDay||0)}))}}));
    const categoryKeys=new Map(Array.from(document.getElementById('listingCategory')?.options||[],option=>[option.value,option.dataset.i18nText]));
    const categoryLabel=category=>{
      const key=categoryKeys.get(category);
      return key?`<small data-i18n-text="${escapeHtml(key)}">${escapeHtml(uiText(key))}</small>`:`<small>${escapeHtml(category||'')}</small>`;
    };
    body.innerHTML=v94SupplierListings.map(l=>`<tr data-inventory-listing="${escapeHtml(l.id)}">
      <td><b>${escapeHtml(l.title||'Nuomojamas daiktas')}</b>${categoryLabel(l.category)}<small>${escapeHtml(({pending_review:'Laukia patvirtinimo',approved:'Patvirtintas',rejected:'Atmestas'})[l.reviewStatus]||'Laukia patvirtinimo')}</small>${l.reviewReason?'<small>'+escapeHtml(l.reviewReason)+'</small>':''}<small class="rio-review-next-step">${l.reviewStatus==='rejected'?'Pataisyk nurodytus trūkumus ir pateik skelbimą peržiūrai iš naujo.':l.reviewStatus==='approved'?'Skelbimas patvirtintas. Pakeitimai bus peržiūrėti iš naujo.':'Skelbimas paieškoje nerodomas. Palauk administratoriaus sprendimo.'}</small>${l.reviewStatus==='approved'&&l.listingRiskReconfirmationRequired===true?'<small class="rio-review-next-step" role="status"><strong>Reikia patvirtinti atsakomybės sąlygas.</strong> Redaguokite skelbimą, patvirtinkite visus atsakomybės teiginius ir pateikite peržiūrai iš naujo. Iki patvirtinimo naujos komercinės rezervacijos negalimos.</small>':''}</td>
      <td><b>${Math.max(0,Number(l.quantity||0))}</b> vnt.</td>
      <td>${money(Number(l.priceDay||0))}</td><td>${Number(l.priceWeek||0)>0?money(Number(l.priceWeek)):'—'}</td>
      <td>${Number(l.deposit||0)>0?money(Number(l.deposit)):'Nėra'}</td>
      <td>${escapeHtml([l.city,l.country].filter(Boolean).join(', ')||'—')}</td>
      <td><div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="secondary v94-edit-listing" data-listing="${escapeHtml(l.id)}" type="button">${l.reviewStatus==='approved'&&l.listingRiskReconfirmationRequired===true?'Atnaujinti atsakomybės deklaraciją':'Redaguoti ir pateikti peržiūrai'}</button>
        <button class="secondary v94-calendar-jump" data-listing="${escapeHtml(l.id)}" type="button">Atidaryti kalendorių</button>
        <button class="secondary v94-archive-listing" data-listing="${escapeHtml(l.id)}" type="button">Pašalinti skelbimą</button>
      </div></td>
    </tr>`).join('')||'<tr><td colspan="7">Aktyvių skelbimų nėra.</td></tr>';
    body.querySelectorAll('.v94-edit-listing').forEach(btn=>btn.addEventListener('click',()=>{
      const listing=v94SupplierListings.find(l=>String(l.id)===btn.dataset.listing);
      if(!listing)return;
      document.getElementById('openListingFormBtn').click();
      editingListing=listing;
      const fields={title:'Title',category:'Category',quantity:'Quantity',country:'Country',city:'City',
        priceDay:'PriceDay',priceWeek:'PriceWeek',deposit:'Deposit',delivery:'Delivery',
        description:'Description',bookingMode:'BookingMode',supplierResponseHours:'ResponseHours',
        cancellationPolicy:'CancellationPolicy',accommodationDelivery:'AccommodationDelivery',deliveryZones:'DeliveryZones',
        hotelDeliveryFee:'HotelDeliveryFee',minOrder:'MinOrder',minimumRentalDays:'MinimumRentalDays',deliveryLeadTime:'DeliveryLeadTime',
        deliveryWindow:'DeliveryWindow',latitude:'Latitude',longitude:'Longitude'};
      for(const [key,suffix] of Object.entries(fields)){
        const field=document.getElementById('listing'+suffix);
        if(field&&(listing[key]!=null||key==='minimumRentalDays'))field.value=listing[key]??1;
      }
      pendingListingPhotoUrls=[...(listing.photos||[])];
      document.getElementById('listingPhotos').required=pendingListingPhotoUrls.length<2;
      document.getElementById('listingPhotoPreview').textContent=pendingListingPhotoUrls.length+' išsaugotos nuotraukos';
    }));
    body.querySelectorAll('.v94-calendar-jump').forEach(btn=>btn.addEventListener('click',async()=>{
      const section=document.getElementById('supplierAvailabilitySection');
      if(!section)return;
      // The V178 simplified supplier interface hides the calendar by default.
      section.classList.add('supplier-v178-external-visible');
      const select=document.getElementById('supplierCalendarListing');
      if(select){
        const selected=btn.dataset.listing;
        select.innerHTML=v94SupplierListings.map(l=>`<option value="${escapeHtml(l.id)}">${escapeHtml(l.title||l.id)}</option>`).join('');
        select.value=selected;
      }
      initSupplierCalendarDates();
      // Reveal immediately; a slow calendar API must not make the click appear inert.
      section.scrollIntoView({behavior:'smooth',block:'start'});
      await renderSupplierAvailability();
    }));
    body.querySelectorAll('.v94-archive-listing').forEach(btn=>btn.addEventListener('click',async()=>{
      const listing=v94SupplierListings.find(l=>String(l.id)===String(btn.dataset.listing));
      if(!listing)return;
      if(!window.confirm(`Pašalinti „${listing.title}“ iš aktyvių skelbimų? Nuomos ir mokėjimų istorija bus išsaugota.`))return;
      btn.disabled=true;
      try{
        await apiJson('/api/supplier/listings/'+encodeURIComponent(listing.id)+'/archive',{method:'POST',body:'{}'});
        await loadSupplierInventoryV94();
        await hydrateListingsFromServer();
        showToast('Skelbimas pašalintas iš aktyvių nuomos pasiūlymų.','success');
      }catch(err){btn.disabled=false;showToast(err.message||'Nepavyko pašalinti skelbimo.','error');}
    }));
  }catch(err){body.innerHTML=`<tr><td colspan="7">${escapeHtml(err.message||'Nepavyko įkelti skelbimų')}</td></tr>`;}
}
document.getElementById('v94RefreshInventory')?.addEventListener('click',loadSupplierInventoryV94);
const v94InitSupplierAvailability=initSupplierAvailability;
initSupplierAvailability=function(){v94InitSupplierAvailability();loadSupplierInventoryV94().catch(()=>{})};

// V95 — supplier earnings & payout forecast
const SUPPLIER_FEE_RATE_V95=0.15;
function supplierFinanceRowsV95(){
  const bookings=Array.isArray(liveSupplierBookings)?liveSupplierBookings:[];
  return bookings.filter(b=>['confirmed','active','returned','completed'].includes(b.status)).map(b=>{
    const gross=Math.max(0,Number(b.orderValue||0));
    const hasPaymentSplit=Number.isFinite(Number(b.platformFeeAmount)) && Number.isFinite(Number(b.supplierAmount)) &&
      (Number(b.platformFeeAmount)>0 || Number(b.supplierAmount)>0 || b.paymentStatus==='paid');
    const fee=hasPaymentSplit?Math.max(0,Number(b.platformFeeAmount||0)):gross*SUPPLIER_FEE_RATE_V95;
    const net=hasPaymentSplit?Math.max(0,Number(b.supplierAmount||0)):Math.max(0,gross-fee);
    return {booking:b,gross,fee,net,authoritative:hasPaymentSplit,payoutStatus:String(b.payoutStatus||'not_ready')};
  });
}
function renderSupplierFinanceV95(){
  const body=document.getElementById('v95LedgerBody');if(!body)return;
  const rows=supplierFinanceRowsV95();
  const gross=rows.reduce((s,r)=>s+r.gross,0);
  const completed=rows.filter(r=>['returned','completed'].includes(r.booking.status)).reduce((s,r)=>s+r.gross,0);
  const progress=rows.filter(r=>['confirmed','active'].includes(r.booking.status)).reduce((s,r)=>s+r.gross,0);
  const fees=rows.reduce((s,r)=>s+r.fee,0),net=rows.reduce((s,r)=>s+r.net,0);
  const authoritativeCount=rows.filter(r=>r.authoritative).length;
  const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v};
  set('v95Gross',money(gross));set('v95Completed',money(completed));set('v95InProgress',money(progress));set('v95Fees',money(fees));set('v95Net',money(net));
  set('v95FeeNote',authoritativeCount===rows.length && rows.length
    ?'Naujų SCT užsakymų Stripe, Connect ir banko išmokų kaštus dengia platforma; nuomotojo dalis nemažinama'
    :`${authoritativeCount}/${rows.length} from payment records · remaining rows forecast at ${(SUPPLIER_FEE_RATE_V95*100).toFixed(0)}%`);
  set('v95LedgerSummary',String(rows.length)+' '+uiText('Bookings'));
  body.innerHTML=rows.length?rows.slice().sort((x,y)=>String(y.booking.startDate||'').localeCompare(String(x.booking.startDate||''))).slice(0,8).map(r=>`<tr><td><b>${escapeHtml(r.booking.bookingId||'—')}</b><small>${escapeHtml(r.booking.title||'Rental item')}</small></td><td><span class="status ${escapeHtml(r.booking.status)}">${escapeHtml(r.booking.status)}</span></td><td>${escapeHtml(r.booking.startDate||'—')} → ${escapeHtml(r.booking.endDate||'—')}</td><td>${money(r.gross)}</td><td>${money(r.fee)}</td><td><b>${money(r.net)}</b><small>${escapeHtml(window.rioSelfServiceText(r.payoutStatus==='transferred'?'transferred':r.authoritative?'recordedSplit':'forecast'))}</small></td></tr>`).join(''):'<tr><td colspan="6">No earnings activity yet.</td></tr>';
}
document.getElementById('v95OpenPayouts')?.addEventListener('click',()=>document.getElementById('supplierPaymentsBtn')?.click());
const v95RenderBookings=renderBookings;
renderBookings=async function(){await v95RenderBookings();renderSupplierFinanceV95()};
setTimeout(renderSupplierFinanceV95,0);

function renderMapListingPreviewV101(listing){
 const rail=document.getElementById('v101MapRail');if(!rail||!listing)return;
 const distance=listing._distanceKm!=null?`${listing._distanceKm.toFixed(1)} km away`:'';
 rail.innerHTML=`<article class="v101-map-card"><div class="v101-map-card-visual">${listing.category==='Photo & video'?'📷':listing.category==='Tools & equipment'?'🛠️':listing.category==='Transport'?'🚲':'📦'}</div><div class="eyebrow">${escapeHtml(listing.category||'Rental')}</div><h3>${escapeHtml(listing.title)}</h3><p>${escapeHtml([listing.city,listing.country].filter(Boolean).join(', '))}${distance?` · ${escapeHtml(distance)}`:''}</p><div class="v101-map-price"><b>€${Number(listing.priceDay||0).toFixed(2)}</b><span>/ day</span></div><div class="v101-map-tags"><span>✓ Secure booking</span><span>${listing.deliveryEnabled?'Delivery available':'Pickup'}</span></div><button class="primary" type="button" id="v101MapOpenListing">View rental</button></article>`;
 rail.querySelector('#v101MapOpenListing')?.addEventListener('click',()=>openListingDetail(listing.id));
}


// --- V124: supplier dashboard command navigation ---
(function(){
  function targetFor(key){
    const el=document.getElementById(key);
    if(!el)return null;
    if(key==='v94InventoryBody'||key==='bookingTableBody') return el.closest('.dashboard-panel')||el;
    return el;
  }
  function init(){
    document.querySelectorAll('[data-v124-target]').forEach(btn=>btn.addEventListener('click',()=>{
      const target=targetFor(btn.dataset.v124Target);
      if(btn.dataset.v124Target==='supplierPaymentsPanel'){
        document.getElementById('supplierPaymentsBtn')?.click();
      }
      target?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
      document.querySelectorAll('[data-v124-target]').forEach(x=>x.classList.toggle('active',x===btn));
    }));
    const pending=document.getElementById('v93PendingCount');
    const bookingsBtn=document.querySelector('[data-v124-target="bookingTableBody"]');
    if(pending&&bookingsBtn){new MutationObserver(()=>bookingsBtn.classList.toggle('attention',Number(pending.textContent||0)>0)).observe(pending,{childList:true,characterData:true,subtree:true});}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();


// --- V176: public focus + compact supplier dashboard ---
(function rentInOrbitV176SupplierUi(){
  const dashboard=document.getElementById('supplier-dashboard');
  const toggle=document.getElementById('supplierDashboardToggle');
  const switcher=document.getElementById('supplierViewSwitch');
  if(!dashboard || !toggle) return;

  function tr(key,fallback){
    try{return window.RentInOrbitI18n?.keyTranslations?.[window.RentInOrbitI18n.getLanguage()]?.[key] || fallback;}catch{return fallback;}
  }
  function setExpanded(expanded,{persist=true}={}){
    dashboard.classList.toggle('dashboard-expanded',expanded);
    document.body.classList.toggle('supplier-dashboard-expanded',expanded);
    toggle.setAttribute('aria-expanded',String(expanded));
    toggle.dataset.i18n=expanded?'supplier_panel_hide':'supplier_panel_show';
    toggle.textContent=expanded?tr('supplier_panel_hide','Hide dashboard'):tr('supplier_panel_show','Show dashboard');
    if(switcher) switcher.hidden=!expanded;
    if(persist){try{localStorage.setItem('rentinorbit_supplier_dashboard_open',expanded?'1':'0')}catch{}}
  }
  function setView(view,{persist=true}={}){
    const next=view==='list'?'list':'grid';
    dashboard.classList.toggle('supplier-view-list',next==='list');
    dashboard.classList.toggle('supplier-view-grid',next==='grid');
    dashboard.querySelectorAll('[data-supplier-view]').forEach(btn=>{
      const active=btn.dataset.supplierView===next;
      btn.classList.toggle('active',active);
      btn.setAttribute('aria-pressed',String(active));
    });
    if(persist){try{localStorage.setItem('rentinorbit_supplier_dashboard_view',next)}catch{}}
  }
  toggle.addEventListener('click',()=>setExpanded(!dashboard.classList.contains('dashboard-expanded')));
  switcher?.addEventListener('click',e=>{
    const btn=e.target.closest('[data-supplier-view]');
    if(btn) setView(btn.dataset.supplierView);
  });
  document.addEventListener('rentinorbit:language-changed',()=>setExpanded(dashboard.classList.contains('dashboard-expanded'),{persist:false}));
  let savedOpen='0', savedView='grid';
  try{savedOpen=localStorage.getItem('rentinorbit_supplier_dashboard_open')||'0';savedView=localStorage.getItem('rentinorbit_supplier_dashboard_view')||'grid'}catch{}
  setView(savedView,{persist:false});
  setExpanded(savedOpen==='1',{persist:false});

  const previous=window.refreshAuthUI || refreshAuthUI;
  if(typeof previous==='function'){
    refreshAuthUI=function(){
      const result=previous.apply(this,arguments);
      const active=!!currentSupplier?.();
      document.body.classList.toggle('supplier-authenticated',active);
      if(!active) setExpanded(false,{persist:false});
      return result;
    };
    refreshAuthUI();
  }
})();


// V182 supplier listing freshness confirmation.
async function injectSupplierFreshnessControl(){
  if(!serverUser || !['supplier','admin'].includes(serverUser.role)) return;
  const section=document.getElementById('supplierDashboard')||document.getElementById('list-item');
  if(!section || document.getElementById('confirmSupplierListingsBtn')) return;
  const box=document.createElement('div'); box.className='v182-freshness-control';
  box.innerHTML=`<div><strong data-i18n-text="Keep your listings live">${escapeHtml(uiText('Keep your listings live'))}</strong><span data-i18n-text="Confirm regularly that prices, quantities and availability are still correct.">${escapeHtml(uiText('Confirm regularly that prices, quantities and availability are still correct.'))}</span></div><button class="primary" id="confirmSupplierListingsBtn" type="button" data-i18n-text="Confirm all listings are current">${escapeHtml(uiText('Confirm all listings are current'))}</button>`;
  section.prepend(box);
  box.querySelector('button').addEventListener('click',async()=>{try{await ensureSupplierAccountRisk();const result=await apiJson('/api/supplier/listings/confirm-current',{method:'POST',body:'{}'});showToast(`${result.confirmed} listings confirmed and eligible to go live`,'success');await hydrateListingsFromServer();}catch(err){showToast(err.message,'error');}});
}
setTimeout(()=>injectSupplierFreshnessControl(),700);


// V187: keep the public pilot offer aligned with the server-side platform fee.
async function syncPublicPilotFee(){
  try{
    const cfg=await apiJson('/api/config');
    const fee=Math.max(0,Math.min(100,Number(cfg.platformFeePercent||15)));
    document.querySelectorAll('[data-platform-fee]').forEach(el=>{el.textContent=`${fee}%`});
  }catch{}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',syncPublicPilotFee,{once:true});else syncPublicPilotFee();


/* STAGING_CUSTOMER_PAY_DEEPLINK_V1 */
(function(){
  async function wait(ms){ return new Promise(resolve=>setTimeout(resolve,ms)); }

  async function openCustomerPaymentDeepLink(){
    try{
      const qs=new URLSearchParams(window.location.search);
      const bookingId=String(qs.get('booking')||'').trim();
      const pay=String(qs.get('pay')||'')==='1';
      if(!bookingId || !pay) return;

      for(let i=0;i<30;i++){
        if(typeof loadUnifiedCustomerBookings==='function' && typeof prepareStripePayment==='function') break;
        await wait(100);
      }
      if(typeof loadUnifiedCustomerBookings!=='function' || typeof prepareStripePayment!=='function') return;

      window.customerBookingFilter='all';
      await loadUnifiedCustomerBookings();

      const myBookingsButton=document.getElementById('myBookingsBtn');
      if(myBookingsButton) myBookingsButton.click();
      await wait(250);

      let card=null;
      try{
        const escaped=(window.CSS&&typeof CSS.escape==='function')?CSS.escape(bookingId):bookingId.replace(/["\\\\]/g,'\\\\$&');
        card=document.querySelector('.customer-booking-card[data-booking-id="'+escaped+'"]');
      }catch(_){}

      if(!card){
        await loadUnifiedCustomerBookings();
        await wait(150);
        try{
          const escaped=(window.CSS&&typeof CSS.escape==='function')?CSS.escape(bookingId):bookingId.replace(/["\\\\]/g,'\\\\$&');
          card=document.querySelector('.customer-booking-card[data-booking-id="'+escaped+'"]');
        }catch(_){}
      }

      if(card){
        card.classList.add('deep-linked-booking');
        card.scrollIntoView({behavior:'smooth',block:'center'});
      }

      const token=(typeof bookingAccessToken==='function' ? String(bookingAccessToken(bookingId)||'') : '');
      await prepareStripePayment(bookingId,token);
      await wait(150);

      const panel=document.getElementById('securePaymentPanel');
      if(panel){
        panel.hidden=false;
        panel.scrollIntoView({behavior:'smooth',block:'center'});
      }
    }catch(err){
      console.warn('customer payment deep-link failed',err?.message||err);
    }
  }

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',()=>setTimeout(openCustomerPaymentDeepLink,700),{once:true});
  }else{
    setTimeout(openCustomerPaymentDeepLink,700);
  }
})();


// STAGING_CUSTOMER_PAY_INLINE_V2
(function(){
  if(typeof prepareStripePayment!=='function') return;
  const previousPrepareStripePayment=prepareStripePayment;
  prepareStripePayment=async function(bookingId,paymentToken){
    const qs=new URLSearchParams(window.location.search);
    const deepPay=qs.get('pay')==='1' && String(qs.get('booking')||'')===String(bookingId||'');
    const panel=document.getElementById('securePaymentPanel');

    if(deepPay && panel){
      const raw=String(bookingId||'');
      const escaped=(window.CSS&&typeof window.CSS.escape==='function')
        ? window.CSS.escape(raw)
        : raw.replace(/["\\]/g,'\\$&');
      const card=document.querySelector('.customer-booking-card[data-booking-id="'+escaped+'"]');
      if(card && panel.parentElement!==card){
        panel.classList.add('staging-deeplink-payment-inline');
        card.appendChild(panel);
      }
    }

    const result=await previousPrepareStripePayment.apply(this,arguments);

    if(deepPay && panel && !panel.hidden){
      panel.style.marginTop='18px';
      panel.scrollIntoView({behavior:'smooth',block:'center'});
      try{
        panel.setAttribute('tabindex','-1');
        panel.focus({preventScroll:true});
      }catch{}
    }
    return result;
  };
})();

/* STAGING_CANCEL_UI_REFRESH_V1 */


/* STAGING_RENTAL_TRUST_V205: contract + controlled physical transfer */
(function(){
  const transferEndpoint=id=>'/api/rentals/bookings/'+encodeURIComponent(id);
  const t=(text)=>window.RentInOrbitI18n?.getLanguage?.()==='lt'?text:text;
  const safeId=id=>String(id||'').trim();

  // Display-only translations for historical English contract snapshots.
  // Never change the saved agreement or silently replace unknown legal clauses.
  const historicalTermsLt=new Map([
    ['Use the item only for its intended purpose.','Naudoti daiktą tik pagal paskirtį.'],
    ['Return the item on time in the condition received, allowing for normal wear.','Grąžinti daiktą laiku ir tokios būklės, kokios jis buvo gautas, atsižvelgiant į įprastą nusidėvėjimą.'],
    ['Damage, loss, cancellation and deposit handling follow the listing and RentInOrbit terms.','Žalai, praradimui, atšaukimui ir užstatui taikomos skelbimo bei RentInOrbit sąlygos.']
  ]);
  function agreementTermsForDisplay(snapshot){
    const terms=Array.isArray(snapshot?.terms)?snapshot.terms:[];
    const language=window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang||'lt';
    if(String(language).toLowerCase().split('-')[0]!=='lt')return terms;
    return terms.map(term=>historicalTermsLt.get(String(term).trim())||String(term));
  }
  function agreementCancellationLabel(value){
    const language=window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang||'lt';
    if(String(language).toLowerCase().split('-')[0]!=='lt')return String(value||'pagal skelbimą');
    return ({moderate:'Vidutinės',flexible:'Lanksčios',strict:'Griežtos'})[String(value||'')]||String(value||'pagal skelbimą');
  }

  function showResult(message,error=false){
    if(typeof showToast==='function')showToast(message,error?'error':'success',4000);
    else window.alert(message);
  }
  // The one-time PIN is shown in the renter's own booking card, never in a modal
  // alert or supplier view. Keep only in this tab's memory until expiry/reload.
  const renterVisiblePins=new Map();
  function showRenterCode(card,bookingId,purpose,result){
    if(!card || !card.isConnected || !/^\d{6}$/.test(String(result?.code||'')))return;
    const untilUsed=result.validUntilUsed===true || result.expiresAt===null;
    const expires=untilUsed?null:Date.parse(result.expiresAt||'');
    if(!untilUsed && (!Number.isFinite(expires)||expires<=Date.now()))return;
    const old=card.querySelector('.rio-renter-code');
    if(old)old.remove();
    const box=document.createElement('section');
    box.className='rio-renter-code';
    box.setAttribute('aria-label',purpose==='pickup'?'Daikto išdavimo kodas':'Daikto grąžinimo kodas');
    const heading=document.createElement('strong');
    heading.textContent=purpose==='pickup'?'Daikto išdavimo kodas':'Daikto grąžinimo kodas';
    const number=document.createElement('output');
    number.className='rio-renter-code-value';
    number.textContent=String(result.code);
    const note=document.createElement('small');
    note.textContent=untilUsed
      ? 'Vienkartinis kodas galioja iki panaudojimo. Atšaukus užsakymą jis nebegalios. Galite išsisaugoti prieš vykdami pas nuomotoją.'
      : 'Vienkartinis kodas. Galioja iki '+new Date(expires).toLocaleString('lt-LT')+'. Išsisaugokite jį prieš vykdami pas nuomotoją.';
    const copy=document.createElement('button');
    copy.type='button';
    copy.className='secondary';
    copy.textContent='Kopijuoti kodą';
    copy.addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(String(result.code));copy.textContent='Nukopijuota';}
      catch{copy.textContent='Pažymėkite ir nukopijuokite kodą';}
    });
    box.append(heading,number,note,copy);
    (card.querySelector('.customer-booking-actions')||card).appendChild(box);
  }
  // Customer actions are delegated: the customer list is frequently re-rendered.
  document.addEventListener('click',async e=>{
    const button=e.target.closest('[data-rio-trust-renter]');
    if(!button)return;
    const bookingId=safeId(button.dataset.bookingId),purpose=button.dataset.rioTrustRenter;
    if(!bookingId)return;
    const accessToken=typeof bookingAccessToken==='function'?bookingAccessToken(bookingId):'';
    button.disabled=true;
    try{
      if(purpose==='accept'){
        const data=await apiJson(transferEndpoint(bookingId)+'/trust'+(accessToken?'?accessToken='+encodeURIComponent(accessToken):''));
        const ag=data.agreement;
        if(!ag)throw Error('Nuomos sutartis nerasta.');
        if(ag.customerAcceptedAt && data.acceptanceEvidence?.customer?.verified===true){
          const card=button.closest('.customer-booking-card');
          if(card)await syncRenterTrustButton(card);
          showResult('Jūs jau patvirtinote šią sutartį.');
          return;
        }
        const terms=agreementTermsForDisplay(ag.snapshot);
        if(!window.confirm('NUOMOS SUTARTIES PATVIRTINIMAS\\n\\nDaiktas: '+String(ag.snapshot?.listingTitle||'daiktas')+
          '\\nLaikotarpis: '+String(ag.snapshot?.startDate||'')+' – '+String(ag.snapshot?.endDate||'')+
          '\\nGalutinė suma: €'+Number(ag.snapshot?.total||0).toFixed(2)+
          '\\nAtšaukimo sąlygos: '+agreementCancellationLabel(ag.snapshot?.cancellationPolicy)+
          '\\n\\n'+terms.map((term,i)=>(i+1)+'. '+term).join('\\n')+
          '\\n\\nSutartis sudaroma tarp nuomininko ir nuomotojo. RentInOrbit teikia tarpininkavimo paslaugą.\\n\\nAr sutinkate?'))return;
        await apiJson(transferEndpoint(bookingId)+'/agreement/accept',{method:'POST',body:JSON.stringify({accepted:true,accessToken})});
        showResult('Nuomos sutartis patvirtinta.');
        const card=[...document.querySelectorAll('.customer-booking-card[data-booking-id]')]
          .find(el=>el.dataset.bookingId===bookingId);
        if(card)await syncRenterTrustButton(card);
      }else{
        const result=await apiJson(transferEndpoint(bookingId)+'/transfer-code',{
          method:'POST',body:JSON.stringify({purpose,accessToken})
        });
        const card=[...document.querySelectorAll('.customer-booking-card[data-booking-id]')]
          .find(el=>el.dataset.bookingId===bookingId);
        if(!card)throw Error('Atnaujinkite užsakymų sąrašą, kad būtų galima parodyti kodą.');
        renterVisiblePins.set(bookingId+':'+purpose,result);
        showRenterCode(card,bookingId,purpose,result);
      }
    }catch(err){showResult(err.message||'Veiksmas nepavyko.',true)}
    finally{button.disabled=false;}
  });
  if(typeof openLiveSupplierOrder==='function'){
    const previous=openLiveSupplierOrder;
    openLiveSupplierOrder=function(bookingId){
      previous(bookingId);
      const b=Array.isArray(liveSupplierBookings)?liveSupplierBookings.find(v=>String(v.bookingId)===String(bookingId)):null;
      const actions=document.getElementById('supplierOrderActions');
      if(!b||!actions)return;
      // Old status transitions must not be usable without a customer transfer PIN.
      actions.querySelectorAll('[data-status="active"],[data-status="returned"]').forEach(btn=>btn.remove());
      actions.querySelectorAll('.return-booking-action,[data-v27-return-booking],.v27-return-booking').forEach(btn=>btn.remove());
      const pane=document.createElement('div');
      pane.className='supplier-order-card';
      pane.style.marginTop='14px';
      const state=String(b.status||'');
      pane.innerHTML='<h3>Nuomotojo valdymas · sutartis ir daikto perdavimas</h3>'+
        '<p class="muted"><strong>Išdavimui naudojamas nuomininko kodas.</strong> Grąžinimą nuomotojas patvirtina be antro kodo, nurodydamas daikto būklę. Nuomininkas apie tai informuojamas.</p>'+
        '<p class="muted">Tapatybės patikra: neatlikta. Kodo turėjimas savaime nepatvirtina asmens tapatybės.</p>'+
        '<div class="rio-supplier-agreement-status" role="status" aria-live="polite"></div>'+
        '<button class="secondary rio-supplier-agreement" type="button" disabled>Patvirtinti nuomos sutartį</button> '+
        (['confirmed','active'].includes(state)?'<button class="primary rio-supplier-transfer" type="button" data-purpose="'+(state==='confirmed'?'pickup':'return')+'">'+(state==='confirmed'?'Įvesti nuomininko išdavimo kodą':'Patvirtinti grąžinimą')+'</button>':'');
      actions.appendChild(pane);
      const agreementButton=pane.querySelector('.rio-supplier-agreement');
      const agreementStatus=pane.querySelector('.rio-supplier-agreement-status');
      const transferButton=pane.querySelector('.rio-supplier-transfer');
      if(transferButton)transferButton.disabled=true;
      const applySupplierAgreementState=(agreement,evidence)=>{
        if(!pane.isConnected)return;
        const supplierAccepted=Boolean(agreement?.supplierAcceptedAt);
        const customerAccepted=Boolean(agreement?.customerAcceptedAt);
        const supplierVerified=supplierAccepted && evidence?.supplier?.verified===true;
        const customerVerified=customerAccepted && evidence?.customer?.verified===true;
        agreementButton.hidden=supplierVerified;
        agreementButton.disabled=supplierVerified;
        agreementButton.textContent=supplierAccepted && !supplierVerified?'Pakartotinai patvirtinti nuomotojo sutartį':'Patvirtinti nuomos sutartį';
        const describe=(party,accepted,verified,at)=>
          party+': '+(!accepted?'nepatvirtinta':verified
            ? 'patvirtinta '+new Date(at).toLocaleString('lt-LT')
            : 'patvirtinimo įrodymas nepatikrintas');
        agreementStatus.textContent=[
          describe('Nuomotojo sutartis',supplierAccepted,supplierVerified,agreement?.supplierAcceptedAt),
          describe('Nuomininko sutartis',customerAccepted,customerVerified,agreement?.customerAcceptedAt)
        ].join(' | ');
        if(transferButton){
          transferButton.disabled=!(supplierVerified&&customerVerified);
          transferButton.title=transferButton.disabled?'Reikia abiejų šalių atskirų patvirtinimų su patikrinamais įrašais.':'';
        }
      };
      const refreshSupplierAgreementState=async()=>{
        const data=await apiJson(transferEndpoint(bookingId)+'/trust');
        if(!data.agreement)throw Error('Sutartis nerasta.');
        applySupplierAgreementState(data.agreement,data.acceptanceEvidence);
        return data.agreement;
      };
      refreshSupplierAgreementState().then(agreement=>{
        if(pane.isConnected&&!agreementButton.hidden)agreementButton.disabled=false;
      }).catch(()=>{
        if(!pane.isConnected)return;
        agreementButton.disabled=true;
        if(transferButton)transferButton.disabled=true;
        agreementStatus.textContent='Nepavyko patikrinti sutarties būsenos. Atnaujinkite užsakymą.';
      });
      agreementButton.addEventListener('click',async function(){
        this.disabled=true;
        try{
          const ag=await refreshSupplierAgreementState();
          if(ag.supplierAcceptedAt && agreementButton.hidden){
            showResult('Jūs jau patvirtinote šią sutartį.');
            return;
          }
          const terms=agreementTermsForDisplay(ag.snapshot);
          if(!window.confirm('NUOMOTOJO SUTARTIES PATVIRTINIMAS\n\nDaiktas: '+
            String(ag.snapshot?.listingTitle||b.title||'daiktas')+
            '\nNuoma: '+String(ag.snapshot?.startDate||'')+' – '+String(ag.snapshot?.endDate||'')+
            '\nGalutinė suma: €'+Number(ag.snapshot?.total||0).toFixed(2)+
            '\n\n'+terms.map((term,i)=>(i+1)+'. '+term).join('\n')+
            '\n\nAr patvirtinate šią sutartį su nuomininku?'))return;
          const result=await apiJson(transferEndpoint(bookingId)+'/agreement/accept',{
            method:'POST',body:JSON.stringify({accepted:true})
          });
          await refreshSupplierAgreementState();
          showResult('Nuomos sutartis patvirtinta.');
        }catch(err){showResult(err.message,true)}
        finally{
          if(pane.isConnected){
            try{
              const ag=await refreshSupplierAgreementState();
              agreementButton.disabled=agreementButton.hidden;
            }catch{agreementButton.disabled=true;}
          }
        }
      });
      pane.querySelector('.rio-supplier-transfer')?.addEventListener('click',async function(){
        const purpose=this.dataset.purpose;
        let code=null,returnCondition=null,returnNotes=null;
        if(purpose==='pickup'){
          code=window.prompt('Įveskite šešių skaitmenų NUOMININKO išdavimo kodą:','');
          if(code===null)return;
        }else{
          const condition=window.prompt('Grąžinto daikto būklė: good (tvarkingas), damaged (apgadintas) arba missing (trūksta dalių).','good');
          if(condition===null)return;
          returnCondition=String(condition).toLowerCase().trim();
          if(!['good','damaged','missing'].includes(returnCondition)){
            showResult('Pasirinkite good, damaged arba missing.',true);return;
          }
          if(returnCondition!=='good'){
            const notes=window.prompt('Aprašykite pastebėtus pažeidimus ar trūkumus:','');
            if(notes===null)return;
            if(!notes.trim()){showResult('Būtina aprašyti pažeidimus arba trūkumus.',true);return;}
            returnNotes=notes.trim();
          }
          if(!window.confirm('Patvirtinti, kad daiktą fiziškai gavote atgal? Nuomininkui bus išsiųstas pranešimas, o kilus nesutarimui jis galės pradėti ginčą.'))return;
        }
        this.disabled=true;
        try{
          await apiJson(transferEndpoint(bookingId)+(purpose==='return'?'/return-confirm':'/transfer-confirm'),{
            method:'POST',
            body:JSON.stringify(purpose==='return'
              ? {returnCondition,returnNotes}
              : {purpose:'pickup',code})
          });
          showResult(purpose==='pickup'?'Daiktas išduotas ir užfiksuotas.':'Daikto grąžinimas užfiksuotas. Nuomininko paskyroje sukurtas pranešimas.');
          await refreshLiveSupplierBookings();
          await renderBookings();
          openLiveSupplierOrder(bookingId);
        }catch(err){showResult(err.message,true)}finally{this.disabled=false;}
      });
    };
  }
  const renterTrustLabels={
    lt:{accept:'Patvirtinti nuomos sutartį',pickup:'Gauti išdavimo kodą',return:'Gauti grąžinimo kodą'},
    en:{accept:'Accept rental agreement',pickup:'Get pickup code',return:'Get return code'},
    es:{accept:'Aceptar contrato de alquiler',pickup:'Obtener código de entrega',return:'Obtener código de devolución'},
    de:{accept:'Mietvertrag bestätigen',pickup:'Abholcode erhalten',return:'Rückgabecode erhalten'},
    ru:{accept:'Подтвердить договор аренды',pickup:'Получить код выдачи',return:'Получить код возврата'}
  };
  const renterTrustLabel=purpose=>{
    const lang=window.RentInOrbitI18n?.getLanguage?.()||'lt';
    return (renterTrustLabels[lang]||renterTrustLabels.lt)[purpose];
  };
  // The server agreement is authoritative: payment alone cannot unlock pickup
  // or cause two mutually exclusive next-action buttons to appear together.
  async function syncRenterTrustButton(card){
    const actions=card.querySelector('.customer-booking-actions');
    if(!actions)return;
    const id=card.dataset.bookingId;
    const status=String(card.dataset.bookingStatus||'').toLowerCase();
    const payment=String(card.dataset.paymentStatus||'').toLowerCase();
    const existing=card.querySelector('.rio-renter-trust');
    if(existing)existing.remove();
    const oldCode=card.querySelector('.rio-renter-code');
    if(oldCode)oldCode.remove();
    const cachedPurpose=status==='active'?'return':'pickup';
    const cached=renterVisiblePins.get(id+':'+cachedPurpose);
    if(cached && (cached.validUntilUsed===true || Date.parse(cached.expiresAt||'')>Date.now()) &&
       ((cachedPurpose==='pickup'&&status==='confirmed')||(cachedPurpose==='return'&&status==='active'))){
      showRenterCode(card,id,cachedPurpose,cached);
    }else if(cached){
      renterVisiblePins.delete(id+':'+cachedPurpose);
    }
    const create=(purpose,label)=>{
      const div=document.createElement('div');
      div.className='rio-renter-trust';
      const button=document.createElement('button');
      button.className='secondary';
      button.type='button';
      button.dataset.rioTrustRenter=purpose;
      button.dataset.bookingId=id;
      button.textContent=label;
      div.appendChild(button);
      actions.appendChild(div);
    };
    if(status==='active'){
      const hint=document.createElement('p');
      hint.className='muted rio-renter-transfer-hint';
      hint.textContent='Grąžinimą užfiksuos nuomotojas priėmęs daiktą. Papildomo kodo nereikia. Jei nesutinkate su būklės įvertinimu, galite pradėti ginčą.';
      const wrap=document.createElement('div');
      wrap.className='rio-renter-trust';
      wrap.appendChild(hint);
      actions.appendChild(wrap);
      return;
    }
    if(!['pending','confirmed'].includes(status))return;
    // Only the renter who owns the booking can request a renter PIN.
    // For signed-in users the list is populated from their server-owned bookings.
    if(currentServerUser && card.dataset.rioAuthenticatedCustomerBooking!=='true')return;
    const accessToken=typeof bookingAccessToken==='function'?bookingAccessToken(id):'';
    try{
      const data=await apiJson('/api/rentals/bookings/'+encodeURIComponent(id)+'/trust'+
        (accessToken?'?accessToken='+encodeURIComponent(accessToken):''));
      if(!card.isConnected)return;
      if(!data.agreement?.customerAcceptedAt){
        create('accept',renterTrustLabel('accept'));
        const info=document.createElement('p');
        info.className='muted rio-renter-transfer-hint';
        info.textContent='Perdavimo kodą rasite šiame užsakyme, kai patys patvirtinsite nuomos sutartį, nuomotojas patvirtins rezervaciją ir apmokėjimas bus sėkmingas. Nuomotojas turi atskirai patvirtinti savo sutartį prieš perduodamas daiktą. Kodas galioja iki panaudojimo.';
        actions.appendChild(info);
      }else if(data.acceptanceEvidence?.customer?.verified!==true){
        create('accept',renterTrustLabel('accept'));
      }else if(status==='confirmed' && ['paid','succeeded'].includes(payment)){
        create('pickup',renterTrustLabel('pickup'));
      }else if(data.agreement?.customerAcceptedAt){
        const notice=document.createElement('p');
        notice.className='muted rio-renter-transfer-hint';
        notice.textContent=status==='pending'
          ? 'Išdavimo kodą galėsite gauti čia, kai nuomotojas patvirtins užsakymą ir bus atliktas apmokėjimas.'
          : 'Išdavimo kodą galėsite gauti čia po sėkmingo apmokėjimo.';
        const wrapper=document.createElement('div');
        wrapper.className='rio-renter-trust';
        wrapper.appendChild(notice);
        actions.appendChild(wrapper);
      }
    }catch{
      // Fail closed: do not expose a pickup CTA without verified consent.
      // "Peržiūrėti sutartį" remains available via Daugiau veiksmų.
    }
  }
  document.addEventListener('rentinorbit:language-changed',()=>{
    document.querySelectorAll('[data-rio-trust-renter]').forEach(button=>{
      button.textContent=renterTrustLabel(button.dataset.rioTrustRenter);
    });
  });
  function addCustomerTrustControls(){
    document.querySelectorAll('.customer-booking-card[data-booking-id]').forEach(card=>{
      if(card.dataset.rioTrustLoaded==='true')return;
      card.dataset.rioTrustLoaded='true';
      syncRenterTrustButton(card);
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{
    const host=document.getElementById('customerBookingsList');if(host)new MutationObserver(()=>addCustomerTrustControls()).observe(host,{childList:true});
    addCustomerTrustControls();
  },{once:true});
  else{
    const host=document.getElementById('customerBookingsList');if(host)new MutationObserver(()=>addCustomerTrustControls()).observe(host,{childList:true});
    addCustomerTrustControls();
  }
})();



// V248 — server-backed supplier trader declaration and traceability draft.
// Status declaration is not Stripe KYC and does not verify business identity.
(function initTraderTraceabilityV248(){
 const panel=document.getElementById('rioTraderPanel');
 const statusForm=document.getElementById('rioTraderDeclaration');
 const profileForm=document.getElementById('rioTraderBusinessForm');
 if(!panel||!statusForm||!profileForm)return;
 const byId=id=>document.getElementById(id);
 const message=byId('rioTraderMessage'),status=byId('rioTraderStatus');
 const kind=byId('rioTraderKind'),saveStatus=byId('rioTraderSaveStatus');
 const saveProfile=byId('rioTraderSaveProfile');
 let currentKind='undeclared';
 const showBusiness=()=>{profileForm.hidden=kind.value!=='trader';};
 function clearProfile(){
   for(const id of ['rioTraderLegalName','rioTraderPhone','rioTraderEmail','rioTraderRegister',
     'rioTraderNumber','rioTraderAddress'])byId(id).value='';
   byId('rioTraderCompliance').checked=false;
 }
 async function load(){
   message.textContent='';
   try{
     const auth=await apiJson('/api/auth/me');
     if(!['supplier','admin'].includes(auth?.user?.role)){
       status.textContent='Prisijunkite prie tiekėjo paskyros, kad galėtumėte nurodyti statusą.';
       statusForm.hidden=true;profileForm.hidden=true;return;
     }
     const [declared,details]=await Promise.all([
       apiJson('/api/supplier/trader-status'),
       apiJson('/api/supplier/trader-profile')
     ]);
     statusForm.hidden=false;
     currentKind=declared.trader?.status||'undeclared';
     kind.value=currentKind==='undeclared'?'':currentKind;
     byId('rioTraderConfirm').checked=false;
     showBusiness();
     const profile=details.profile;
     if(profile){
       byId('rioTraderLegalName').value=profile.legalName||'';
       byId('rioTraderPhone').value=profile.contactPhone||'';
       byId('rioTraderEmail').value=profile.contactEmail||'';
       byId('rioTraderRegister').value=profile.registerName||'';
       byId('rioTraderNumber').value=profile.registerNumber||'';
       byId('rioTraderAddress').value=profile.contactAddress||'';
       byId('rioTraderCompliance').checked=!!profile.euComplianceCertified;
     }else clearProfile();
     const label=currentKind==='private'?'Privatus nuomotojas':
       currentKind==='trader'?'Verslininkas':'Statusas nepasirinktas';
     const verified=declared.trader?.verified===true&&profile?.verified===true;
     status.textContent=label+' · '+(verified?'patikrinta':'nepatikrinta')+
       (profile&&!verified?' · verslo duomenys pateikti':'');
   }catch(err){
     statusForm.hidden=true;profileForm.hidden=true;
     status.textContent=err.status===403?'Prisijunkite prie tiekėjo paskyros.':
       'Nepavyko įkelti duomenų. Paspauskite „Atnaujinti“.';
   }
 }
 kind.addEventListener('change',()=>{
   showBusiness();
   byId('rioTraderConfirm').checked=false;
   message.textContent=kind.value!==currentKind
     ?'Prieš pateikdami duomenis pirmiausia išsaugokite statusą.':'';
 });
 statusForm.addEventListener('submit',async e=>{
   e.preventDefault();
   if(!kind.value||!byId('rioTraderConfirm').checked)return;
   saveStatus.disabled=true;
   try{
     await apiJson('/api/supplier/trader-status',{
       method:'POST',body:JSON.stringify({status:kind.value,confirmed:true})
     });
     await load();
     message.textContent='Statusas išsaugotas. Tai dar nėra tapatybės patikra.';
   }catch(err){message.textContent=err.message||'Nepavyko išsaugoti statuso.';}
   finally{saveStatus.disabled=false;}
 });
 profileForm.addEventListener('submit',async e=>{
   e.preventDefault();
   if(currentKind!=='trader'){
     message.textContent='Pirmiausia išsaugokite verslininko statusą.';return;
   }
   saveProfile.disabled=true;
   try{
     const payload={
       legalName:byId('rioTraderLegalName').value.trim(),
       contactPhone:byId('rioTraderPhone').value.trim(),
       contactEmail:byId('rioTraderEmail').value.trim(),
       registerName:byId('rioTraderRegister').value.trim(),
       registerNumber:byId('rioTraderNumber').value.trim(),
       contactAddress:byId('rioTraderAddress').value.trim(),
       euComplianceCertified:byId('rioTraderCompliance').checked
     };
     const result=await apiJson('/api/supplier/trader-profile',{
       method:'POST',body:JSON.stringify(payload)
     });
     status.textContent='Verslininkas · '+(result.profile?.verified
       ?'patikrinta':'verslo duomenys pateikti, nepatikrinta');
     message.textContent='Duomenys išsaugoti. Tapatybės patikra dar neatlikta.';
   }catch(err){message.textContent=err.message||'Nepavyko išsaugoti duomenų.';}
   finally{saveProfile.disabled=false;}
 });
 byId('rioTraderReload')?.addEventListener('click',load);
 document.getElementById('supplierAccountBtn')?.addEventListener('click',()=>{load().catch(()=>{});});
 document.getElementById('supplierDashboardToggle')?.addEventListener('click',()=>{load().catch(()=>{});});
 document.querySelector('[data-v124-target="rioTraderPanel"]')?.addEventListener('click',()=>{load().catch(()=>{});});
 window.addEventListener('rentinorbit:auth-changed',()=>{load().catch(()=>{});});
 // Load once after app authentication is initialized, never persist drafts locally.
 load().catch(()=>{});
})();


// V249 — administrator review of trader evidence; the UI cannot verify identity.
(function initAdminTraderReviewV249(){
 const list=document.getElementById('rioAdminReviewList');
 const msg=document.getElementById('rioAdminReviewMessage');
 if(!list||!msg)return;
 async function refresh(){
  try{
   const data=await apiJson('/api/admin/trader-reviews');
   const profiles=Array.isArray(data.profiles)?data.profiles:[];
   list.innerHTML=profiles.map(p=>
     '<article class="admin-card rio-review" data-id="'+escapeHtml(p.userId)+'" data-submitted="'+escapeHtml(p.submittedAt||'')+'">'+
     '<h4>'+escapeHtml(p.legalName||'Tiekėjas')+'</h4>'+
     '<p>'+escapeHtml(p.email||'')+' · '+(p.verifiedAt?'Patikrinta':'Nepatikrinta')+'</p>'+
     '<details><summary>Peržiūrėti pateiktus duomenis</summary>'+
       '<p>'+escapeHtml(p.contactAddress||'')+'</p>'+
       '<p>'+escapeHtml(p.contactPhone||'')+' · '+escapeHtml(p.contactEmail||'')+'</p>'+
       '<p>'+escapeHtml(p.registerName||'')+' · '+escapeHtml(p.registerNumber||'')+'</p></details>'+
     '<form class="auth-form rio-review-form">'+
       '<label>Patikros bylos arba įrodymo nuoroda<input name="evidenceReference" required minlength="8" maxlength="180"></label>'+
       '<label>Sprendimo motyvai<textarea name="reviewNote" required minlength="8" maxlength="600"></textarea></label>'+
       '<label><input type="checkbox" name="identityChecked"> Tapatybė patikrinta atskiru kanalu</label>'+
       '<label><input type="checkbox" name="contactChecked"> Kontaktai patikrinti</label>'+
       '<label><input type="checkbox" name="registryChecked"> Registro ar veiklos statusas patikrintas</label>'+
       '<label><input type="checkbox" name="paymentAccountChecked"> Mokėjimų paskyra patikrinta</label>'+
       '<div><button class="primary" type="submit" name="decision" value="approved" '+(p.verifiedAt?'disabled':'')+'>Patvirtinti</button> '+
       '<button class="secondary" type="submit" name="decision" value="rejected">Atmesti</button></div>'+
     '</form></article>'
   ).join('')||'<p>Patikros paraiškų nėra.</p>';
   list.querySelectorAll('.rio-review-form').forEach(form=>{
     form.addEventListener('submit',async e=>{
       e.preventDefault();
       const decision=e.submitter?.value;
       if(!['approved','rejected'].includes(decision))return;
       if(decision==='approved'&&!window.confirm('Patvirtinate, kad visi keturi nepriklausomi patikrinimai atlikti?'))return;
       const card=form.closest('.rio-review');
       const fd=new FormData(form);
       const payload={decision,submittedAt:card.dataset.submitted,
         evidenceReference:String(fd.get('evidenceReference')||'').trim(),
         reviewNote:String(fd.get('reviewNote')||'').trim(),
         identityChecked:fd.has('identityChecked'),contactChecked:fd.has('contactChecked'),
         registryChecked:fd.has('registryChecked'),paymentAccountChecked:fd.has('paymentAccountChecked')};
       form.querySelectorAll('button').forEach(button=>button.disabled=true);
       try{
         await apiJson('/api/admin/trader-reviews/'+encodeURIComponent(card.dataset.id),
           {method:'POST',body:JSON.stringify(payload)});
         msg.textContent='Sprendimas užregistruotas.';
         await refresh();
       }catch(err){
         msg.textContent=err.message||'Nepavyko išsaugoti sprendimo.';
         form.querySelectorAll('button').forEach(button=>button.disabled=false);
       }
     });
   });
  }catch(err){
   if(err.status!==401&&err.status!==403)msg.textContent=err.message||'Nepavyko įkelti patikrų.';
  }
 }
 document.getElementById('rioAdminReviewRefresh')?.addEventListener('click',refresh);
 document.getElementById('refreshAdminBtn')?.addEventListener('click',refresh);
})();

// Compatibility surface for the older limited onboarding flow. General v1 uses the Payouts workspace.
{
  const pilot = document.createElement('section');
  pilot.className = 'dashboard-section';
  pilot.id = 'supplierBankOnboarding';
  pilot.hidden = true;
  pilot.innerHTML = '<h2></h2><p data-bank-onboarding-help></p><button class="primary" type="button" aria-describedby="supplierBankOnboardingHelp"></button> <button class="secondary" type="button"></button> <button class="secondary" type="button" hidden></button><p role="status"></p>';
  document.querySelector('#list-item')?.after(pilot);
  const [connect, refresh, manage] = pilot.querySelectorAll('button');
  const message = pilot.querySelector('[role=status]');
  const help = pilot.querySelector('[data-bank-onboarding-help]');
  help.id = 'supplierBankOnboardingHelp';
  const bankCopy = {
    lt:['Banko sąskaita išmokoms','Atidarysime „Stripe“, mūsų mokėjimų partnerio, saugią formą. Joje įveskite savo banko sąskaitos numerį (IBAN) ir, jei reikės, patvirtinkite tapatybę. Baigę grįšite į „RentInOrbit“.','Pridėti banko sąskaitą','Patikrinti išmokų parengtį','Nepavyko atidaryti banko sąskaitos pridėjimo formos. Pabandykite vėliau.','Banko sąskaita parengta išmokoms.','Banko sąskaita dar nepatvirtinta. Užbaikite patvirtinimą mokėjimų partnerio formoje.','Nepavyko patikrinti išmokų parengties. Pabandykite vėliau.'],
    en:['Bank account for payouts','We’ll open a secure form provided by Stripe, our payments partner. Enter your bank account number (IBAN) and verify your identity if asked. When you finish, you’ll return to RentInOrbit.','Add bank account','Check payout readiness','Couldn’t open the bank account form. Try again later.','Your bank account is ready for payouts.','Your bank account is not verified yet. Complete verification in our payments partner’s form.','Couldn’t check payout readiness. Try again later.'],
    es:['Cuenta bancaria para cobros','Abriremos un formulario seguro de Stripe, nuestro proveedor de pagos. Introduce el número de tu cuenta bancaria (IBAN) y verifica tu identidad si se te solicita. Al terminar, volverás a RentInOrbit.','Añadir cuenta bancaria','Comprobar el estado de los cobros','No se pudo abrir el formulario de cuenta bancaria. Inténtalo más tarde.','Tu cuenta bancaria está lista para recibir cobros.','Tu cuenta bancaria aún no está verificada. Completa la verificación en el formulario de nuestro proveedor de pagos.','No se pudo comprobar el estado de los cobros. Inténtalo más tarde.'],
    de:['Bankkonto für Auszahlungen','Wir öffnen ein sicheres Formular unseres Zahlungspartners Stripe. Gib dort deine Bankverbindung (IBAN) ein und bestätige bei Bedarf deine Identität. Danach kehrst du zu RentInOrbit zurück.','Bankkonto hinzufügen','Auszahlungsstatus prüfen','Das Formular für das Bankkonto konnte nicht geöffnet werden. Versuche es später erneut.','Dein Bankkonto ist für Auszahlungen bereit.','Dein Bankkonto ist noch nicht bestätigt. Schließe die Bestätigung im Formular unseres Zahlungspartners ab.','Der Auszahlungsstatus konnte nicht geprüft werden. Versuche es später erneut.'],
    ru:['Банковский счёт для выплат','Мы откроем защищённую форму нашего платёжного партнёра Stripe. Укажите номер банковского счёта (IBAN) и при необходимости подтвердите личность. Затем вы вернётесь в RentInOrbit.','Добавить банковский счёт','Проверить готовность к выплатам','Не удалось открыть форму для добавления банковского счёта. Попробуйте позже.','Банковский счёт готов к выплатам.','Банковский счёт ещё не подтверждён. Завершите проверку в форме нашего платёжного партнёра.','Не удалось проверить готовность к выплатам. Попробуйте позже.']
  };
  const bankV1Copy={
    lt:['Tvarkyti banko sąskaitą','Ankstesnis registracijos bandymas tikrinamas. Naujos paskyros dar nekursime.','Nepavyko atidaryti banko sąskaitos nustatymų.'],
    en:['Manage bank account','The previous onboarding attempt is under review. We will not create another account yet.','Couldn’t open bank account settings.'],
    es:['Gestionar cuenta bancaria','Estamos revisando el intento anterior. Todavía no crearemos otra cuenta.','No se pudo abrir la configuración de la cuenta bancaria.'],
    de:['Bankkonto verwalten','Der vorherige Registrierungsversuch wird geprüft. Wir erstellen noch kein weiteres Konto.','Die Bankkontoeinstellungen konnten nicht geöffnet werden.'],
    ru:['Управлять банковским счётом','Предыдущая попытка регистрации проверяется. Пока мы не создадим ещё один аккаунт.','Не удалось открыть настройки банковского счёта.']
  };
  let messageIndex = null, v1Pilot=false, v1Message=null;
  function localizeBankOnboarding() {
    const lang=window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang;
    const copy=bankCopy[lang]||bankCopy.lt;
    const v1Copy=bankV1Copy[lang]||bankV1Copy.lt;
    pilot.querySelector('h2').textContent=copy[0];
    help.textContent=copy[1];
    connect.textContent=copy[2];
    refresh.textContent=copy[3];
    manage.textContent=v1Copy[0];
    message.textContent=v1Message!==null?v1Copy[v1Message]:messageIndex===null?'':copy[messageIndex];
  }
  document.addEventListener('rentinorbit:language-changed',localizeBankOnboarding);
  localizeBankOnboarding();
  let generation = 0;
  function stripePilotRedirect(value) {
    const url=new URL(value);
    if(url.protocol!=='https:'||url.port||url.username||url.password||
       !['connect.stripe.com','accounts.stripe.com','dashboard.stripe.com'].includes(url.hostname))throw Error('Invalid onboarding URL');
    window.location.assign(url.href);
  }
  function applyV1PilotStatus(status) {
    manage.hidden=!(v1Pilot&&status.connectApi==='v1_express_sct_live'&&status.detailsSubmitted===true);
    v1Message=v1Pilot&&status.state==='reconciliation_required'?1:null;
    connect.disabled=v1Message===1;
  }
  async function showPilot() {
    const current = ++generation;
    pilot.hidden = true;
    manage.hidden=true;
    v1Pilot=false;
    v1Message=null;
    messageIndex=null;
    connect.disabled=false;
    localizeBankOnboarding();
    try {
      const config = await apiJson('/api/config');
      if (current!==generation) return;
      pilot.hidden = !config.publicConnectPilot || config.publicConnectV1Onboarding===true;
      v1Pilot=config.publicConnectV1Pilot===true&&!pilot.hidden;
      if(v1Pilot){
        const status=await apiJson('/api/stripe/connect/status');
        if(current===generation){applyV1PilotStatus(status);localizeBankOnboarding();}
      }
    } catch {}
  }
  document.addEventListener('rentinorbit:auth-ui-updated', showPilot);
  showPilot();
  connect.addEventListener('click', async () => {
    const current=generation;
    connect.disabled = true;
    try {
      await apiJson('/api/stripe/connect/create-account', {method:'POST', body:JSON.stringify({
        country:'LT', legalEntityType:'individual', onboardingRequested:true
      })});
      if(current!==generation)return;
      const {url} = await apiJson('/api/stripe/connect/hosted-onboarding-link', {method:'POST', body:'{}'});
      if(current===generation)stripePilotRedirect(url);
    } catch (error) {
      if(current===generation){
        messageIndex = 4;
        v1Message=v1Pilot&&/RECONCILIATION_REQUIRED|REVIEW_REQUIRED/.test(error?.code||'')?1:null;
        localizeBankOnboarding();
      }
    } finally { if(current===generation)connect.disabled = v1Message===1; }
  });
  refresh.addEventListener('click', async () => {
    const current=generation;
    refresh.disabled = true;
    try {
      const status = await apiJson('/api/stripe/connect/status');
      if(current!==generation)return;
      applyV1PilotStatus(status);
      messageIndex = status.bankPayoutsReady ? 5 : 6;
      localizeBankOnboarding();
    } catch {
      if(current===generation){messageIndex = 7;localizeBankOnboarding();}
    } finally { refresh.disabled = false; }
  });
  manage.addEventListener('click',async()=>{
    if(!v1Pilot||manage.hidden)return;
    const current=generation;
    manage.disabled=true;
    try{
      const {url}=await apiJson('/api/stripe/connect/login-link',{method:'POST',body:'{}'});
      if(current===generation)stripePilotRedirect(url);
    }catch{
      if(current===generation){v1Message=2;localizeBankOnboarding();}
    }finally{manage.disabled=false;}
  });
}

const stripeDisputeSettlementCopy={
 lt:{title:'Stripe ginčo finansinis užbaigimas',booking:'Rezervacijos ID',note:'Patikros pastaba',submit:'Sutikrinti ir užbaigti',loading:'Tikrinami Stripe duomenys…',won:'Ginčas laimėtas.',lost:'Ginčas pralaimėtas.',credit:'Kreditinis dokumentas',error:'Ginčo užbaigti nepavyko. Patikrinkite Stripe įrašus ir išmokos koregavimą.'},
 en:{title:'Stripe dispute settlement',booking:'Booking ID',note:'Review note',submit:'Verify and settle',loading:'Checking Stripe records…',won:'Dispute won.',lost:'Dispute lost.',credit:'Credit note',error:'The dispute could not be settled. Check Stripe records and the payout adjustment.'},
 es:{title:'Liquidación de disputa de Stripe',booking:'ID de reserva',note:'Nota de revisión',submit:'Verificar y liquidar',loading:'Comprobando los registros de Stripe…',won:'Disputa ganada.',lost:'Disputa perdida.',credit:'Nota de crédito',error:'No se pudo liquidar la disputa. Comprueba los registros de Stripe y el ajuste del pago.'},
 de:{title:'Stripe-Zahlungsstreitfall abrechnen',booking:'Buchungs-ID',note:'Prüfvermerk',submit:'Prüfen und abrechnen',loading:'Stripe-Daten werden geprüft…',won:'Zahlungsstreitfall gewonnen.',lost:'Zahlungsstreitfall verloren.',credit:'Gutschrift',error:'Der Zahlungsstreitfall konnte nicht abgerechnet werden. Prüfe die Stripe-Daten und die Auszahlungskorrektur.'},
 ru:{title:'Финансовое закрытие спора Stripe',booking:'ID бронирования',note:'Комментарий к проверке',submit:'Проверить и закрыть',loading:'Проверяем данные Stripe…',won:'Спор выигран.',lost:'Спор проигран.',credit:'Кредит-нота',error:'Не удалось закрыть спор. Проверьте данные Stripe и корректировку выплаты.'}
};
const stripeDisputeText=()=>stripeDisputeSettlementCopy[stripeLocale()]||stripeDisputeSettlementCopy.en;
function renderStripeDisputeLabels(){
  const copy=stripeDisputeText();
  document.querySelectorAll('[data-stripe-dispute-copy]').forEach(label=>{
    label.textContent=copy[label.dataset.stripeDisputeCopy];
  });
}
renderStripeDisputeLabels();
new MutationObserver(renderStripeDisputeLabels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});

document.getElementById('stripeDisputeSettlementForm')?.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const message=document.getElementById('stripeDisputeSettlementStatus');
  const button=form.querySelector('button');
  const data=new FormData(form);
  button.disabled=true;
  message.textContent=stripeDisputeText().loading;
  try{
    const bookingId=encodeURIComponent(String(data.get('bookingId')).trim());
    const result=await apiJson('/api/admin/sct-commercial/bookings/'+bookingId+'/settle-dispute',{
     method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({note:data.get('note')})
    });
    const copy=stripeDisputeText();
    const outcome=result.outcome==='won'?copy.won:copy.lost;
    message.textContent=outcome+(result.credit_number?' '+copy.credit+' '+result.credit_number+'.':'');
  }catch{
    message.textContent=stripeDisputeText().error;
  }finally{button.disabled=false;}
});

const lateReturnCopy={
 lt:['Vėluojama grąžinti daiktą','Susisiekite su nuomotoju ir suderinkite grąžinimą.','Susisiekite su nuomininku. Gavę daiktą, užfiksuokite jo būklę.','Pavėluoto grąžinimo peržiūra','Rezervacijos ID','Patikros pastaba','Registruoti negrąžinimo ginčą','Sutikrinti atšauktą užstatą','Ginčas užregistruotas.','Užstato atlaisvinimas patvirtintas.','Veiksmo užbaigti nepavyko. Patikrinkite rezervacijos ir užstato būsenas.'],
 en:['Item return overdue','Contact the owner to arrange the return.','Contact the renter. Record the condition when the item comes back.','Overdue return review','Booking ID','Review note','Open a non-return dispute','Verify canceled deposit','Dispute opened.','Deposit release verified.','Could not complete the action. Check the booking and deposit statuses.'],
 es:['Devolución atrasada','Contacta con el propietario para acordar la devolución.','Contacta con el arrendatario. Registra el estado del artículo cuando lo recibas.','Revisión de devolución atrasada','ID de reserva','Nota de revisión','Abrir una disputa por falta de devolución','Verificar depósito cancelado','Disputa abierta.','Liberación del depósito verificada.','No se pudo completar la acción. Comprueba el estado de la reserva y del depósito.'],
 de:['Rückgabe überfällig','Kontaktiere den Vermieter, um die Rückgabe zu vereinbaren.','Kontaktiere den Mieter. Erfasse bei der Rückgabe den Zustand des Artikels.','Überfällige Rückgabe prüfen','Buchungs-ID','Prüfvermerk','Streitfall wegen ausstehender Rückgabe eröffnen','Stornierte Kaution prüfen','Streitfall eröffnet.','Kautionsfreigabe bestätigt.','Aktion fehlgeschlagen. Prüfe Buchungs- und Kautionsstatus.'],
 ru:['Возврат просрочен','Свяжитесь с арендодателем, чтобы согласовать возврат.','Свяжитесь с арендатором. При возврате зафиксируйте состояние вещи.','Проверка просроченного возврата','ID бронирования','Комментарий к проверке','Открыть спор о невозврате','Проверить отменённый залог','Спор открыт.','Освобождение залога подтверждено.','Не удалось завершить действие. Проверьте статус бронирования и залога.']
};
const lateReturnText=()=>lateReturnCopy[stripeLocale()]||lateReturnCopy.en;
function localizeLateReturnNotice(notice){
  if(notice.type!=='booking.return_overdue')return notice;
  const copy=lateReturnText();
  return {title:copy[0],message:copy[notice.audience==='supplier'?2:1]};
}
function renderLateReturnLabels(){
  const copy=lateReturnText();
  document.querySelectorAll('[data-late-return-copy]').forEach(label=>{
    label.textContent=copy[Number(label.dataset.lateReturnCopy)];
  });
}
renderLateReturnLabels();
new MutationObserver(renderLateReturnLabels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});

document.getElementById('lateReturnReviewForm')?.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const data=new FormData(form);
  const buttons=[...form.querySelectorAll('button')];
  const status=document.getElementById('lateReturnReviewStatus');
  const reconcile=event.submitter?.value==='deposit';
  buttons.forEach(button=>button.disabled=true);
  status.textContent='';
  try{
    const id=encodeURIComponent(String(data.get('bookingId')).trim());
    const endpoint=reconcile?'/api/admin/sct-commercial/bookings/'+id+'/reconcile-canceled-deposit':
      '/api/admin/bookings/'+id+'/escalate-late-return';
    const result=await apiJson(endpoint,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({note:data.get('note')})
    });
    status.textContent=reconcile?lateReturnText()[9]:lateReturnText()[8]+' '+result.disputeId;
  }catch{
    status.textContent=lateReturnText()[10];
  }finally{buttons.forEach(button=>button.disabled=false);}
});

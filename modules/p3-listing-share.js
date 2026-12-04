/* Sharing public listing URLs only. No account data, provider calls, or tracking. */
(function(){
  const locales=['lt','en','es','de','ru'];
  const labels={
    share:['Dalintis skelbimu','Share listing','Compartir anuncio','Inserat teilen','Поделиться объявлением'],
    apps:['Bendrinti per programas','Share to an app','Compartir en una app','Über eine App teilen','Поделиться через приложение'],
    facebook:['Bendrinti per Facebook','Share on Facebook','Compartir en Facebook','Auf Facebook teilen','Поделиться в Facebook'],
    copy:['Kopijuoti nuorodą','Copy link','Copiar enlace','Link kopieren','Копировать ссылку'],
    copied:['Nuoroda nukopijuota.','Link copied.','Enlace copiado.','Link kopiert.','Ссылка скопирована.'],
    manual:['Pažymėkite ir nukopijuokite nuorodą.','Select and copy the link.','Selecciona y copia el enlace.','Wähle den Link aus und kopiere ihn.','Выделите и скопируйте ссылку.'],
    hint:['Jei norite siųsti per „Messenger“, pasirinkite jį bendrinimo lange arba įklijuokite nukopijuotą nuorodą į pokalbį.','For Messenger, choose it in your share menu or paste the copied link into a chat.','Para Messenger, elígelo en el menú de compartir o pega el enlace copiado en un chat.','Wähle Messenger im Teilen-Menü oder füge den kopierten Link in einen Chat ein.','Выберите Messenger в меню «Поделиться» или вставьте скопированную ссылку в чат.'],
    field:['Vieša skelbimo nuoroda','Public listing link','Enlace público del anuncio','Öffentlicher Link zum Inserat','Публичная ссылка на объявление']
  };
  const lower=value=>String(value??'').trim().toLowerCase();
  const locale=()=>{const l=lower(window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang).split('-')[0];return locales.includes(l)?l:'lt'};
  const t=key=>labels[key][locales.indexOf(locale())];

  function publicUrl(listingId, canonicalPath, origin=window.location.origin){
    const id=String(listingId??'').trim();
    // Public IDs used by the app are URI-safe. Reject traversal and separators.
    if(!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}$/.test(id))return '';
    try{
      const base = new URL(origin);
      if(!['https:','http:'].includes(base.protocol)||base.username||base.password)return '';
      const prefix='/listing/'+encodeURIComponent(id);
      // The SSR partial can supply a canonical slug. Only a public same-origin
      // listing route for exactly this ID is accepted, with all query/hash data removed.
      const candidate=new URL(canonicalPath||prefix,base.origin);
      const path=candidate.pathname;
      const slug=path.startsWith(prefix+'/')?path.slice(prefix.length+1):'';
      const valid=candidate.origin===base.origin&&!candidate.username&&!candidate.password&&
        (path===prefix||/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)&&slug.length<=80);
      return base.origin+(valid?path:prefix);
    }catch{return '';}
  }
  function facebookUrl(url){
    const share=new URL('https://www.facebook.com/sharer/sharer.php');
    share.searchParams.set('u',url);
    return share.href;
  }
  function button(label){
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='secondary';
    btn.textContent=label;
    return btn;
  }
  function mount(host, options={}){
    if(!host)return;
    const supplied=options.canonicalPath||host.getAttribute('data-rio-p3-share-url')||'';
    const match=supplied.match(/^(?:https?:\/\/[^/?#]+)?\/listing\/([A-Za-z0-9][A-Za-z0-9_.-]{0,159})(?:[/?#]|$)/i);
    const url=publicUrl(options.listingId||match?.[1],supplied);
    // If a mounted node is reused for another listing, never leave its old URL/share state behind.
    if(!url){host.replaceChildren();delete host.dataset.p3ShareKey;return;}
    const shareInfo={url};
    const shareTitle=String(options.title||host.getAttribute('data-rio-p3-share-title')||'').trim().slice(0,200);
    if(shareTitle)shareInfo.title=shareTitle;
    const key=[locale(),url,shareInfo.title||''].join('\n');
    if(host.dataset.p3ShareKey===key)return;
    host.dataset.p3ShareKey=key;
    const details=document.createElement('details');
    details.className='p3-listing-share';
    const summary=document.createElement('summary');
    summary.className='secondary';
    summary.textContent=t('share');
    const actions=document.createElement('div');
    actions.className='p3-listing-share-actions';

    const feedback=document.createElement('p');
    feedback.className='muted';
    feedback.setAttribute('role','status');
    feedback.setAttribute('aria-live','polite');
    const hint=document.createElement('p');
    hint.className='muted';
    hint.textContent=t('hint');
    const input=document.createElement('input');
    input.type='url';
    input.setAttribute('aria-label',t('field'));
    input.className='p3-listing-share-url';
    input.readOnly=true;
    input.hidden=true;
    input.value=url;
    const reveal=()=>{
      input.hidden=false;
      input.focus();
      input.select();
      feedback.textContent=t('manual');
    };
    const manualCopy=button(t('copy'));
    manualCopy.addEventListener('click',async()=>{
      try{
        if(!navigator.clipboard?.writeText)return reveal();
        await navigator.clipboard.writeText(url);
        feedback.textContent=t('copied');
      }catch{reveal();}
    });
    let nativeSupported=false;
    try{nativeSupported=typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare(shareInfo));}catch{}
    if(nativeSupported){
      const native=button(t('apps'));
      native.addEventListener('click',async()=>{
        try{await navigator.share(shareInfo);}
        catch(error){if(error?.name!=='AbortError')reveal();}
      });
      actions.append(native);
    }
    const fb=document.createElement('a');
    fb.className='secondary';
    fb.textContent=t('facebook');
    fb.href=facebookUrl(url);
    fb.target='_blank';
    fb.rel='noopener noreferrer';
    fb.referrerPolicy='no-referrer';
    actions.append(fb,manualCopy);
    details.append(summary,actions,hint,input,feedback);
    host.replaceChildren(details);
  }
  function scan(root=document){
    if(root.matches?.('[data-rio-p3-share-url]'))mount(root);
    root.querySelectorAll?.('[data-rio-p3-share-url]').forEach(host=>mount(host));
  }
  function init(){
    scan();
    const modal=document.getElementById('listingDetailContent');
    if(modal)new MutationObserver(records=>{
      for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)scan(node);
    }).observe(modal,{childList:true,subtree:true});
    document.addEventListener('rentinorbit:language-changed',()=>scan());
  }
  window.rioP3ListingShare=Object.freeze({mount,publicUrl,facebookUrl});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();

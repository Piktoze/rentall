// The email token is in the fragment, outside HTTP URLs and request logs.
const token=new URLSearchParams(location.hash.slice(1)).get('token');
const form=document.querySelector('form');
const status=document.querySelector('[role="status"]');
const requestAgain=document.getElementById('requestAgain');
const complete=document.querySelector('main').dataset.resetMode==='complete';
const invalidLink='Nuoroda nebegalioja arba jau panaudota. Paprašykite naujos nuorodos.';
function showInvalidLink(){
 status.textContent=invalidLink;
 form.hidden=true;
 requestAgain.hidden=false;
}
if(!complete&&/^[a-f0-9]{64}$/.test(token??'')){
 form.hidden=true;
 location.replace('/password-reset/complete#token='+token);
}else{
 history.replaceState(null,'',location.pathname);
 if(complete&&!/^[a-f0-9]{64}$/.test(token??'')) showInvalidLink();
}
form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(form.hidden)return;
 const button=form.querySelector('button');
 button.disabled=true;
 status.textContent='';
 try{
  const field=document.getElementById(complete?'resetPassword':'resetEmail');
  const response=await fetch(complete?'/api/auth/reset-password':'/api/auth/forgot-password',{
   method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',
   body:JSON.stringify(complete?{token,password:field.value}:{email:field.value})});
  if(response.status===429){status.textContent='Per daug bandymų. Palaukite ir bandykite dar kartą.';return;}
  const result=await response.json();
  if(result.code==='RESET_LINK_INVALID'){field.value='';showInvalidLink();return;}
  status.textContent=result.message||result.error||'Nepavyko. Bandykite vėliau.';
  if(response.ok&&complete){field.value='';form.hidden=true;}
 }catch{status.textContent='Ryšio klaida. Bandykite vėliau.';}
 finally{button.disabled=false;}
});

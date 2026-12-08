// The email token is in the fragment, outside HTTP URLs and request logs.
const token=new URLSearchParams(location.hash.slice(1)).get('token');
const form=document.querySelector('form');
const status=document.querySelector('[role="status"]');
const requestAgain=document.getElementById('requestAgain');
const complete=document.querySelector('main').dataset.resetMode==='complete';
const passwords=window.RentInOrbitPasswords;
const {t}=passwords;
function showInvalidLink(){
 status.textContent=t('invalid');
 form.hidden=true;
 requestAgain.hidden=false;
}
if(!complete&&/^[a-f0-9]{64}$/.test(token??'')){
 form.hidden=true;
 location.replace('/password-reset/complete'+location.search+'#token='+token);
}else{
 history.replaceState(null,'',location.pathname+location.search);
 if(complete&&!/^[a-f0-9]{64}$/.test(token??'')) showInvalidLink();
}
form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(form.hidden)return;
 const button=form.querySelector('button[type="submit"]');
 button.disabled=true;
 status.textContent='';
 try{
  const field=document.getElementById(complete?'resetPassword':'resetEmail');
  const response=await fetch(complete?'/api/auth/reset-password':'/api/auth/forgot-password',{
   method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',
   body:JSON.stringify(complete?{token,password:field.value}:{email:field.value})});
  if(response.status===429){status.textContent=t('limited');return;}
  if(response.status===503){status.textContent=t('unavailable');return;}
  const result=await response.json().catch(()=>null);
  if(result?.code==='RESET_LINK_INVALID'){field.value='';passwords.hide(form);showInvalidLink();return;}
  status.textContent=t(response.ok?(complete?'changed':'sent'):'failed');
  if(response.ok&&complete){field.value='';passwords.hide(form);form.hidden=true;}
 }catch{status.textContent=t('network');}
 finally{button.disabled=false;}
});

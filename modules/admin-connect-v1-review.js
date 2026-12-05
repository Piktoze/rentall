// Administrative review of the configured Stripe Connect pilot only.
const form=document.getElementById('connectV1ReviewForm');
const reviewState=document.getElementById('connectV1ReviewState');
const reviewUrl='/api/admin/stripe/connect-v1/reconcile';
let confirmedFingerprint;
async function reviewRequest(body){
 const options={cache:'no-store',credentials:'same-origin'};
 if(body!==undefined)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const response=await fetch(reviewUrl,options);
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.code||'HTTP '+response.status);
 return data;
}
document.getElementById('readConnectV1Review').addEventListener('click',async()=>{
 confirmedFingerprint=undefined;form.hidden=true;
 try{
  const result=await reviewRequest();
  confirmedFingerprint=result.expectedRequestFingerprint;
  reviewState.textContent=result.state+(confirmedFingerprint?' · '+confirmedFingerprint:'');
  form.hidden=result.state!=='requires_workbench_review';
 }catch(error){reviewState.textContent=error.message;}
});
form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(!confirmedFingerprint||!form.reportValidity())return;
 const submit=form.querySelector('button');
 submit.disabled=true;
 try{
  const fields=new FormData(form);
  const result=await reviewRequest({expectedRequestFingerprint:confirmedFingerprint,
   stripeRequestIds:String(fields.get('stripeRequestIds')).trim().split(/\s+/),
   workbenchEvidenceReference:String(fields.get('evidence')).trim(),
   historyComplete:fields.has('historyComplete'),noAccountCreated:fields.has('noAccountCreated')});
  reviewState.textContent=result.state;
  if(result.state==='reconciled'){confirmedFingerprint=undefined;form.hidden=true;form.reset();}
 }catch(error){reviewState.textContent=error.message;}
 finally{submit.disabled=false;}
});

import {commissionSeriesYear,createCommissionCompletion} from './commission-completion.js';
import {inspectListingIntakeStorage} from './listing-intake-storage.js';

export function prepareInitialCommissionSeries({db,env,now=new Date(),inspect=inspectListingIntakeStorage}){
 const approvedYear=env.RENTINORBIT_APPROVED_INITIAL_SERIES_YEAR;
 if(!approvedYear||(!env.RENTINORBIT_LISTING_INTAKE_ONLY&&env.NODE_ENV!=='test')||env.RENTINORBIT_LISTING_INTAKE_ONLY==='false')return null;
 const storage=inspect(env);
 const year=commissionSeriesYear(now);
 if(approvedYear!==String(year)||db.name!==storage.db)throw Error('INITIAL_SERIES_BINDING_MISMATCH');
 const plans=db.prepare('SELECT code,monthly_fee_cents,commission_bps FROM supplier_plans WHERE active=1').all();
 if(plans.length!==1||plans[0].code!=='STARTER'||plans[0].monthly_fee_cents!==0||plans[0].commission_bps!==1500)
  throw Error('INITIAL_SERIES_STARTER_PLAN_REQUIRED');
 const ledger=createCommissionCompletion({db,env:{...env,COMMISSION_NUMBERING_ACTIVATION_APPROVED:'true'}});
 return db.transaction(()=>{
  const existing=db.prepare('SELECT last_number,approval FROM commission_series WHERE year=?').get(year);
  if(existing){
   if(existing.last_number!==0||existing.approval!=='confirmed_unused')throw Error('INITIAL_SERIES_ALREADY_USED');
   return {year,status:'already_prepared',lastNumber:0,activePlan:'STARTER'};
  }
  if(db.prepare('SELECT 1 FROM commission_documents WHERE number GLOB ? LIMIT 1').get('RIO-'+year+'-*'))
   throw Error('INITIAL_SERIES_EXISTING_DOCUMENTS');
  ledger.approveSeries(year,{unused:true});
  return {year,status:'prepared',lastNumber:0,activePlan:'STARTER'};
 }).immediate();
}

export function inspectCommissionSeries({db,now=new Date()}){
 const year=commissionSeriesYear(now);
 return db.transaction(()=>{
  const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('commission_series','commission_documents')").all().map(row=>row.name));
  const series=tables.has('commission_series')?db.prepare('SELECT last_number,approval FROM commission_series WHERE year=?').get(year):undefined;
  const documents=tables.has('commission_documents')?db.prepare('SELECT COUNT(*) AS count FROM commission_documents WHERE number GLOB ?').get('RIO-'+year+'-*').count:null;
  return {year,lastNumber:series?.last_number??null,seriesConfirmedUnused:series?.approval==='confirmed_unused',
   documents,ledgerPresent:tables.size===2};
 })();
}

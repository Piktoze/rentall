const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vilnius',dateStyle:'short'});

export function rentalReturnOverdue(booking,now=new Date()){
 return booking?.status==='active'&&/^\d{4}-\d{2}-\d{2}$/.test(booking.endDate)&&
  booking.endDate<localDate.format(now);
}

export function notifyLateRentalReturns({db,notify,now=new Date()}){
 return db.transaction(()=>{
  const rows=db.prepare(`SELECT b.booking_id AS bookingId,b.customer_email AS customerEmail,
   l.owner_email AS ownerEmail FROM rental_bookings b JOIN rental_listings l USING(listing_id)
   WHERE b.status='active' AND b.end_date<?
   AND ((trim(COALESCE(b.customer_email,''))<>'' AND NOT EXISTS
    (SELECT 1 FROM rental_notifications n WHERE n.unique_key='late-return:'||b.booking_id||':customer'))
   OR (trim(COALESCE(l.owner_email,''))<>'' AND NOT EXISTS
    (SELECT 1 FROM rental_notifications n WHERE n.unique_key='late-return:'||b.booking_id||':supplier')))
   ORDER BY b.end_date,b.booking_id LIMIT 100`).all(localDate.format(now));
  for(const row of rows){
   for(const [audience,userEmail,message] of [
    ['customer',row.customerEmail,'Susisiekite su nuomotoju ir suderinkite daikto grąžinimą.'],
    ['supplier',row.ownerEmail,'Susisiekite su nuomininku. Gavę daiktą, užfiksuokite jo būklę rezervacijoje.']
   ]){
    if(userEmail?.trim())notify({uniqueKey:`late-return:${row.bookingId}:${audience}`,
     audience,userEmail,bookingId:row.bookingId,type:'booking.return_overdue',title:'Vėluojama grąžinti daiktą',message});
   }
  }
  return rows.length;
 }).immediate();
}

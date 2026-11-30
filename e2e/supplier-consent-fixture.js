import {expect} from '@playwright/test';

export async function supplierConsent(request,endpoint='/api/supplier/account-risk-terms'){
 const response=await request.get(endpoint);
 expect(response.ok()).toBeTruthy();
 const {version,statements}=await response.json();
 expect(statements.length).toBeGreaterThan(0);
 return {version,answers:statements.map(()=>true)};
}

export async function confirmSupplierDialog(page,heading,button='Patvirtinti'){
 const dialog=page.getByRole('dialog').filter({has:page.getByRole('heading',{name:heading,exact:true})});
 await expect(dialog).toBeVisible();
 const checkboxes=dialog.getByRole('checkbox');
 expect(await checkboxes.count()).toBeGreaterThan(0);
 for(const checkbox of await checkboxes.all())await checkbox.check();
 await dialog.getByRole('button',{name:button,exact:true}).click();
}

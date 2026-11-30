// Pure preview only: not connected to Stripe, accounting issuance or settlement.
import {calculatePlatformCostSplit} from './platform-cost-policy.js';
export function previewCancellationSplit(grossCents,refundCents,commissionBps){
 if(!Number.isSafeInteger(grossCents)||grossCents<=0||!Number.isSafeInteger(refundCents)||refundCents<0||refundCents>grossCents)throw new RangeError('Invalid cancellation amount in integer cents');
 const retainedCents=grossCents-refundCents;
 const {platformCommissionCents,supplierCents}=calculatePlatformCostSplit(retainedCents,commissionBps);
 return Object.freeze({grossCents,refundCents,retainedCents,platformCommissionCents,supplierCents});
}

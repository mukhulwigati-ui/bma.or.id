import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {computeBalances,resolveCommissionRate,recordedFee} from '../lib/fundraiser/core.ts'
const row={key:'A',amount:10000,status:'success',paymentVerified:true,fundraiserCreditedAt:'2026-12-10T12:00:00Z',fundraiserId:'owner',fundraiserFeeAmount:1000}
const balance=(donations,extra={})=>computeBalances({donations,commissionRate:0.2,withdrawals:[],fundraiserId:'owner',...extra})
test('historical fee unchanged after rate change',()=>assert.equal(balance([row]).totalCommission,1000))
test('reject unverified, uncredited, wrong owner and invalid fees',()=>{
 for(const edit of [{paymentVerified:false},{fundraiserCreditedAt:null},{fundraiserId:'other'},{status:'pending'},{fundraiserFeeAmount:-1},{fundraiserFeeAmount:10001},{fundraiserFeeAmount:null}])
  assert.equal(balance([{...row,...edit}]).donationCount,0)
})
test('filter before deduplication and subtract withdrawals only once',()=>{
 const b=balance([{...row,paymentVerified:false},row,row],{feePaid:100,withdrawals:[{status:'paid',amount:200},{status:'pending',amount:300},{status:'rejected',amount:400}]})
 assert.equal(b.availableCommission,400);assert.equal(b.donationCount,1)
})
test('saved percentage is in percent, including zero',()=>{
 for(const pct of [0,0.5,10,20])assert.equal(recordedFee({...row,fundraiserFeeAmount:null,fundraiserFeePercentage:pct},'owner'),pct*100)
 assert.equal(recordedFee({...row,fundraiserFeeAmount:0,fundraiserFeePercentage:10},'owner'),0)
})
test('zero on both types, missing defaults and legacy rates',()=>{
 for(const v of [0,'0','0.00'])for(const fundraiserType of ['bma','freelance'])assert.equal(resolveCommissionRate({commissionRate:v,fundraiserType}),0)
 assert.equal(resolveCommissionRate({}),0.1);assert.equal(resolveCommissionRate({fundraiserType:'bma'}),0.2)
 assert.equal(resolveCommissionRate({feePercentage:0.15}),0.15)
})
test('round per transaction, not per balance',()=>{
 const docs=['a','b'].map(key=>({...row,key,amount:1005,fundraiserFeeAmount:undefined,fundraiserFeePercentage:10}))
 assert.equal(balance(docs).totalCommission,202)
})
test('both cron queries rotate, including gateway errors',()=>{
 const source=readFileSync(new URL('../lib/payments/casaku-settlement.ts',import.meta.url),'utf8')
 for(const code of [source,readFileSync(new URL('../app/api/payments/casaku/reconcile/route.ts',import.meta.url),'utf8')])
  assert.ok(code.includes('order(coalesce(lastCasakuCheckAt, _createdAt) asc, _id asc)'))
 const verify=source.split('export async function verifyAndSyncCasakuTransaction')[1]
 assert.ok(verify.indexOf('lastCasakuCheckAt: new Date')>=0&&verify.indexOf('lastCasakuCheckAt: new Date')<verify.indexOf('await checkCasakuTransaction'))
})

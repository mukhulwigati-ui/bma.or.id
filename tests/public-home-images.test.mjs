import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {bmaImageAsset,responsiveBmaImage} from '../lib/public-image.mjs';

const asset='https://cdn.sanity.io/images/im4qx3kd/production/aabbcc-871x500.png';
test('image variants preserve the owned original path, cap native resolution and negotiate format',()=>{
 assert.equal(bmaImageAsset(asset).width,871);
 assert.equal(bmaImageAsset(asset).height,500);
 const {src,srcSet,sizes}=responsiveBmaImage(asset,[320,480,768,960,1200],'400px',768);
 assert.equal(sizes,'400px');
 assert.equal(new URL(src).pathname,new URL(asset).pathname);
 assert.equal(new URL(src).searchParams.get('w'),'768');
 assert.equal(new URL(src).searchParams.get('fit'),'max');
 assert.equal(new URL(src).searchParams.get('auto'),'format');
 assert.equal(new URL(src).searchParams.get('q'),'80');
 assert.match(srcSet,/ 871w$/);
 assert.equal(srcSet.split(', ').length,4);
 assert.doesNotMatch(srcSet,/960w|1200w/);
});
test('foreign, transformed, unsupported and local image sources retain their exact URL',()=>{
 for (const src of ['/images/example.png',asset+'?rect=0,0,200,200',asset.replace('im4qx3kd','other'),asset.replace('https','http'),asset.replace('cdn.sanity.io','evil.example'),asset.replace('.png','.svg')]) {
  assert.deepEqual(responsiveBmaImage(src,[320,640],'400px',320),{src});
 }
});
test('display assets are small derivatives and the original source remains available',()=>{
 for(const [original,variant] of [['logo-bma.png','logo-bma-400-v1.webp'],['banner.png','banner-card-480-v1.webp']]){
  const path='public/images/optimized/'+variant;
  assert.equal(readFileSync(path).subarray(8,12).toString(),'WEBP');
  assert(statSync(path).size < statSync('public/images/'+original).size/10);
 }
 for(const name of ['zakat','infaq','sedekah-subuh','bencana','fidyah','wakaf','orta','sedekah-jumat','kifarat','bunga','fundraiser']){
  const path='public/images/optimized/'+name+'-192-v1.webp';
  assert(statSync(path).size<16*1024);
 }
});
test('home hero and cards use bounded image sources, and social route metadata remains independent',()=>{
 const home=readFileSync('app/page.tsx','utf8');
 const hero=readFileSync('components/Hero.tsx','utf8');
 assert.match(hero,/responsiveBmaImage/);
 assert.match(hero,/loading=\{isFirst \? 'eager' : 'lazy'\}/);
 for(const path of ['components/Campaign.tsx','components/News.tsx']){
  assert.match(readFileSync(path,'utf8'),/responsiveBmaImage/);
 }
 assert.match(home,/images\/og-home\.jpg/);
 assert.match(home,/cache: 'no-store'/);
 assert.match(home,/Promise\.allSettled/);
 assert.match(home,/<TotalAccumulationWidget initialStats=\{totals\}/);
 // No duplicate donation transaction projection in the homepage banner query.
 assert.doesNotMatch(home,/_type == "donationTransaction"/);
});

test('homepage server totals match the prior public API widget calculation and expose no input rows',async()=>{
 const {calculateProgramTotals}=await import('../lib/home-program-totals.ts');
 const {publicProgramsPayload}=await import('../lib/public-program-dto.ts');
 const rows=[
   {collectedRaw:25000,collectedAmount:25000,donorsCount:2,donors:[{name:'synthetic private'}]},
   {collectedRaw:0,collectedAmount:5000,donorsCount:1,fundraisers:[{name:'synthetic private'}]},
   {collectedAmount:1500,donorsCount:0},
 ];
 const fromInternal=calculateProgramTotals(rows);
 const fromPublic=calculateProgramTotals(publicProgramsPayload({success:true,data:rows}).data);
 assert.deepEqual(fromInternal,{totalCollected:31500,totalDonors:3,totalPrograms:3});
 assert.deepEqual(fromInternal,fromPublic);
 assert.doesNotMatch(JSON.stringify(fromInternal),/private|donors|fundraisers/);
 assert.deepEqual(calculateProgramTotals([]),{totalCollected:0,totalDonors:0,totalPrograms:0});
});

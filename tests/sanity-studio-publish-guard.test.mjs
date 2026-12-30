import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {guardSensitiveStudioActions,privateStudioPublishTarget} from '../lib/sanity-studio-publish-guard.ts';
const actions=['publish','schedule','duplicate','delete','unpublish','discardChanges','restore','custom'].map(action=>({action}));
const names=rows=>rows.map(row=>row.action);
test('existing sensitive root draft cannot ordinarily publish/schedule or duplicate; draft/history actions remain',()=>{
 for(const schemaType of ['fundraiserWithdrawal','donationTransaction','donationStatus','fundraiser','bmaPrivatePrayer','bmaMobileGrant','referralCode']){
  for(const documentId of ['synthetic-root','drafts.synthetic-root','versions.mock-release.synthetic-root',undefined,'drafts.','versions.mock-release.']){
   const result=names(guardSensitiveStudioActions(actions,{schemaType,documentId}));
   assert(!result.includes('publish'));assert(!result.includes('schedule'));assert(!result.includes('duplicate'));
   for(const keep of ['delete','unpublish','discardChanges','restore','custom'])assert(result.includes(keep));
  }
 }
});
test('reviewed canonical dotted publication target remains available, duplicate still forbidden',()=>{
 for(const documentId of ['fundraiserWithdrawal.synthetic','drafts.fundraiserWithdrawal.synthetic','versions.mock-release.fundraiserWithdrawal.synthetic','bmaPrivate.record.synthetic','drafts.bmaPrivate.record.synthetic']){
  assert(privateStudioPublishTarget(documentId),documentId);
  const result=names(guardSensitiveStudioActions(actions,{schemaType:'fundraiserWithdrawal',documentId}));
  assert(result.includes('publish'));assert(result.includes('schedule'));assert(!result.includes('duplicate'));
 }
 for(const id of ['drafts.root','versions.release.root','drafts.versions.release.foo.bar','drafts._.hidden','bad..id','bad.', 'https://example.invalid','versions..foo.bar',null])assert(!privateStudioPublishTarget(id),String(id));
});
test('public editorial actions untouched; existing phone claim audit and configured guard wired',()=>{
 const editorial=guardSensitiveStudioActions(actions,{schemaType:'news',documentId:'root'});
 assert.equal(editorial,actions);
 const config=fs.readFileSync(new URL('../sanity.config.ts',import.meta.url),'utf8');
 assert.match(config,/context\.schemaType === 'fundraiserPhoneClaim' \? \[auditPhoneClaim\]/);
 assert.match(config,/guardSensitiveStudioActions\(actions,context\)/);
 assert.match(config,/newDocumentOptions/);
});

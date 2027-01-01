import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {NextRequest,NextResponse} from 'next/server.js';
function transpile(path,resolver){const out=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const exported={};new Function('require','exports',out)(resolver,exported);return exported;}
const core=transpile('lib/fundraiser/core.ts',n=>{throw Error(n)});
const referral=transpile('lib/referral.ts',n=>n==='./fundraiser/core'?core:{NextResponse});
const {middleware}=transpile('middleware.ts',n=>n==='next/server'?{NextResponse}:referral);
const call=url=>middleware(new NextRequest(url));
const www='https://www.bma.or.id',info='https://info.bma.or.id';
test('only news routes permanently redirect to official info portal; no query leaks',()=>{let r=call(www+'/news');assert.equal(r.status,308);assert.equal(r.headers.get('location'),info+'/');r=call(www+'/news/Article-1?ref=contoh&private=test');assert.equal(r.status,308);assert.equal(r.headers.get('location'),info+'/news/article-1');assert.equal(r.headers.get('referrer-policy'),'no-referrer');const cookie=r.headers.get('set-cookie');assert.match(cookie,/bma_ref=contoh/);assert.match(cookie,/HttpOnly/i);assert.doesNotMatch(cookie,/Domain=/i);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(referral.readReferral(new Request(www+'/program',{headers:{cookie:'bma_ref=contoh'}})),'contoh');for(const p of ['/','/campaign/one','/payment','/download','/api/news','/akun','/studio','/news/invalid/path'])assert.equal(call(www+p).headers.get('x-middleware-next'),'1',p)});
test('apex named-ref passes only to canonical www then referral cookie before portal redirect',()=>{const r=call('https://bma.or.id/news/Article-1?ref=contoh&private=test');assert.equal(r.status,307);assert.equal(r.headers.get('location'),www+'/news/article-1?ref=contoh');assert.equal(r.headers.get('cache-control'),'private, no-store');const second=call(r.headers.get('location'));assert.equal(second.status,308);assert.equal(second.headers.get('location'),info+'/news/article-1');assert.match(second.headers.get('set-cookie'),/bma_ref=contoh/);assert.doesNotMatch(second.headers.get('set-cookie'),/Domain=/i);assert.equal(referral.readReferral(new Request(www+'/program',{headers:{cookie:'bma_ref=contoh'}})),'contoh');});
test('dedicated portal sitemap, donation site excludes duplicate news paths',()=>{const sitemap=readFileSync('app/sitemap.ts','utf8');assert.doesNotMatch(sitemap,/BASE_URL\}\/news/);assert.match(sitemap,/BASE_URL\}\/campaign/);assert.match(readFileSync('components/News.tsx','utf8'),/https:\/\/info\.bma\.or\.id/)});

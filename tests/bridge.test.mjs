import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {tools,invokeTool} from '../src/server.mjs';
const id='00000000-0000-4000-8000-000000000001';
test('catalog and hosted metadata agree',()=>{
 const metadata=JSON.parse(readFileSync('server.json','utf8'));
 assert.equal(metadata.remotes[0].url,'https://amzdownloader.com/mcp');
 assert.equal(metadata.remotes[0].headers[0].isSecret,true);
 assert.deepEqual(tools.map(t=>t.name),['amz_create_scrape','amz_get_scrape','amz_get_scrape_result','amz_get_product_media','amz_convert_video','amz_get_usage']);
 for(const tool of tools){assert.equal(tool.inputSchema.additionalProperties,false);assert.equal(tool.inputSchema.type,'object');}
});
test('all tools map to fixed REST endpoints with safe idempotency headers',async()=>{
 const calls=[];const request=async(...args)=>{calls.push(args);return {data:{status:'completed'}};};
 await invokeTool('amz_create_scrape',{url:'https://www.amazon.com/dp/B0CRY1MG68',idempotencyKey:'same-key'},request);
 await invokeTool('amz_get_scrape',{jobId:id},request);
 await invokeTool('amz_get_scrape_result',{jobId:id},request);
 await invokeTool('amz_get_product_media',{asin:'B0CRY1MG68',marketplace:'amazon.com',include:'productImages',renderMode:'auto',idempotencyKey:'cached-key'},request);
 await invokeTool('amz_convert_video',{url:'https://media.example/video.m3u8',idempotencyKey:'convert-key'},request);
 await invokeTool('amz_get_usage',{},request);
 assert.deepEqual(calls[0],['POST','/scrapes',{url:'https://www.amazon.com/dp/B0CRY1MG68'},'same-key']);
 assert.deepEqual(calls[1],['GET',`/scrapes/${id}`]);
 assert.deepEqual(calls[2],['GET',`/scrapes/${id}/result`]);
 assert.deepEqual(calls[3],['GET','/products/B0CRY1MG68/media?marketplace=amazon.com&include=productImages&renderMode=auto',undefined,'cached-key']);
 assert.deepEqual(calls[4],['POST','/videos/convert',{url:'https://media.example/video.m3u8'},'convert-key']);
 assert.deepEqual(calls[5],['GET','/usage']);
});
test('job IDs cannot redirect credential-bearing calls',async()=>{
 await assert.rejects(invokeTool('amz_get_scrape',{jobId:'https://attacker.example/'},async()=>{throw new Error('must not dispatch');}),/Invalid job ID/);
});
test('official SDK negotiates stdio and discovers six tools without API traffic',async()=>{
 const child=spawn(process.execPath,['src/stdio.mjs'],{env:{...process.env,AMZDOWNLOADER_API_KEY:''},stdio:['pipe','pipe','pipe']});
 const lines=createInterface({input:child.stdout});
 let errorText='';child.stderr.on('data',chunk=>{errorText+=chunk;});
 const pending=new Map();const received=[];
 lines.on('line',line=>{const response=JSON.parse(line);received.push(response);pending.get(response.id)?.(response);});
 const send=(id,method,params)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error(`Protocol test timed out: ${errorText}`)),15000);
  pending.set(id,value=>{clearTimeout(timer);pending.delete(id);resolve(value);});
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
 });
 try{
  const initialized=await send(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'offline-validation',version:'1.0.0'}});
  assert.equal(initialized.result.protocolVersion,'2025-11-25');
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  const catalog=await send(2,'tools/list',{});
  assert.deepEqual(catalog.result.tools.map(t=>t.name),tools.map(t=>t.name));
  const invalid=await send(3,'tools/call',{name:'amz_get_scrape',arguments:{jobId:'bad-id'}});
  assert.ok(invalid.error||invalid.result?.isError,'Invalid input must be rejected');
  assert.ok(received.length>=3);
 }finally{lines.close();child.kill();}
});

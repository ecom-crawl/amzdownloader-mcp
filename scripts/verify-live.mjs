import assert from 'node:assert/strict';
const response=await fetch('https://amzdownloader.com/mcp',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'amzdownloader-metadata-check',version:'1.0.0'}}}),redirect:'error',signal:AbortSignal.timeout(20000)});
assert.equal(response.status,401,'The hosted MCP endpoint must reject unauthenticated requests');
console.log('Hosted MCP rejects unauthenticated requests. No tool calls or credit charges.');

import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {test} from 'node:test';
import {strict as assert} from 'node:assert';

async function availablePort():Promise<number>{
 const server=createServer();
 await new Promise<void>((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
 const address=server.address();
 if(!address||typeof address==='string')throw Error('Could not allocate a test port.');
 await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
 return address.port;
}

test('security headers and API rate limits are enforced', {timeout:30000}, async()=>{
 const port=await availablePort();
 const baseUrl=`http://127.0.0.1:${port}`;
 const server=spawn(process.execPath,['--import','tsx','server/src/index.ts'],{
  cwd:process.cwd(),
  env:{...process.env,HOST:'127.0.0.1',API_PORT:String(port)},
  stdio:'ignore'
 });
 try{
  let ready=false;
  for(let attempt=0;attempt<100&&!ready;attempt++){
   if(server.exitCode!==null)throw Error(`Test API exited with code ${server.exitCode}.`);
   try{ready=(await fetch(`${baseUrl}/api/opportunities`)).ok}catch{}
   if(!ready)await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.equal(ready,true,'test API should start');

  const headersResponse=await fetch(`${baseUrl}/api/opportunities`);
  assert.equal(headersResponse.status,200);
  assert.match(headersResponse.headers.get('content-security-policy')||'',/default-src 'self'/);
  assert.equal(headersResponse.headers.get('x-frame-options'),'DENY');
  assert.equal(headersResponse.headers.get('x-content-type-options'),'nosniff');
  assert.equal(headersResponse.headers.get('x-powered-by'),null);

  const invalidJson=await fetch(`${baseUrl}/api/stellar/prepare`,{
   method:'POST',headers:{'content-type':'application/json'},body:'{'
  });
  assert.equal(invalidJson.status,400);
  assert.match((await invalidJson.json()).error,/Invalid JSON request body/);
  const oversizedJson=await fetch(`${baseUrl}/api/stellar/prepare`,{
   method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({data:'x'.repeat(25000)})
  });
  assert.equal(oversizedJson.status,413);
  assert.match((await oversizedJson.json()).error,/24 KB limit/);

  for(let attempt=0;attempt<5;attempt++){
   const response=await fetch(`${baseUrl}/api/stellar/submit`,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({xdr:'invalid'})
   });
   assert.equal(response.status,400);
  }
  const paymentLimited=await fetch(`${baseUrl}/api/stellar/submit`,{
   method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({xdr:'invalid'})
  });
  assert.equal(paymentLimited.status,429);
  assert.match((await paymentLimited.json()).error,/Too many requests/);

  let generalLimited=false;
  for(let attempt=0;attempt<130&&!generalLimited;attempt++){
   generalLimited=(await fetch(`${baseUrl}/api/opportunities`)).status===429;
  }
  assert.equal(generalLimited,true,'general API limit should return HTTP 429');
 }finally{
  if(server.exitCode===null){
   const exited=new Promise<void>(resolve=>server.once('exit',()=>resolve()));
   server.kill();
   await exited;
  }
 }
});

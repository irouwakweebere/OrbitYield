/* Creates two temporary accounts on Stellar TESTNET. Never use production keys. */
const {Keypair,Horizon,TransactionBuilder,Operation,Asset,Networks,BASE_FEE}=require('@stellar/stellar-sdk');
const assert=require('node:assert/strict');
const base=process.env.BASE_URL||'http://127.0.0.1:3001';
const issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
(async()=>{
 const server=new Horizon.Server('https://horizon-testnet.stellar.org');const keys=[Keypair.random(),Keypair.random()];
 const verificationTransactions=[];
 for(const [index,key] of keys.entries()){
  const fund=await fetch('https://friendbot.stellar.org/?'+new URLSearchParams({addr:key.publicKey()}),{signal:AbortSignal.timeout(30000)});if(!fund.ok)throw Error('Friendbot failed: '+fund.status);
  const a=await server.loadAccount(key.publicKey());const tx=new TransactionBuilder(a,{fee:BASE_FEE,networkPassphrase:Networks.TESTNET}).addOperation(Operation.changeTrust({asset:new Asset('USDC',issuer)})).setTimeout(90).build();tx.sign(key);const result=await server.submitTransaction(tx);verificationTransactions.push({operation:`Circle USDC trustline setup (account ${index+1})`,hash:result.hash});
 }
 let r=await fetch(base+'/api/stellar/account/'+keys[0].publicKey());let account=await r.json();assert.equal(r.status,200);assert.equal(Number(account.usdc),0);assert.equal(account.issuer,issuer);console.log('PASS live Horizon: funded account and Circle USDC trustline read');
 // Flag the recipient as memo-required, then ensure preparation is blocked.
 let recipient=await server.loadAccount(keys[1].publicKey());let flagTx=new TransactionBuilder(recipient,{fee:BASE_FEE,networkPassphrase:Networks.TESTNET}).addOperation(Operation.manageData({name:'config.memo_required',value:'1'})).setTimeout(90).build();flagTx.sign(keys[1]);let flagResult=await server.submitTransaction(flagTx);verificationTransactions.push({operation:'Set temporary memo-required flag',hash:flagResult.hash});
 const payload={source:keys[0].publicKey(),destination:keys[1].publicKey(),amount:'1'};
 r=await fetch(base+'/api/stellar/prepare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});let prep=await r.json();assert.equal(r.status,400);assert.match(prep.error,/requires a memo/);console.log('PASS live Horizon: memo-required recipient rejected before signing');
 recipient=await server.loadAccount(keys[1].publicKey());flagTx=new TransactionBuilder(recipient,{fee:BASE_FEE,networkPassphrase:Networks.TESTNET}).addOperation(Operation.manageData({name:'config.memo_required',value:null})).setTimeout(90).build();flagTx.sign(keys[1]);let clearResult=await server.submitTransaction(flagTx);verificationTransactions.push({operation:'Clear temporary memo-required flag',hash:clearResult.hash});
 r=await fetch(base+'/api/stellar/prepare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});prep=await r.json();assert.equal(r.status,400);assert.match(prep.error,/Insufficient available/);console.log('PASS live Horizon: unfunded USDC payment rejected before signing');
 // Deliberately submit one signed, underfunded TESTNET transaction to check failure reporting.
 const a=await server.loadAccount(keys[0].publicKey());const tx=new TransactionBuilder(a,{fee:BASE_FEE,networkPassphrase:Networks.TESTNET}).addOperation(Operation.payment({destination:keys[1].publicKey(),asset:new Asset('USDC',issuer),amount:'1'})).setTimeout(90).build();tx.sign(keys[0]);
 r=await fetch(base+'/api/stellar/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({xdr:tx.toXDR()})});let submission=await r.json();assert.equal(r.status,400);assert.match(submission.error,/rejected|failed/i);assert.notEqual(submission.successful,true);console.log('PASS live testnet: underfunded signed transaction rejected, not confirmed');
 console.log('Stellar testnet verification transactions:');for(const item of verificationTransactions)console.log(`${item.operation}: ${item.hash}`);
 if(process.env.TEST_BROWSER==='1'){
  const {chromium}=require('playwright');const options={headless:true};if(process.env.CHROME_PATH)options.executablePath=process.env.CHROME_PATH;if(process.env.CHROME_NO_SANDBOX==='1')options.args=['--no-sandbox'];
  const browser=await chromium.launch(options);try{const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
   await context.addInitScript(({address,passphrase})=>{window.freighter=true;window.addEventListener('message',e=>{if(e.source!==window||e.data?.source!=='FREIGHTER_EXTERNAL_MSG_REQUEST')return;const m=e.data,r={source:'FREIGHTER_EXTERNAL_MSG_RESPONSE',messagedId:m.messageId};if(m.type==='REQUEST_ACCESS'||m.type==='REQUEST_PUBLIC_KEY')r.publicKey=address;else if(m.type==='REQUEST_NETWORK_DETAILS')r.networkDetails={network:'TESTNET',networkPassphrase:passphrase};window.postMessage(r,window.location.origin)})},{address:keys[0].publicKey(),passphrase:Networks.TESTNET});
   const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await page.getByRole('button',{name:'Open navigation'}).click();await page.locator('#primary-navigation').getByRole('button',{name:'Send USDC',exact:true}).click();await page.getByText('0.0000000 USDC').waitFor();await page.getByLabel('RECIPIENT ADDRESS').fill(keys[1].publicKey());await page.getByLabel('AMOUNT').fill('1');await page.getByRole('button',{name:'Review payment'}).click();await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').innerText(),/Insufficient available/);assert.deepEqual(errors,[]);console.log('PASS mobile UI: mock-connected wallet, live account and live rejection');await context.close();
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exit(1)});

/* Mocked Varial + mocked payment API. No transaction is sent to Stellar. */
const { chromium } = require('playwright');
const { Keypair, Account, Asset, Operation, TransactionBuilder, Networks } = require('@stellar/stellar-sdk');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3001';
const ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const source = Keypair.random(), recipient = Keypair.random();
const browserOptions = {headless:true};
if (process.env.CHROME_PATH) browserOptions.executablePath = process.env.CHROME_PATH;
if (process.env.CHROME_NO_SANDBOX === '1') browserOptions.args = ['--no-sandbox'];
const hash = tx => Buffer.from(tx.hash()).toString('hex');
async function setup(browser, width = 1440, options = {}) {
 const context = await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
 let submitted=0, signed=0, usdcBalance='50.0000000';
 await context.exposeFunction('testWalletSign', async ({xdr,networkPassphrase,address}) => {
  assert.equal(networkPassphrase, Networks.TESTNET, 'Varial must receive the testnet passphrase');
  assert.equal(address, source.publicKey(), 'Varial must be asked to sign with connected account');
  let tx = TransactionBuilder.fromXDR(xdr,Networks.TESTNET);if(options.tamperSigned){tx=new TransactionBuilder(new Account(source.publicKey(),'100'),{fee:'100',networkPassphrase:Networks.TESTNET}).addOperation(Operation.payment({destination:recipient.publicKey(),asset:new Asset('USDC',ISSUER),amount:'3'})).setTimeout(300).build()}tx.sign(source);signed++;
  return {signedTransaction:tx.toXDR(),signerAddress:source.publicKey()};
 });
 await context.addInitScript(({address,passphrase,walletAvailable})=>{
  window.freighter=walletAvailable;
  window.testWallet={address,passphrase,reject:false,revokeError:false};
  window.addEventListener('message',async event=>{
   const msg=event.data;if(event.source!==window||msg?.source!=='FREIGHTER_EXTERNAL_MSG_REQUEST')return;
   const response={source:'FREIGHTER_EXTERNAL_MSG_RESPONSE',messagedId:msg.messageId};
   if(msg.type==='REQUEST_ACCESS'||msg.type==='REQUEST_PUBLIC_KEY')response.publicKey=window.testWallet.address;
   else if(msg.type==='REQUEST_NETWORK_DETAILS')response.networkDetails={network:'TESTNET',networkPassphrase:window.testWallet.passphrase};
   else if(msg.type==='REQUEST_CONNECTION_STATUS')response.isConnected=walletAvailable;
   else if(msg.type==='DISCONNECT'&&window.testWallet.revokeError)response.apiError={code:-1,message:'Unable to revoke'};
   else if(msg.type==='SUBMIT_TRANSACTION'){
    if(window.testWallet.reject) response.apiError={code:-4,message:'The user rejected this request.'};
    else try{Object.assign(response,await window.testWalletSign({xdr:msg.transactionXdr,networkPassphrase:msg.networkPassphrase,address:msg.accountToSign}))}catch(e){response.apiError={code:-1,message:e.message}}
   }
   window.postMessage(response,window.location.origin);
  });
 },{address:source.publicKey(),passphrase:Networks.TESTNET,walletAvailable:options.walletMissing!==true});
 await context.route('**/api/sofr-history',route=>route.fulfill({json:{source:'test-fixture',observations:[{date:'2025-01-01',value:4.1},{date:'2025-01-02',value:4.2},{date:'2025-01-03',value:4.15}]}}));
 await context.route('**/api/stellar/assets?*',route=>{const u=new URL(route.request().url()),next=u.searchParams.has('cursor');return route.fulfill({json:{network:'testnet',source:'test-fixture',code:'USDT',results:[{code:'USDT',issuer:next?recipient.publicKey():source.publicKey()}],nextCursor:next?null:'cursor1'}})});
 await context.route('**/api/stellar/account/**',route=>route.fulfill({json:{address:source.publicKey(),xlm:'100.0000000',usdc:usdcBalance,usdcAuthorized:true,issuer:ISSUER,network:'testnet'}}));
 await context.route('**/api/stellar/activity/**',route=>route.fulfill({json:[]}));
 await context.route('**/api/stellar/prepare',async route=>{
  const {source:sender,destination,amount}=route.request().postDataJSON();if(options.prepareDelay)await new Promise(resolve=>setTimeout(resolve,options.prepareDelay));
  assert.equal(sender,source.publicKey());
  if(destination!==recipient.publicKey())return route.fulfill({status:400,json:{error:'Invalid recipient'}});
  const tx=new TransactionBuilder(new Account(sender,'100'),{fee:'100',networkPassphrase:Networks.TESTNET}).addOperation(Operation.payment({destination:options.tamperPrepare?Keypair.random().publicKey():destination,asset:new Asset('USDC',ISSUER),amount})).setTimeout(300).build();
  return route.fulfill({json:{xdr:tx.toXDR(),source:sender,destination,amount,issuer:ISSUER,feeStroops:tx.fee,network:'testnet',expiresAt:new Date(Number(tx.timeBounds.maxTime)*1000).toISOString()}});
 });
 await context.route('**/api/stellar/submit',async route=>{
  const {xdr}=route.request().postDataJSON();const tx=TransactionBuilder.fromXDR(xdr,Networks.TESTNET);
  assert.ok(tx.signatures.some(sig=>source.verify(tx.hash(),sig.signature.value)),'Expected valid sender signature');
  submitted++;return route.fulfill({json:{successful:!options.unsuccessful,hash:hash(tx),ledger:12345,network:'testnet'}});
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 return {context,page,errors,counts:()=>({submitted,signed}),setUsdcBalance:value=>{usdcBalance=value}};
}
async function goNav(page,width,label){if(width<=900)await page.getByRole('button',{name:'Open navigation'}).click();else await page.locator('.navitem').first().hover();await page.locator('#primary-navigation').getByRole('button',{name:label,exact:true}).click()}
async function goToPayment(page,width){await goNav(page,width,'Send USDC');await page.getByRole('heading',{name:'Send testnet USDC'}).waitFor()}
async function fillPayment(page){await page.getByLabel('RECIPIENT ADDRESS').fill(recipient.publicKey());await page.getByLabel('AMOUNT').fill('2.5');await page.getByRole('button',{name:'Review payment'}).click();await page.getByText('YOU SEND',{exact:true}).waitFor()}
(async()=>{
 const browser=await chromium.launch(browserOptions);
 {const {context,page,setUsdcBalance}=await setup(browser);await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await goToPayment(page,1440);await page.getByText('50.0000000 USDC',{exact:true}).waitFor();setUsdcBalance('20.0000000');await page.getByRole('button',{name:'Refresh balances'}).click();await page.getByText('20.0000000 USDC',{exact:true}).waitFor();console.log('PASS balances: refreshed after external funding');await context.close()}
 {const {context,page}=await setup(browser,1440,{walletMissing:true});await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();const alert=page.getByRole('alert');await alert.getByText('Varial Wallet is required').waitFor();assert.match(await alert.innerText(),/To connect your wallet and test USDC payments, install the Varial browser extension, unlock it, and switch to Stellar testnet\./);assert.match(await alert.innerText(),/You can still explore the dashboard without connecting\./);assert.equal(await alert.getByRole('link',{name:'Get Varial Wallet'}).getAttribute('href'),'https://docs.varialwallet.com/');console.log('PASS missing wallet: required guidance and documentation link');await context.close()}
 for(const width of [1440,390]){
  const {context,page,errors,counts}=await setup(browser,width);await page.goto(BASE,{waitUntil:'networkidle'});
  await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();
  const chart=page.getByRole('slider',{name:/SOFR history/});await chart.waitFor();const before=await chart.getAttribute('aria-valuetext');await chart.focus();await page.keyboard.press('ArrowLeft');assert.notEqual(await chart.getAttribute('aria-valuetext'),before);
  const search=page.getByRole('textbox',{name:'Search Stellar asset code'});await search.fill('usdt');await page.getByText(source.publicKey(),{exact:false}).first().waitFor();await page.getByRole('button',{name:'Load more'}).click();await page.getByText(recipient.publicKey(),{exact:false}).first().waitFor();await page.getByRole('button',{name:'Clear search'}).click();await page.getByRole('button',{name:'Treasuries'}).waitFor();
  await goNav(page,width,'Activity');await page.getByRole('heading',{name:'No recent payments'}).waitFor();await goNav(page,width,'Privacy');await page.getByRole('heading',{name:'Privacy',exact:true}).waitFor();await page.getByRole('button',{name:'OrbitYield overview'}).click();await page.getByRole('heading',{name:'Market overview'}).waitFor();
  await goToPayment(page,width);await page.getByText('50.0000000 USDC').waitFor();await fillPayment(page);
  assert.equal(counts().submitted,0,'Review must not submit');
  await page.getByRole('button',{name:'Sign and send payment'}).click();
  await page.getByRole('heading',{name:'Payment confirmed.'}).waitFor({timeout:10000});
  assert.deepEqual(counts(),{submitted:1,signed:1});await page.getByLabel('AMOUNT').fill('4');assert.equal(await page.getByRole('heading',{name:'Payment confirmed.'}).count(),0,'Editing details must clear the previous confirmation');assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  console.log(`PASS ${width}px: connect, chart, search, activity, privacy, review, mock signature and simulated confirmation`);await context.close();
 }
 // A user rejection must never submit.
 {const {context,page,counts}=await setup(browser);await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await goToPayment(page,1440);await fillPayment(page);await page.evaluate(()=>window.testWallet.reject=true);await page.getByRole('button',{name:'Sign and send payment'}).click();await page.getByRole('alert').waitFor();const rejection=await page.getByRole('alert').innerText();assert.match(rejection,/rejected/);assert.doesNotMatch(rejection,/transaction hash/);assert.equal(counts().submitted,0);console.log('PASS rejection: no submission');await context.close()}
 // Changing wallet network must stop signing and submission.
 {const {context,page,counts}=await setup(browser);await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await goToPayment(page,1440);await fillPayment(page);await page.evaluate(()=>window.testWallet.passphrase='Public Global Stellar Network ; September 2015');await page.getByRole('button',{name:'Sign and send payment'}).click();await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').innerText(),/testnet/);assert.equal(counts().submitted,0);assert.equal(counts().signed,0);console.log('PASS network switch: no signature or submission');await context.close()}
 // While an RPC review is in flight the details cannot be silently changed.
 {const {context,page,counts}=await setup(browser,1440,{prepareDelay:800});await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await goToPayment(page,1440);await page.getByLabel('RECIPIENT ADDRESS').fill(recipient.publicKey());await page.getByLabel('AMOUNT').fill('2.5');await page.getByRole('button',{name:'Review payment'}).click();assert.equal(await page.getByLabel('AMOUNT').isDisabled(),true);await page.getByText('YOU SEND',{exact:true}).waitFor();await page.getByLabel('AMOUNT').fill('3');assert.equal(await page.getByText('YOU SEND',{exact:true}).count(),0);assert.equal(counts().submitted,0);console.log('PASS review edit: draft invalidated');await context.close()}
 // A wallet that cannot revoke permission is not reported as fully disconnected.
 {const {context,page}=await setup(browser);await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await page.evaluate(()=>window.testWallet.revokeError=true);await page.getByTitle('Disconnect Varial').click();await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').innerText(),/could not revoke access/);console.log('PASS disconnect: revocation error disclosed');await context.close()}
 // Changing the selected account must stop signing and submission.
 {const {context,page,counts}=await setup(browser);await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await goToPayment(page,1440);await fillPayment(page);await page.evaluate(address=>window.testWallet.address=address,Keypair.random().publicKey());await page.getByRole('button',{name:'Sign and send payment'}).click();await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').innerText(),/account changed/);assert.deepEqual(counts(),{submitted:0,signed:0});console.log('PASS account switch: no signature or submission');await context.close()}
 // A mismatched unsigned transaction must not reach the wallet.
 {const {context,page,counts}=await setup(browser,1440,{tamperPrepare:true});await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await goToPayment(page,1440);await page.getByLabel('RECIPIENT ADDRESS').fill(recipient.publicKey());await page.getByLabel('AMOUNT').fill('2.5');await page.getByRole('button',{name:'Review payment'}).click();await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').innerText(),/do not match/);assert.deepEqual(counts(),{submitted:0,signed:0});console.log('PASS changed unsigned transaction: review blocked');await context.close()}
 // Even a validly signed, but altered transaction must not be submitted.
 {const {context,page,counts}=await setup(browser,1440,{tamperSigned:true});await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await goToPayment(page,1440);await fillPayment(page);await page.getByRole('button',{name:'Sign and send payment'}).click();await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').innerText(),/differs/);assert.deepEqual(counts(),{submitted:0,signed:1});console.log('PASS changed signed transaction: submission blocked');await context.close()}
 // An unsuccessful response must not be presented as a confirmation.
 {const {context,page}=await setup(browser,1440,{unsuccessful:true});await page.goto(BASE,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Connect wallet'}).click();await page.getByText('Wallet connected',{exact:true}).waitFor();await goToPayment(page,1440);await fillPayment(page);await page.getByRole('button',{name:'Sign and send payment'}).click();await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').innerText(),/did not confirm/);assert.equal(await page.getByRole('heading',{name:'Payment confirmed.'}).count(),0);console.log('PASS unsuccessful response: no false confirmation');await context.close()}
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

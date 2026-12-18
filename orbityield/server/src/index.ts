import express from 'express';
import type {NextFunction,Request,Response} from 'express';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import {Horizon,Networks,Asset,Operation,TransactionBuilder,StrKey,Transaction} from '@stellar/stellar-sdk';
import {decimal,decimalOrZero} from './payment';
const app=express();
app.set('trust proxy',false);
app.use(helmet({xFrameOptions:{action:'deny'},contentSecurityPolicy:{directives:{
 defaultSrc:["'self'"],baseUri:["'self'"],connectSrc:["'self'"],fontSrc:["'self'","https://fonts.gstatic.com","data:"],
 formAction:["'self'"],frameAncestors:["'none'"],imgSrc:["'self'","data:","blob:"],objectSrc:["'none'"],
 scriptSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'","https://fonts.googleapis.com"],upgradeInsecureRequests:null
}}}));
const limiterOptions=(limit:number)=>({windowMs:15*60*1000,limit,standardHeaders:true,legacyHeaders:false,handler:(_req:Request,res:Response)=>res.status(429).json({error:'Too many requests. Please try again later.'})});
app.use('/api',rateLimit(limiterOptions(120)));
app.use('/api/stellar/prepare',rateLimit(limiterOptions(10)));
app.use('/api/stellar/submit',rateLimit(limiterOptions(5)));
app.use(express.json({limit:'24kb'}));
// This release intentionally cannot be pointed at mainnet.
const horizonUrl='https://horizon-testnet.stellar.org';
const horizon=new Horizon.Server(horizonUrl);
const issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const usdc=new Asset('USDC',issuer);
const treasuryUrl='https://home.treasury.gov/api/rates/current.json';
const sofrUrl='https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json';
type Bench={id:string,name:string,value:number|null,unit:string,source:string,asOf:string|null,url:string,fetchedAt:string|null};
let cache:{at:number,data:Bench[]}|null=null;
async function benchmarks():Promise<Bench[]>{if(cache&&Date.now()-cache.at<300000)return cache.data;
 const [t,s]=await Promise.allSettled([fetch(treasuryUrl,{signal:AbortSignal.timeout(8000)}).then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<any>}),fetch(sofrUrl,{signal:AbortSignal.timeout(8000)}).then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<any>})]);
 let now=new Date().toISOString();let tj=t.status==='fulfilled'?t.value:null;let sj=s.status==='fulfilled'?s.value?.refRates?.[0]:null;
 let tv=tj?.rates?.['3_mo'];let sv=sj?.percentRate;
 const make=(id:string,name:string,raw:any,asOf:any,url:string):Bench=>({id,name,value:raw!==null&&raw!==undefined&&raw!==''&&Number.isFinite(Number(raw))?Number(raw):null,unit:'%',source:raw!==null&&raw!==undefined&&raw!==''&&Number.isFinite(Number(raw))?'live-api':'unavailable',asOf:asOf||null,url,fetchedAt:raw!==null&&raw!==undefined&&raw!==''&&Number.isFinite(Number(raw))?now:null});
 const data=[make('treasury','3-month Treasury',tv,tj?.effective_date,treasuryUrl),make('sofr','SOFR',sv,sj?.effectiveDate,sofrUrl),{id:'nasdaq',name:'NASDAQ-100',value:null,unit:'pts',source:'unavailable',asOf:null,url:'https://fred.stlouisfed.org/series/NASDAQ100',fetchedAt:null}];cache={at:Date.now(),data};return data;}
const assets=[['SAFO','Tokenized fund','Treasury fund','#a7e4d0'],['SWEEP','Tokenized fund','Treasury fund','#c4d5ff'],['JQQQ','Tokenized equity exposure','Equity index','#e0cafa'],['USDT0','Tether USD','Stablecoin','#b6e6ce'],['USDe','Ethena synthetic dollar','Synthetic dollar','#cbd8df'],['MGUSD','Tokenized dollar','Stablecoin','#f2dab5'],['YLDS','Yield-bearing stablecoin','Yield-bearing','#e8d2a3'],['USDC','USD Coin','Stablecoin','#b9d8fd'],['EURC','Euro Coin','Euro stablecoin','#c7d5ff'],['PYUSD','PayPal USD','Stablecoin','#d5cdf7']].map(([symbol,name,category,color])=>({symbol,name,category,color,grossYield:null,frictionBps:null,netSpreadVsBenchmark:null,source:'unavailable',asOf:null}));
app.get('/api/health',async(_q,res)=>{try{const r=await fetch(horizonUrl,{signal:AbortSignal.timeout(5000)});res.json({status:r.ok?'ok':'degraded',network:'testnet',horizon:horizonUrl,rpcReachable:r.ok,oracle:'not-connected'})}catch{res.json({status:'degraded',network:'testnet',horizon:horizonUrl,rpcReachable:false,oracle:'not-connected'})}});
app.get('/api/benchmarks',async(_q,res)=>res.json(await benchmarks()));app.get('/api/opportunities',(_q,res)=>res.json(assets));
const sofrHistoryUrl='https://markets.newyorkfed.org/api/rates/secured/sofr/last/30.json';
let sofrHistoryCache:{at:number,data:any}|null=null;
app.get('/api/sofr-history',async(_q,res)=>{try{
 if(sofrHistoryCache&&Date.now()-sofrHistoryCache.at<300000)return res.json(sofrHistoryCache.data);
 const response=await fetch(sofrHistoryUrl,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Source unavailable');
 const json:any=await response.json();if(!Array.isArray(json.refRates))throw Error('Unexpected source response');
 const observations=json.refRates.filter((x:any)=>/^\d{4}-\d{2}-\d{2}$/.test(x.effectiveDate)&&typeof x.percentRate==='number'&&Number.isFinite(x.percentRate)).map((x:any)=>({date:x.effectiveDate,value:x.percentRate})).sort((a:any,b:any)=>a.date.localeCompare(b.date));
 if(observations.length<2)throw Error('Insufficient observations');
 const data={source:'live-api',url:sofrHistoryUrl,fetchedAt:new Date().toISOString(),observations};sofrHistoryCache={at:Date.now(),data};res.json(data);
 }catch{return res.status(502).json({source:'unavailable',error:'SOFR history is unavailable.'})}});
// Exact asset-code lookup in Horizon. Code alone does not identify an issuer.
app.get('/api/stellar/assets',async(req,res)=>{
 const raw=typeof req.query.code==='string'?req.query.code.trim():'';
 const cursor=typeof req.query.cursor==='string'?req.query.cursor:'';
 if(!/^[A-Za-z0-9]{1,12}$/.test(raw)||cursor.length>180||!(/^[A-Za-z0-9\-_.:\/+=]*$/.test(cursor)))return res.status(400).json({error:'Enter an asset code of 1–12 letters or numbers.'});
 let code=raw;
 try{const lookup=async(c:string)=>{const params=new URLSearchParams({asset_code:c,limit:'21',order:'asc'});if(cursor)params.set('cursor',cursor);const response=await fetch(`${horizonUrl}/assets?${params}`,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Horizon error');const json:any=await response.json();if(!Array.isArray(json?._embedded?.records))throw Error('Unexpected response');return json._embedded.records};
 let found=await lookup(code);if(!cursor&&found.length===0&&/^[a-z0-9]+$/.test(raw)&&raw.toUpperCase()!==raw){code=raw.toUpperCase();found=await lookup(code)}
 const records=found.slice(0,20);const results=records.filter((r:any)=>r.asset_code===code&&typeof r.asset_issuer==='string'&&StrKey.isValidEd25519PublicKey(r.asset_issuer)).map((r:any)=>({code:r.asset_code,issuer:r.asset_issuer,assetType:r.asset_type}));
 res.json({network:'testnet',source:'horizon',code,results,nextCursor:found.length>20?records[records.length-1]?.paging_token:null});
 }catch{return res.status(502).json({error:'Could not search Stellar Horizon. Please try again.'})}
});
const validAddress=(a:any)=>typeof a==='string'&&StrKey.isValidEd25519PublicKey(a);
function line(account:any){return account.balances.find((b:any)=>b.asset_code==='USDC'&&b.asset_issuer===issuer)}
app.get('/api/stellar/account/:address',async(req,res)=>{if(!validAddress(req.params.address))return res.status(400).json({error:'Enter a valid Stellar G-address.'});try{const a:any=await horizon.loadAccount(req.params.address);const u=line(a);const x=a.balances.find((b:any)=>b.asset_type==='native');res.json({address:a.account_id,xlm:x?.balance||'0',usdc:u?.balance??null,usdcAuthorized:u?.is_authorized??null,issuer,network:'testnet'});}catch(e:any){res.status(e?.response?.status===404?404:502).json({error:e?.response?.status===404?'Account not found on testnet. Fund it with Friendbot first.':'Unable to reach Stellar Horizon.'})}});
app.get('/api/stellar/activity/:address',async(req,res)=>{if(!validAddress(req.params.address))return res.status(400).json({error:'Invalid account.'});try{const p:any=await horizon.payments().forAccount(req.params.address).order('desc').limit(30).call();res.json(p.records.filter((x:any)=>x.type==='payment').map((x:any)=>({id:x.id,hash:x.transaction_hash,createdAt:x.created_at,from:x.from,to:x.to,amount:x.amount,asset:x.asset_type==='native'?'XLM':x.asset_code,issuer:x.asset_issuer||null})));}catch{res.status(502).json({error:'Unable to retrieve activity from Horizon.'})}});
app.post('/api/stellar/prepare',async(req,res)=>{try{const {source,destination,amount}=req.body;if(!validAddress(source)||!validAddress(destination))throw Error('Source and destination must be valid Stellar G-addresses.');if(source===destination)throw Error('Destination must be different from the source.');const n=decimal(amount);let sourceAccount:any,destinationAccount:any;try{[sourceAccount,destinationAccount]=await Promise.all([horizon.loadAccount(source),horizon.loadAccount(destination)])}catch{throw Error('Both accounts must exist on Stellar testnet. Check the addresses and fund them with test XLM.')}
 if(destinationAccount.data_attr?.['config.memo_required']==='MQ==')throw Error('Recipient requires a memo. This app cannot send memo payments.');
 const sl=line(sourceAccount),dl=line(destinationAccount);if(!sl)throw Error('Your account needs a Circle testnet USDC trustline.');if(!dl&&destination!==issuer)throw Error('Recipient needs a Circle testnet USDC trustline.');if(sl.is_authorized===false||dl?.is_authorized===false)throw Error('A USDC trustline is not authorized.');const avail=decimalOrZero(sl.balance)-decimalOrZero(sl.selling_liabilities||'0');if(n>avail)throw Error('Insufficient available testnet USDC balance.');if(dl&&n>decimalOrZero(dl.limit)-decimalOrZero(dl.balance)-decimalOrZero(dl.buying_liabilities||'0'))throw Error('Recipient trustline has insufficient capacity.');
 const fee=await horizon.fetchBaseFee();const tx=new TransactionBuilder(sourceAccount,{fee:String(fee),networkPassphrase:Networks.TESTNET}).addOperation(Operation.payment({destination,asset:usdc,amount})).setTimeout(300).build();res.json({xdr:tx.toXDR(),source,destination,amount,issuer,feeStroops:tx.fee,network:'testnet',expiresAt:new Date(Number(tx.timeBounds!.maxTime)*1000).toISOString()});
 }catch(e:any){res.status(400).json({error:e.message||'Unable to prepare transaction.'})}});
app.post('/api/stellar/submit',async(req,res)=>{try{if(typeof req.body.xdr!=='string'||req.body.xdr.length>16000)throw Error('Invalid signed transaction.');const tx=TransactionBuilder.fromXDR(req.body.xdr,Networks.TESTNET);if(!(tx instanceof Transaction)||tx.operations.length!==1||tx.operations[0].type!=='payment')throw Error('Only a single testnet payment is accepted.');if(tx.memo.type!=='none')throw Error('Only payments without memos are accepted.');const op:any=tx.operations[0];if(!validAddress(tx.source)||!validAddress(op.destination)||op.asset.getCode()!=='USDC'||op.asset.getIssuer()!==issuer)throw Error('Only a valid Circle testnet USDC payment is accepted.');const result=await horizon.submitTransaction(tx);if(result.successful!==true)return res.status(400).json({error:'Horizon did not confirm the transaction.'});res.json({hash:result.hash,ledger:result.ledger,successful:true,network:'testnet'});}catch(e:any){const code=e?.response?.data?.extras?.result_codes;res.status(400).json({error:code?`Stellar rejected the transaction: ${JSON.stringify(code)}`:(e.message||'Submission failed. Check the transaction hash before retrying.')})}});
app.use((error:Error&{type?:string},_req:Request,res:Response,next:NextFunction)=>{
 if(res.headersSent)return next(error);
 if(error.type==='entity.too.large')return res.status(413).json({error:'Request body exceeds the 24 KB limit.'});
 if(error.type==='entity.parse.failed')return res.status(400).json({error:'Invalid JSON request body.'});
 console.error('Unhandled request error:',error);
 return res.status(500).json({error:'Internal server error.'});
});
// Serve the built client and API from the same origin. The production preview does not
// depend on Vite's live-reload client to inject styles in the user's browser.
const clientDist=resolve(process.cwd(),'dist');
if(existsSync(clientDist)){
 app.use(express.static(clientDist,{index:false,maxAge:'1h'}));
 app.use((req,res,next)=>{if(req.method==='GET'&&!req.path.startsWith('/api/')&&req.accepts('html'))return res.sendFile(resolve(clientDist,'index.html'));next()});
}
const host=process.env.HOST||'127.0.0.1';
const port=Number(process.env.API_PORT||3001);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('API_PORT must be an integer between 1 and 65535.');
app.listen(port,host,()=>console.log(`OrbitYield listening on ${host}:${port} (testnet only)`));

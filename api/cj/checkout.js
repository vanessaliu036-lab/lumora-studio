const ORIGIN='https://developers.cjdropshipping.com';
let tokenValue,expiresAt=0,pending;
async function getToken(){if(tokenValue&&Date.now()<expiresAt)return tokenValue;if(!pending)pending=(async()=>{const r=await fetch(ORIGIN+'/api2.0/v1/authentication/getAccessToken',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey:process.env.CJ_API_KEY}),signal:AbortSignal.timeout(10000)});const j=await r.json();if(!r.ok||j.code!==200||!j.data?.accessToken)throw Error('auth');tokenValue=j.data.accessToken;const t=Date.parse(j.data.accessTokenExpiryDate);expiresAt=Number.isFinite(t)?t-3600000:Date.now()+3600000;return tokenValue})().finally(()=>pending=null);return pending}
async function cj(path,options={}){const r=await fetch(ORIGIN+path,{...options,headers:{'CJ-Access-Token':await getToken(),'Content-Type':'application/json',...(options.headers||{})},signal:AbortSignal.timeout(15000)});const j=await r.json();if(!r.ok||j.code!==200)throw Error('CJ');return j.data}
const allowedPids=new Set(['2027654017032966146','1412274952509460480','1409031234352451584','2503010922151626000','1805165583710179328']);
function str(v,max){return typeof v==='string'?v.trim().slice(0,max):''}
function validItems(items){return Array.isArray(items)&&items.length>0&&items.length<=5&&items.every(x=>allowedPids.has(str(x.pid,32))&&typeof x.vid==='string'&&/^[A-Za-z0-9_-]{5,60}$/.test(x.vid)&&Number.isInteger(x.quantity)&&x.quantity>=1&&x.quantity<=10)}
export default async function handler(req,res){
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({ok:false,error:'Method not allowed'})}
 if(!process.env.CJ_API_KEY)return res.status(503).json({ok:false,error:'CJ integration is not configured'});
 const b=req.body||{};if(str(b.website,100))return res.status(400).json({ok:false,error:'無法處理此請求'});
 const name=str(b.name,50),country=str(b.country,50),code=str(b.countryCode,2).toUpperCase(),origin=str(b.origin,2).toUpperCase(),province=str(b.province,50),city=str(b.city,50),address=str(b.address,500),zip=str(b.zip,20),phone=str(b.phone,20),email=str(b.email,100),logisticName=str(b.logisticName,100);
 if(!b.consent||!name||!country||!/^[A-Z]{2}$/.test(code)||!['CN','US'].includes(origin)||!province||!city||!address||!logisticName||!validItems(b.items))return res.status(400).json({ok:false,error:'請完成收件資料、商品、配送方式與資料傳送同意'});
 try{
  for(const item of b.items){const detail=await cj('/api2.0/v1/product/query?pid='+encodeURIComponent(item.pid)+'&countryCode='+origin);if(!(detail.variants||[]).some(v=>String(v.vid)===item.vid))return res.status(400).json({ok:false,error:'商品規格或庫存已變動，請重新選擇'});}
  const freight=await cj('/api2.0/v1/logistic/freightCalculate',{method:'POST',body:JSON.stringify({startCountryCode:origin,endCountryCode:code,zip,products:b.items.map(x=>({vid:x.vid,quantity:x.quantity}))})});
  const chosen=(Array.isArray(freight)?freight:[]).find(x=>x.logisticName===logisticName);if(!chosen)return res.status(400).json({ok:false,error:'配送方式已失效，請重新試算'});
  const orderNumber='LUMORA-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,7).toUpperCase();
  const order=await cj('/api2.0/v1/shopping/order/createOrderV2',{method:'POST',headers:{Referer:'https://lumora-studiokh.vercel.app/'},body:JSON.stringify({orderNumber,shippingCustomerName:name,shippingCountry:country,shippingCountryCode:code,shippingProvince:province,shippingCity:city,shippingAddress:address,shippingZip:zip,shippingPhone:phone,email,logisticName,fromCountryCode:origin,platform:'Api',shopLogisticsType:2,storeName:'LUMORA',orderFlow:1,payType:3,isSandbox:0,products:b.items.map(x=>({vid:x.vid,quantity:x.quantity}))})});
  return res.status(201).json({ok:true,orderNumber,orderId:String(order.orderId||order.cjOrderId||''),status:'awaiting_supplier_payment',shipping:{name:chosen.logisticName,price:Number(chosen.logisticPrice||0),days:String(chosen.logisticAging||'')}});
 }catch{return res.status(502).json({ok:false,error:'CJ 無法建立訂單；請檢查商品庫存與帳戶訂單權限後重試'})}
}
const ORIGIN='https://developers.cjdropshipping.com';
let tokenValue,expiresAt=0,pending;
async function getToken(){if(tokenValue&&Date.now()<expiresAt)return tokenValue;if(!pending)pending=(async()=>{const r=await fetch(ORIGIN+'/api2.0/v1/authentication/getAccessToken',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey:process.env.CJ_API_KEY}),signal:AbortSignal.timeout(10000)});const j=await r.json();if(!r.ok||j.code!==200||!j.data?.accessToken)throw Error('auth');tokenValue=j.data.accessToken;const t=Date.parse(j.data.accessTokenExpiryDate);expiresAt=Number.isFinite(t)?t-3600000:Date.now()+3600000;return tokenValue})().finally(()=>pending=null);return pending}
async function cj(path,options={}){const r=await fetch(ORIGIN+path,{...options,headers:{'CJ-Access-Token':await getToken(),'Content-Type':'application/json',...(options.headers||{})},signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok||j.code!==200)throw Error('CJ');return j.data}
function validItems(items){return Array.isArray(items)&&items.length>0&&items.length<=5&&items.every(x=>typeof x.vid==='string'&&/^[A-Za-z0-9_-]{5,60}$/.test(x.vid)&&Number.isInteger(x.quantity)&&x.quantity>=1&&x.quantity<=10)}
export default async function handler(req,res){
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({ok:false,error:'Method not allowed'})}
 if(!process.env.CJ_API_KEY)return res.status(503).json({ok:false,error:'CJ integration is not configured'});
 const b=req.body||{},country=String(b.country||'').toUpperCase(),origin=String(b.origin||'CN').toUpperCase(),zip=String(b.zip||'').slice(0,20);
 if(!/^[A-Z]{2}$/.test(country)||!['CN','US'].includes(origin)||!validItems(b.items))return res.status(400).json({ok:false,error:'商品、發貨地或目的國資料無效'});
 try{const data=await cj('/api2.0/v1/logistic/freightCalculate',{method:'POST',body:JSON.stringify({startCountryCode:origin,endCountryCode:country,zip,products:b.items})});const methods=(Array.isArray(data)?data:[]).map(x=>({name:x.logisticName,price:Number(x.logisticPrice??x.totalPostageFee??0),days:String(x.logisticAging||'')})).filter(x=>x.name);return res.status(200).json({ok:true,methods,origin});}
 catch{return res.status(502).json({ok:false,error:'CJ 暫時無法試算配送，請稍後重試'})}
}
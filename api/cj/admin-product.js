import { timingSafeEqual } from 'node:crypto';
const ORIGIN='https://developers.cjdropshipping.com';
let tokenValue,expiresAt=0,pending;
async function getToken(){if(tokenValue&&Date.now()<expiresAt)return tokenValue;if(!pending)pending=(async()=>{const r=await fetch(ORIGIN+'/api2.0/v1/authentication/getAccessToken',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey:process.env.CJ_API_KEY}),signal:AbortSignal.timeout(10000)});const j=await r.json();if(!r.ok||j.code!==200||!j.data?.accessToken)throw Error('auth');tokenValue=j.data.accessToken;const t=Date.parse(j.data.accessTokenExpiryDate);expiresAt=Number.isFinite(t)?t-3600000:Date.now()+3600000;return tokenValue})().finally(()=>pending=null);return pending}
const catalog={
'2027654017032966146':{name:'問號造型 USB 桌燈',image:'https://cf.cjdropshipping.com/7ae5ae60-0119-432a-b1a2-f61a44852240.jpg'},
'1412274952509460480':{name:'簡約柔軟皮革托特包',image:'https://cf.cjdropshipping.com/08ea6d29-0466-4d61-8fab-db54508070f0.jpg?cid=2512161158411929202'},
'1409031234352451584':{name:'北歐花朵造型花器',image:'https://oss-cf.cjdropshipping.com/product/2024/03/25/06/398261ff-fd48-4246-9eb3-6242059e4d2f_trans.jpeg'},
'2503010922151626000':{name:'雲朵褶皺斜背包',image:'https://oss-cf.cjdropshipping.com/product/2025/03/10/06/c089ea4a-d64f-4afe-a0a9-eb740365c4b5.jpg'},
'1805165583710179328':{name:'條紋連帽上衣',image:'https://cf.cjdropshipping.com/504702c3-a202-4ab5-b5b4-feed63bca454.jpg'}
};
function auth(req){const expected=Buffer.from(process.env.CJ_ADMIN_PASSWORD||'');const raw=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const supplied=Buffer.from(raw);return expected.length>0&&expected.length===supplied.length&&timingSafeEqual(expected,supplied)}
function parseImages(...values){const out=[];for(let a of values){if(typeof a==='string'){try{const p=JSON.parse(a);a=Array.isArray(p)?p:[a]}catch{a=[a]}}if(Array.isArray(a))for(const x of a)if(typeof x==='string'&&/^https:\/\//i.test(x)&&!out.includes(x))out.push(x)}return out}
async function cj(path){const r=await fetch(ORIGIN+path,{headers:{'CJ-Access-Token':await getToken()},signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok||j.code!==200)throw Error('CJ');return j.data}
const round=n=>Math.round((Number(n)||0)*100)/100;
export default async function handler(req,res){
 res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false,error:'Method not allowed'})}
 if(!process.env.CJ_ADMIN_PASSWORD)return res.status(503).json({ok:false,error:'請先在 Vercel 設定 CJ_ADMIN_PASSWORD'});if(!auth(req))return res.status(401).json({ok:false,error:'管理密碼不正確'});
 if(!process.env.CJ_API_KEY)return res.status(503).json({ok:false,error:'CJ API 尚未設定'});
 const pid=String(req.query.pid||''),country=String(req.query.countryCode||'US').toUpperCase();if(!catalog[pid]||!['CN','US'].includes(country))return res.status(400).json({ok:false,error:'商品或發貨地無效'});
 try{const d=await cj('/api2.0/v1/product/query?pid='+encodeURIComponent(pid)+'&countryCode='+country),base=Number(d.sellPrice||0),variants=(d.variants||[]).map(v=>{const cost=Number(v.variantSellPrice||base);return{option:String(v.variantKey||v.variantNameEn||''),costUSD:round(cost),retailUSD:round(cost*1.4),stock:v.inventoryNum==null?null:Number(v.inventoryNum)}});const images=parseImages(d.productImageSet,d.productImage,d.bigImage,d.bigImg,catalog[pid].image);return res.status(200).json({ok:true,product:{pid,name:catalog[pid].name,image:d.bigImage||d.bigImg||catalog[pid].image,images,costUSD:round(base),retailUSD:round(base*1.4),currency:'USD',countryCode:country,productUrl:d.productUrl||'https://www.cjdropshipping.com/product?pid='+encodeURIComponent(pid),variants}})}catch{return res.status(502).json({ok:false,error:'CJ 商品成本暫時無法讀取'})}
}
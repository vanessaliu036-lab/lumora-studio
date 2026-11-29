const ORIGIN='https://developers.cjdropshipping.com';
let tokenValue, expiresAt=0, pending;
async function getToken(){
 if(tokenValue&&Date.now()<expiresAt)return tokenValue;
 if(!pending)pending=(async()=>{const r=await fetch(ORIGIN+'/api2.0/v1/authentication/getAccessToken',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey:process.env.CJ_API_KEY}),signal:AbortSignal.timeout(10000)});const j=await r.json();if(!r.ok||j.code!==200||!j.data?.accessToken)throw new Error('CJ auth');tokenValue=j.data.accessToken;const x=Date.parse(j.data.accessTokenExpiryDate);expiresAt=Number.isFinite(x)?x-3600000:Date.now()+3600000;return tokenValue})().finally(()=>pending=null);
 return pending;
}
async function cj(path,options={}){const r=await fetch(ORIGIN+path,{...options,headers:{'CJ-Access-Token':await getToken(),'Content-Type':'application/json',...(options.headers||{})},signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok||j.code!==200)throw new Error('CJ request failed');return j.data}

const products={
'2027654017032966146':{name:'問號造型 USB 桌燈',image:'https://cf.cjdropshipping.com/7ae5ae60-0119-432a-b1a2-f61a44852240.jpg'},
'1412274952509460480':{name:'簡約柔軟皮革托特包',image:'https://cf.cjdropshipping.com/08ea6d29-0466-4d61-8fab-db54508070f0.jpg?cid=2512161158411929202'},
'1409031234352451584':{name:'北歐花朵造型花器',image:'https://oss-cf.cjdropshipping.com/product/2024/03/25/06/398261ff-fd48-4246-9eb3-6242059e4d2f_trans.jpeg'},
'2503010922151626000':{name:'雲朵褶皺斜背包',image:'https://oss-cf.cjdropshipping.com/product/2025/03/10/06/c089ea4a-d64f-4afe-a0a9-eb740365c4b5.jpg'},
'1805165583710179328':{name:'條紋連帽上衣',image:'https://cf.cjdropshipping.com/504702c3-a202-4ab5-b5b4-feed63bca454.jpg'}
};
export default async function handler(req,res){
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false,error:'Method not allowed'})}
 if(!process.env.CJ_API_KEY)return res.status(503).json({ok:false,error:'CJ integration is not configured'});
 const pid=String(req.query.pid||'');if(!products[pid])return res.status(400).json({ok:false,error:'Unknown product'});
 try{const raw=await cj('/api2.0/v1/product/query?pid='+encodeURIComponent(pid));const d=raw?.pid?raw:(raw?.[0]||raw);const variants=(d.variants||[]).map(v=>({vid:String(v.vid||''),sku:String(v.variantSku||''),option:String(v.variantKey||v.variantNameEn||''),price:Number(v.variantSellPrice||d.sellPrice||0),stock:Number(v.inventoryNum??v.inventory??0)})).filter(v=>v.vid);
 res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=120');
 return res.status(200).json({ok:true,product:{pid,name:d.productNameEn||d.nameEn||products[pid].name,image:d.bigImage||d.bigImg||products[pid].image,price:Number(d.sellPrice||0),variants}});
 }catch{return res.status(502).json({ok:false,error:'CJ 商品詳情暫時無法讀取'})}
}
const ORIGIN='https://developers.cjdropshipping.com';
let tokenValue,expiresAt=0,pending;
async function getToken(){if(tokenValue&&Date.now()<expiresAt)return tokenValue;if(!pending)pending=(async()=>{const r=await fetch(ORIGIN+'/api2.0/v1/authentication/getAccessToken',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey:process.env.CJ_API_KEY}),signal:AbortSignal.timeout(10000)});const j=await r.json();if(!r.ok||j.code!==200||!j.data?.accessToken)throw Error('auth');tokenValue=j.data.accessToken;const t=Date.parse(j.data.accessTokenExpiryDate);expiresAt=Number.isFinite(t)?t-3600000:Date.now()+3600000;return tokenValue})().finally(()=>pending=null);return pending}
const catalog={
'2027654017032966146':{name:'問號造型 USB 桌燈',image:'https://cf.cjdropshipping.com/7ae5ae60-0119-432a-b1a2-f61a44852240.jpg'},
'1412274952509460480':{name:'簡約柔軟皮革托特包',image:'https://cf.cjdropshipping.com/08ea6d29-0466-4d61-8fab-db54508070f0.jpg?cid=2512161158411929202'},
'1409031234352451584':{name:'北歐花朵造型花器',image:'https://oss-cf.cjdropshipping.com/product/2024/03/25/06/398261ff-fd48-4246-9eb3-6242059e4d2f_trans.jpeg'},
'2503010922151626000':{name:'雲朵褶皺斜背包',image:'https://oss-cf.cjdropshipping.com/product/2025/03/10/06/c089ea4a-d64f-4afe-a0a9-eb740365c4b5.jpg'},
'1805165583710179328':{name:'條紋連帽上衣',image:'https://cf.cjdropshipping.com/504702c3-a202-4ab5-b5b4-feed63bca454.jpg'}
,
'1561900968571719680':{name:"Soft Patchwork Loafers",image:"https://cf.cjdropshipping.com/f16aea3d-e29c-4109-8c6e-a90a76dfb16d.jpg"},
'FCC62DBF-994A-402D-9746-FA9C8F26939E':{name:"Everyday Comfort Sneakers",image:"https://cf.cjdropshipping.com/2043/23317126690746.png"},
'1560434452751863808':{name:"Rivet Lace-Up Flats",image:"https://cf.cjdropshipping.com/284d38ae-2d41-474a-a3a1-e59831ae6af3.jpg"},
'F8CE0C0C-E3AF-4673-9F5A-92CC2118F350':{name:"Retro Ankle Boots",image:"https://cf.cjdropshipping.com/20180912/5941595108804.png"},
'1559731669786578944':{name:"Wedge Running Sneakers",image:"https://cf.cjdropshipping.com/fca1c9ef-3477-41b4-8314-4d8d9d67fdd3.jpg"},
'1670599387196051456':{name:"Cross-Strap Wedge Sandals",image:"https://cf.cjdropshipping.com/946a3281-65ce-43df-8ae7-0a561154d6df.jpg"},
'1644515427592589312':{name:"Peep-Toe Heeled Sandals",image:"https://cf.cjdropshipping.com/83019c37-9665-4290-8600-c4faf81f26e7.jpg"},
'1798362556852490240':{name:"Woven Bow Flats",image:"https://oss-cf.cjdropshipping.com/product/2024/06/06/03/0f91fc2a-c401-4d39-bd24-8d447e726d5b.jpg"},
'1830112951412871168':{name:"Chunky Ankle Boots",image:"https://oss-cf.cjdropshipping.com/product/2024/09/03/06/43975f91-b85d-42e4-ace2-5d0b18359653.jpg"},
'1404617058494320640':{name:"Breathable Tennis Sneakers",image:"https://cf.cjdropshipping.com/1623721575037.jpg"},
'1746489372364513280':{name:"Belted Double-Breasted Trench Coat",image:"https://oss-cf.cjdropshipping.com/product/2024/11/20/06/dcd705c2-fb0c-4a2a-a97e-ceeee0bb98e9.jpg"},
'1774028371245146112':{name:"Classic Denim Jacket",image:"https://cf.cjdropshipping.com/quick/product/1bced0f2-9248-44a1-8710-e7c65badb1f0.jpg"},
'1723881728198463488':{name:"Oversized Knit Cardigan",image:"https://oss-cf.cjdropshipping.com/product/2024/09/02/09/9623ba5c-ca35-43a7-9935-26fbd5fd2b80.jpg"},
'1633769737337450496':{name:"Tailored Blazer Set",image:"https://oss-cf.cjdropshipping.com/product/2025/07/14/06/cd48e017-7943-4089-b700-9b58f16bb455.jpg"},
'1834057798351998976':{name:"Stand-Collar Pocket Jacket",image:"https://oss-cf.cjdropshipping.com/product/2024/09/24/08/3b94f4d7-36e5-4032-8967-e34b8a04ab5f.jpg"},
'2508210859141611500':{name:"Elegant Wool Blend Coat",image:"https://cf.cjdropshipping.com/quick/product/173ad404-e11b-4b69-9687-99fdb989cc00.jpg"},
'2410180830361618300':{name:"Hooded Long Windbreaker",image:"https://oss-cf.cjdropshipping.com/product/2024/11/25/09/49ee0d90-2836-4667-b7f3-2a00f577bf84.jpg"},
'CECB1F2E-4869-4EA8-8FB5-30DC5B607AAF':{name:"Soft Fluffy Button Coat",image:"https://oss-cf.cjdropshipping.com/product/2024/10/17/04/e532211d-0cd3-4447-8e4d-6058f0d5c57a.jpg"},
'1676789892607004672':{name:"Lapel Shirt Jacket",image:"https://cf.cjdropshipping.com/6351bead-b5b8-4179-95e5-05d1236cbe80.jpg"},
'1834054410776236032':{name:"Zip-Front Leather-Look Jacket",image:"https://oss-cf.cjdropshipping.com/product/2024/09/26/05/cfc25d2d-92ba-4daa-a831-9ce2a19df7ed.jpg"}
};
const money=n=>Math.round((Number(n)||0)*100)/100,retail=n=>money(Number(n)*1.4);
function imageList(...values){const out=[];for(const value of values){let arr=value;if(typeof arr==='string'){try{const parsed=JSON.parse(arr);if(Array.isArray(parsed))arr=parsed;else arr=[arr]}catch{arr=[arr]}}if(Array.isArray(arr))for(const x of arr)if(typeof x==='string'&&/^https:\/\//i.test(x)&&!out.includes(x))out.push(x)}return out}
async function cj(path){const r=await fetch(ORIGIN+path,{headers:{'CJ-Access-Token':await getToken()},signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok||j.code!==200)throw Error('product');return j.data}
export default async function handler(req,res){
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false,error:'Method not allowed'})}
 if(!process.env.CJ_API_KEY)return res.status(503).json({ok:false,error:'CJ integration is not configured'});
 const pid=String(req.query.pid||''),country=String(req.query.countryCode||'').toUpperCase();
 if(!catalog[pid]||!(country===''||country==='CN'||country==='US'))return res.status(400).json({ok:false,error:'商品或發貨地無效'});
 try{
  const d=await cj('/api2.0/v1/product/query?pid='+encodeURIComponent(pid)+(country?'&countryCode='+country:''));
  const variants=(d.variants||[]).map(v=>({vid:String(v.vid||''),option:String(v.variantKey||v.variantNameEn||''),image:String(v.variantImage||''),retailPrice:retail(v.variantSellPrice||d.sellPrice||0),stock:v.inventoryNum===null||v.inventoryNum===undefined?null:Number(v.inventoryNum)})).filter(v=>v.vid);
  const images=imageList(d.productImageSet,d.productImage,d.variants?.map(v=>v.variantImage),d.bigImage,d.bigImg,catalog[pid].image);
  const cost=Number(d.sellPrice||0);
  res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=120');
  return res.status(200).json({ok:true,product:{pid,name:catalog[pid].name,image:d.bigImage||d.bigImg||catalog[pid].image,images,retailPrice:retail(cost),variants}});
 }catch{return res.status(502).json({ok:false,error:'CJ 商品詳情暫時無法讀取'})}
}
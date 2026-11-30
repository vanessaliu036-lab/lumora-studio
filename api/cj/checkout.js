import { randomUUID } from 'node:crypto';

const CJ_ORIGIN='https://developers.cjdropshipping.com';
const PAYPAL_SANDBOX='https://api-m.sandbox.paypal.com';
const PAYPAL_LIVE='https://api-m.paypal.com';
let cjToken='',cjExpires=0,cjPending=null,paypalToken='',paypalExpires=0,paypalPending=null;

const money=n=>Math.round((Number(n)||0)*100)/100;
const amount=n=>money(n).toFixed(2);
const paypalBase=()=>process.env.PAYPAL_ENV==='live'?PAYPAL_LIVE:PAYPAL_SANDBOX;

async function getCJToken(){
  if(cjToken&&Date.now()<cjExpires)return cjToken;
  if(!cjPending)cjPending=(async()=>{
    const r=await fetch(CJ_ORIGIN+'/api2.0/v1/authentication/getAccessToken',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey:process.env.CJ_API_KEY}),signal:AbortSignal.timeout(10000)});
    const j=await r.json();
    if(!r.ok||j.code!==200||!j.data?.accessToken)throw Error('CJ authentication failed');
    cjToken=j.data.accessToken;const expiry=Date.parse(j.data.accessTokenExpiryDate);cjExpires=Number.isFinite(expiry)?expiry-3600000:Date.now()+3600000;return cjToken;
  })().finally(()=>{cjPending=null});
  return cjPending;
}
async function cj(path,{method='GET',body}={}){
  const headers={'CJ-Access-Token':await getCJToken(),'Content-Type':'application/json'};
  const r=await fetch(CJ_ORIGIN+path,{method,headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  const j=await r.json();
  if(!r.ok||j.code!==200||j.result===false)throw Error('CJ request failed ('+String(j.code||r.status)+')');
  return j.data;
}
async function getPayPalToken(){
  if(paypalToken&&Date.now()<paypalExpires)return paypalToken;
  if(!paypalPending)paypalPending=(async()=>{
    const basic=Buffer.from(process.env.PAYPAL_CLIENT_ID+':'+process.env.PAYPAL_CLIENT_SECRET).toString('base64');
    const r=await fetch(paypalBase()+'/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+basic,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials',signal:AbortSignal.timeout(10000)});
    const j=await r.json();
    if(!r.ok||!j.access_token)throw Error('PayPal authentication failed');
    paypalToken=j.access_token;paypalExpires=Date.now()+Math.max(60,Number(j.expires_in||300)-60)*1000;return paypalToken;
  })().finally(()=>{paypalPending=null});
  return paypalPending;
}
async function paypal(path,{method='GET',body,requestId}={}){
  const headers={Authorization:'Bearer '+await getPayPalToken(),'Content-Type':'application/json'};
  if(requestId)headers['PayPal-Request-Id']=requestId;
  const r=await fetch(paypalBase()+path,{method,headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw Error('PayPal request failed ('+String(j.name||r.status)+')');
  return j;
}
function clean(value,max=200){return typeof value==='string'?value.trim().slice(0,max):''}
function validateAddress(a){
  if(!a||typeof a!=='object')return null;
  const out={
    name:clean(a.name,120),countryCode:clean(a.countryCode,2).toUpperCase(),country:clean(a.country,80),
    region:clean(a.region,80),city:clean(a.city,80),line1:clean(a.line1,200),line2:clean(a.line2,200),postalCode:clean(a.postalCode,30),
    phoneCountryCode:clean(a.phoneCountryCode,3).replace(/\D/g,''),phoneNationalNumber:clean(a.phoneNationalNumber,14).replace(/\D/g,'')
  };
  if(!out.name||!/^[A-Z]{2}$/.test(out.countryCode)||!out.country||!out.region||!out.city||!out.line1||!out.postalCode||!out.phoneCountryCode||!out.phoneNationalNumber||out.phoneNationalNumber.length<4)return null;
  return out;
}
function validateItems(items){
  if(!Array.isArray(items)||items.length<1||items.length>5)return null;
  const out=[];
  for(const row of items){
    const pid=String(row?.pid||''),vid=String(row?.vid||''),quantity=Number(row?.quantity);
    if(!ALLOWED_PRODUCT_IDS.has(pid)||!/^[A-Za-z0-9-]{8,80}$/.test(vid)||!Number.isInteger(quantity)||quantity<1||quantity>5)return null;
    out.push({pid,vid,quantity});
  }
  return out;
}
async function product(pid){
  const data=await cj('/api2.0/v1/product/query?pid='+encodeURIComponent(pid));
  const variants=(Array.isArray(data?.variants)?data.variants:[]).map(v=>({
    vid:String(v.vid||''),name:String(v.variantNameEn||v.variantKey||data.nameEn||'Product option'),
    cost:Number(v.variantSellPrice||data.sellPrice||0),stock:v.inventoryNum==null?null:Number(v.inventoryNum)
  })).filter(v=>v.vid&&Number.isFinite(v.cost)&&v.cost>=0);
  return {name:String(data.nameEn||'CJ product'),image:String(data.bigImage||data.bigImg||''),variants};
}
async function quote(items,address){
  const data=await cj('/api2.0/v1/logistic/freightCalculate',{method:'POST',body:{
    startCountryCode:'CN',endCountryCode:address.countryCode,zip:address.postalCode,
    products:items.map(x=>({vid:x.vid,quantity:x.quantity}))
  }});
  return (Array.isArray(data)?data:[]).map(x=>({name:clean(x.logisticName,120),price:money(x.logisticPrice??x.totalPostageFee),days:clean(String(x.logisticAging||''),50)})).filter(x=>x.name&&x.price>=0);
}
async function supplierBalance(){const data=await cj('/api2.0/v1/shopping/pay/getBalance');return Number(data?.amount||0)}
function itemSku(pid,vid){return pid+'~'+vid}
function parseSku(sku){
  const text=String(sku||''),i=text.indexOf('~');
  if(i<1)return null;
  const pid=text.slice(0,i),vid=text.slice(i+1);
  return ALLOWED_PRODUCT_IDS.has(pid)&&/^[A-Za-z0-9-]{8,80}$/.test(vid)?{pid,vid}:null;
}
function returnURL(){return 'https://lumora-studiokh.vercel.app/ecommerce.html?paypal=success&token={token}'}
function cancelURL(){return 'https://lumora-studiokh.vercel.app/ecommerce.html?paypal=cancel'}

async function findExistingCJOrder(orderNumber){
  for(const status of ['CREATED','UNPAID','UNSHIPPED','SHIPPED','DELIVERED']){
    const data=await cj('/api2.0/v1/shopping/order/list?pageNum=1&pageSize=100&status='+status);
    const rows=Array.isArray(data?.list)?data.list:[];
    const found=rows.find(x=>x.orderNum===orderNumber);
    if(found)return found;
  }
  return null;
}
async function ensureCJOrder(order,details){
  const pu=order.purchase_units?.[0],shipping=pu?.shipping,shipAddr=shipping?.address;
  if(!pu||!shipping||!shipAddr)throw Error('PayPal order has no shipping address');
  const rawMethod=String(pu.custom_id||'');
  if(!rawMethod.startsWith('LUMORA:SHIP:'))throw Error('Shipping method missing from approved payment');
  const logisticName=decodeURIComponent(rawMethod.slice('LUMORA:SHIP:'.length));
  const lines=Array.isArray(pu.items)?pu.items:[],products=[];
  for(const line of lines){
    if(String(line.sku||'')==='LUMORA-SHIPPING')continue;
    const key=parseSku(line.sku);const quantity=Number(line.quantity);
    if(!key||!Number.isInteger(quantity)||quantity<1||quantity>5)throw Error('Approved order contains an invalid product');
    const p=details.get(key.pid);
    const variant=p?.variants.find(x=>x.vid===key.vid);
    if(!variant)throw Error('CJ product option is no longer available');
    if(variant.stock!==null&&variant.stock<quantity)throw Error('CJ stock changed after checkout');
    products.push({vid:key.vid,quantity,shippingName:variant.name});
  }
  if(!products.length)throw Error('Approved order has no products');
  const orderNumber='LM'+String(order.id||'').replace(/[^A-Za-z0-9]/g,'').slice(-46);
  let existing=await findExistingCJOrder(orderNumber);
  if(!existing){
    const created=await cj('/api2.0/v1/shopping/order/createOrder',{method:'POST',body:{
      orderNumber,shippingCountryCode:shipAddr.country_code,shippingCountry:shipAddr.country_code,
      shippingProvince:shipAddr.admin_area_1||shipAddr.admin_area_2,shippingCity:shipAddr.admin_area_2||shipAddr.admin_area_1,
      shippingAddress:shipAddr.address_line_1,shippingAddress2:shipAddr.address_line_2||'',
      shippingCustomerName:shipping.name?.full_name||'Customer',shippingZip:shipAddr.postal_code||'',
      shippingPhone:shipping.phone_number?('+'+String(shipping.phone_number.country_code||'')+String(shipping.phone_number.national_number||'')):'',
      fromCountryCode:'CN',logisticName,remark:'LUMORA PayPal '+String(order.id||'').slice(0,120),
      isSandbox:process.env.PAYPAL_ENV==='live'?0:1,products
    }});
    const orderId=typeof created==='string'?created:created?.orderId;
    if(!orderId)throw Error('CJ did not return an order id');
    existing={orderId,orderStatus:'CREATED',orderNum:orderNumber};
  }
  const orderId=String(existing.orderId||'');
  if(!orderId)throw Error('CJ order exists but has no order id');
  if(['UNSHIPPED','PENDING','PROCESSING','SHIPPED','DELIVERED'].includes(existing.orderStatus))return {orderNumber,orderId,status:existing.orderStatus};
  if(existing.orderStatus==='CREATED'||existing.orderStatus==='IN_CART'){
    await cj('/api2.0/v1/shopping/order/confirmOrder',{method:'PATCH',body:{orderId}});
  }
  if(process.env.PAYPAL_ENV==='live'){
    if(process.env.CJ_ORDERS_ENABLED!=='1')throw Error('Live CJ ordering is not enabled');
    await cj('/api2.0/v1/shopping/pay/payBalance',{method:'POST',body:{orderId}});
  }else{
    await cj('/api2.0/v1/shopping/sandbox/simulatePay',{method:'POST',body:{orderId}});
  }
  return {orderNumber,orderId,status:'PAID'};
}

export default async function handler(req,res){
  res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'&&req.query.action==='status'){
    const paypalConfigured=!!(process.env.PAYPAL_CLIENT_ID&&process.env.PAYPAL_CLIENT_SECRET&&process.env.PAYPAL_MERCHANT_ID);
    const cjConfigured=!!process.env.CJ_API_KEY;
    const live=process.env.PAYPAL_ENV==='live';
    const autoPayLimit=Number(process.env.CJ_AUTO_PAY_MAX_USD||0);
    const enabled=paypalConfigured&&cjConfigured&&(!live||(process.env.CJ_ORDERS_ENABLED==='1'&&autoPayLimit>0));
    return res.status(200).json({ok:true,ready:enabled,mode:live?'live':'sandbox',paypalConfigured,cjConfigured,cjLiveOrdersEnabled:process.env.CJ_ORDERS_ENABLED==='1',liveSupplierSpendLimitConfigured:autoPayLimit>0});
  }
  if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).json({ok:false,error:'Method not allowed'})}
  const action=String(req.body?.action||'');
  if(!['quote','create','capture'].includes(action))return res.status(400).json({ok:false,error:'Unknown checkout action'});
  if(!process.env.CJ_API_KEY)return res.status(503).json({ok:false,error:'CJ API is not configured'});
  if(action==='quote'){
    const address=validateAddress(req.body.address),items=validateItems(req.body.items);
    if(!address||!items)return res.status(400).json({ok:false,error:'Complete delivery details and product options are required'});
    try{
      const details=new Map(),priced=[];
      for(const item of items){
        let p=details.get(item.pid);if(!p){p=await product(item.pid);details.set(item.pid,p)}
        const v=p.variants.find(x=>x.vid===item.vid);
        if(!v||v.stock!==null&&v.stock<item.quantity)return res.status(409).json({ok:false,error:'A selected CJ option is unavailable'});
        priced.push({cost:v.cost,retail:money(v.cost*1.4),quantity:item.quantity});
      }
      const methods=await quote(items,address);
      return res.status(200).json({ok:true,methods,retailSubtotal:amount(priced.reduce((sum,x)=>sum+x.retail*x.quantity,0))});
    }catch(error){return res.status(502).json({ok:false,error:'Could not get CJ delivery options. '+String(error.message||'Please try again.')})}
  }
  if(!process.env.PAYPAL_CLIENT_ID||!process.env.PAYPAL_CLIENT_SECRET||!process.env.PAYPAL_MERCHANT_ID)return res.status(503).json({ok:false,error:'PayPal merchant credentials must be configured first'});
  if(process.env.PAYPAL_ENV==='live'&&(process.env.CJ_ORDERS_ENABLED!=='1'||Number(process.env.CJ_AUTO_PAY_MAX_USD||0)<=0))return res.status(503).json({ok:false,error:'Live CJ ordering and a supplier spend limit must be configured first'});
  if(action==='create'){
    const address=validateAddress(req.body.address),items=validateItems(req.body.items),logisticName=clean(req.body.logisticName,120);
    if(!address||!items||!logisticName)return res.status(400).json({ok:false,error:'Complete delivery details, product options, and shipping method are required'});
    try{
      const details=new Map(),priced=[];
      for(const item of items){
        let p=details.get(item.pid);if(!p){p=await product(item.pid);details.set(item.pid,p)}
        const v=p.variants.find(x=>x.vid===item.vid);
        if(!v)return res.status(409).json({ok:false,error:'A selected CJ option is no longer available'});
        if(v.stock!==null&&v.stock<item.quantity)return res.status(409).json({ok:false,error:'A selected CJ option is out of stock'});
        priced.push({pid:item.pid,vid:item.vid,quantity:item.quantity,name:p.name,option:v.name,unit:money(v.cost*1.4),cost:v.cost});
      }
      const methods=await quote(items,address),method=methods.find(x=>x.name===logisticName);
      if(!method)return res.status(409).json({ok:false,error:'The selected shipping method is no longer available. Recalculate shipping.'});
      const estimatedCost=money(priced.reduce((sum,x)=>sum+x.cost*x.quantity,0)+method.price);
      if(process.env.PAYPAL_ENV==='live'&&estimatedCost>Number(process.env.CJ_AUTO_PAY_MAX_USD||0))return res.status(409).json({ok:false,error:'This order exceeds the configured supplier spend limit.'});
      const balance=await supplierBalance();
      if(balance+0.001<estimatedCost)return res.status(409).json({ok:false,error:'CJ account balance is too low to cover this supplier order and shipping.'});
      const itemTotal=money(priced.reduce((sum,x)=>sum+x.unit*x.quantity,0)),total=money(itemTotal+method.price);
      const ppItems=priced.map(x=>({name:(x.name+' · '+x.option).slice(0,120),sku:itemSku(x.pid,x.vid),quantity:String(x.quantity),category:'PHYSICAL_GOODS',unit_amount:{currency_code:'USD',value:amount(x.unit)}}));
      const body={intent:'CAPTURE',purchase_units:[{
        reference_id:'LUMORA-CJ-CHECKOUT',custom_id:'LUMORA:SHIP:'+encodeURIComponent(method.name),invoice_id:'LM-'+randomUUID().replace(/-/g,'').slice(0,24),
        payee:{merchant_id:process.env.PAYPAL_MERCHANT_ID},items:ppItems,amount:{currency_code:'USD',value:amount(total),breakdown:{item_total:{currency_code:'USD',value:amount(itemTotal)},shipping:{currency_code:'USD',value:amount(method.price)}}},
        shipping:{name:{full_name:address.name},address:{address_line_1:address.line1,address_line_2:address.line2||undefined,admin_area_2:address.city,admin_area_1:address.region,postal_code:address.postalCode,country_code:address.countryCode},phone_number:{country_code:address.phoneCountryCode,national_number:address.phoneNationalNumber}}
      }],payment_source:{paypal:{experience_context:{brand_name:'LUMORA',shipping_preference:'SET_PROVIDED_ADDRESS',user_action:'PAY_NOW',return_url:returnURL(),cancel_url:cancelURL()}}}};
      const created=await paypal('/v2/checkout/orders',{method:'POST',body,requestId:randomUUID()});
      const approval=created.links?.find(x=>x.rel==='payer-action'||x.rel==='approve')?.href;
      if(!created.id||!approval)throw Error('PayPal did not return an approval link');
      return res.status(200).json({ok:true,orderId:created.id,approvalUrl:approval,retailSubtotal:amount(itemTotal),shipping:amount(method.price),total:amount(total),mode:process.env.PAYPAL_ENV==='live'?'live':'sandbox'});
    }catch(error){return res.status(502).json({ok:false,error:'Could not prepare checkout with CJ and PayPal. '+String(error.message||'Please try again.')})}
  }
  const paypalOrderId=clean(req.body.orderId,80);
  if(!/^[A-Z0-9-]{8,80}$/i.test(paypalOrderId))return res.status(400).json({ok:false,error:'Invalid PayPal order id'});
  try{
    const prior=await paypal('/v2/checkout/orders/'+encodeURIComponent(paypalOrderId));
    const sourceUnit=prior.purchase_units?.[0];
    if(prior.intent!=='CAPTURE'||!sourceUnit||sourceUnit.reference_id!=='LUMORA-CJ-CHECKOUT'||!String(sourceUnit.invoice_id||'').startsWith('LM-')||sourceUnit.payee?.merchant_id!==process.env.PAYPAL_MERCHANT_ID)throw Error('PayPal order does not belong to this LUMORA merchant');
    let paid=prior;
    if(prior.status!=='COMPLETED'){
      if(prior.status!=='APPROVED')return res.status(409).json({ok:false,error:'PayPal order has not been approved'});
      paid=await paypal('/v2/checkout/orders/'+encodeURIComponent(paypalOrderId)+'/capture',{method:'POST',body:{},requestId:('LMCAP'+paypalOrderId).slice(0,38)});
    }
    if(paid.status!=='COMPLETED')return res.status(409).json({ok:false,error:'PayPal payment was not completed'});
    const unit=paid.purchase_units?.[0]||prior.purchase_units?.[0];
    if(!unit)throw Error('PayPal order details are missing');
    const lines=unit.items||prior.purchase_units?.[0]?.items||[];
    const keys=lines.map(x=>parseSku(x.sku)).filter(Boolean);
    const details=new Map();
    for(const key of keys)if(!details.has(key.pid))details.set(key.pid,await product(key.pid));
    const capturedUnit=paid.purchase_units?.[0]||{};
    const fulfillment=await ensureCJOrder({...paid,id:paypalOrderId,purchase_units:[{...sourceUnit,...capturedUnit,items:sourceUnit.items,shipping:sourceUnit.shipping,custom_id:sourceUnit.custom_id,reference_id:sourceUnit.reference_id,invoice_id:sourceUnit.invoice_id,payee:sourceUnit.payee}]},details);
    return res.status(200).json({ok:true,payment:'COMPLETED',fulfillment:'PAID',orderNumber:fulfillment.orderNumber,cjOrderId:fulfillment.orderId});
  }catch(error){
    return res.status(502).json({ok:false,payment:'verify in PayPal',fulfillment:'needs attention',orderId:paypalOrderId,error:'Payment may have been approved, but CJ fulfillment did not finish. Retry this page or reconcile the order before charging the supplier again.'});
  }
}

export const STORES={
 'KaBuM!':['kabum.com.br'],'Netshoes':['netshoes.com.br'],
 'Nike':['nike.com.br'],'Pichau':['pichau.com.br'],
 'Mercado Livre':['mercadolivre.com.br'],'Sephora':['sephora.com.br'],
 'Hering':['hering.com.br']
};
export function validMerchantUrl(value,store){
 try{
  if(typeof value!=='string'||/[\x00-\x1f\x7f]/.test(value))return false;
  const u=new URL(value),host=u.hostname.toLowerCase();
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&value.length<1900
    &&(STORES[store]||[]).some(d=>host===d||host.endsWith('.'+d));
 }catch{return false}
}
export function candidates(coupons,searches,history,timestamp=Date.now()){
 const day=new Date(timestamp).toISOString().slice(0,10);
 const already=new Set((history.checks||[]).filter(x=>String(x.testedAt||'').slice(0,10)===day).map(x=>x.url+'|'+x.code));
 const products=new Map((searches.items||[]).map(x=>[x.id,x]));
 const choices=[];
 for(const c of coupons.coupons||[]){
  if(c.availability!=='publicado_na_fonte_oficial'||c.checkoutValidated===true)continue;
  if(!STORES[c.store]||!/^[A-Z0-9_-]{5,22}$/.test(c.code||''))continue;
  if(!c.lastSeen||!Number.isFinite(Date.parse(c.lastSeen))||timestamp-Date.parse(c.lastSeen)>86400000||timestamp-Date.parse(c.lastSeen)<-3600000)continue;
  if(c.expiresAt&&c.expiresAt<day)continue;
  for(const m of c.matches||[]){
   if(!m||m.status==='excluido_por_marca')continue;
   const p=products.get(m.productId);
   if(!p)continue;
   for(const offer of p.offers||[]){
    if(!offer.directStoreUrl||!validMerchantUrl(offer.url,c.store))continue;
    if(c.productUrl && c.productUrl!==offer.url)continue;
    if(!offer.checkedAt||!Number.isFinite(Date.parse(offer.checkedAt))||timestamp-Date.parse(offer.checkedAt)>172800000||timestamp-Date.parse(offer.checkedAt)<-3600000)continue;
    if(typeof offer.price!=='number'||!Number.isFinite(offer.price)||offer.price<=0)continue;
    if(already.has(offer.url+'|'+c.code))continue;
    choices.push({url:offer.url,code:c.code,store:c.store,product:p.name,price:offer.price,offerCheckedAt:offer.checkedAt,sourceUrl:c.sourceUrl});
   }
  }
 }
 return choices.sort((a,b)=>a.price-b.price);
}
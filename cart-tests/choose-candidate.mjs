import {readFileSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const load=p=>JSON.parse(readFileSync(resolve(ROOT,p),'utf8'));
const coupons=load('monitor/coupons.json');
const searches=load('monitor/search_results.json');
const previous=load('monitor/cart_checks.json');
const today=new Date().toISOString().slice(0,10);
const stores={
  'KaBuM!':['kabum.com.br'],'Netshoes':['netshoes.com.br'],
  'Nike':['nike.com.br'],'Pichau':['pichau.com.br'],
  'Mercado Livre':['mercadolivre.com.br'],'Sephora':['sephora.com.br'],
  'Hering':['hering.com.br'],
};
const allowed=Object.values(stores).flat();
function safe(url,store){
 try{
  const p=new URL(url);
  const host=p.hostname.toLowerCase();
  return p.protocol==='https:'&&!p.username&&!p.password&&!p.port&&p.href.length<1900
     &&allowed.some(d=>host===d||host.endsWith('.'+d))
     &&(stores[store]||[]).some(d=>host===d||host.endsWith('.'+d));
 }catch{return false}
}
const sameDay=new Set((previous.checks||[]).filter(x=>String(x.testedAt||'').slice(0,10)===today)
                     .map(x=>x.url+'|'+x.code));
const products=new Map((searches.items||[]).map(x=>[x.id,x]));
const choices=[];
for(const c of coupons.coupons||[]){
 if(c.availability!=='publicado_na_fonte_oficial'||c.checkoutValidated===true)continue;
 if(!(stores[c.store]||[]).length)continue;
 if(!/^[A-Z0-9_-]{5,22}$/.test(c.code||''))continue;
 if(!c.lastSeen||Date.now()-Date.parse(c.lastSeen)>24*3600*1000)continue;
 if(c.expiresAt && c.expiresAt<today)continue;
 for(const m of c.matches||[]){
  if(!m||m.status==='excluido_por_marca')continue;
  const product=products.get(m.productId);
  if(!product)continue;
  for(const offer of product.offers||[]){
   if(!offer.directStoreUrl||!safe(offer.url,c.store))continue;
   if(!offer.checkedAt || Date.now()-Date.parse(offer.checkedAt)>48*3600*1000)continue;
   if(sameDay.has(offer.url+'|'+c.code))continue;
   choices.push({url:offer.url,code:c.code,store:c.store,product:product.name,
      price:offer.price,offerCheckedAt:offer.checkedAt,sourceUrl:c.sourceUrl});
  }
 }
}
choices.sort((a,b)=>a.price-b.price);
let chosen=choices[0]||null;
mkdirSync(resolve(ROOT,'cart-tests/results'),{recursive:true});
writeFileSync(resolve(ROOT,'cart-tests/results/auto-pick.json'),JSON.stringify({at:new Date().toISOString(),candidate:chosen,candidatesConsidered:choices.length},null,2));
const gh=process.env.GITHUB_OUTPUT;
if(gh){
 appendFileSync(gh,'ready='+(chosen?'true':'false')+'\n');
 if(chosen){
   appendFileSync(gh,'url='+chosen.url+'\n');
   appendFileSync(gh,'code='+chosen.code+'\n');
   appendFileSync(gh,'product='+chosen.product.replace(/[\r\n]/g,' ')+'\n');
 }
}
console.log(chosen?'Selecionado para teste (sem comprar): '+chosen.product+' em '+chosen.store:
 'Sem cupom publicado recentemente + anúncio de loja direta compatível. Nenhum carrinho será aberto.');

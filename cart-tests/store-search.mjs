import {chromium} from 'playwright';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const base=new URL('../',import.meta.url);
const load=(p)=>JSON.parse(readFileSync(new URL(p,base),'utf8'));
const write=(p,v)=>writeFileSync(new URL(p,base),JSON.stringify(v,null,2)+'\n','utf8');
const catalog=load('monitor/catalog.json'),state=load('monitor/search_results.json');
const listingCoupons=load('monitor/listing_coupons.json');
const LIMIT=3;
const extra=(state.items||[]).filter(p=>p?.id&&!catalog.some(c=>c.id===p.id));
const allWatches=[...catalog,...extra];
const supported=allWatches.filter(p=>['Tecnologia','Games'].includes(p.category));
const cursor=Number.isInteger(state.freeCursor)&&supported.length?state.freeCursor%supported.length:0;
const selection=Array.from({length:Math.min(LIMIT,supported.length)},(_,i)=>supported[(cursor+i)%supported.length]);
const slug=t=>t.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export function digits(text){
 return [...String(text).toLowerCase().replace(/(\d+)\s+(tb|gb|mhz)\b/g,'$1$2').matchAll(/\b(\d+(?:tb|gb|mhz))\b/g)].map(x=>x[1]);
}
export function relevant(name,title){
 const a=slug(name).split('-').filter(x=>x.length>2),b=slug(title).split('-');
 const original=digits(name),found=digits(title);
 const category=slug(name);
 const headline=slug(title);
 if(category.startsWith('ram-')&&!/(?:^|-)(?:ram|memoria)(?:-|$)/.test(headline))return false;
 if(category.startsWith('ssd-')&&!/(?:^|-)ssd(?:-|$)/.test(headline))return false;
 if(category.includes('nvme')&&!headline.includes('nvme'))return false;
 if(category.includes('dualsense')){
   if(!headline.includes('dualsense')||!/(?:^|-)controle(?:-|$)/.test(headline))return false;
   if(/(?:^|-)(?:suporte|capa|case|analogico|analogo|peca|acessorio|botao|borracha|silicone|pelicula|dock|base|carregador|charging|grip|adesivo|skin|reparo)(?:-|$)/.test(headline))return false;
 }
 if(category.includes('5600')&&!headline.includes('5600'))return false;
 if(category.includes('so-dimm')&&!/(?:so[- ]?dimm|sodimm|notebook)/i.test(title))return false;
 if(original.some(v=>!found.includes(v)))return false;
 // Avoid mixing 1TB and 2TB products if query includes a capacity.
 if(original.some(v=>/tb|gb/.test(v))&&found.some(v=>/tb|gb/.test(v)&&!original.includes(v)))return false;
 const common=new Set(a.filter(x=>b.includes(x)));
 return common.size>=Math.min(a.length,2)||common.size/a.length>=0.6;
}
export function parseBRL(text){
 const hits=[];
 const rx=/R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{2})|\d+(?:,\d{2})?)/gi;
 for(const m of String(text).matchAll(rx)){
  const before=String(text).slice(Math.max(0,m.index-18),m.index);
  if(/\b\d{1,2}\s*x\s*(?:sem\s+juros\s*)?(?:de)?\s*$/i.test(before))continue;
  const n=Number(m[1].replace(/\./g,'').replace(',','.'));
  if(Number.isFinite(n)&&n>=30&&n<500000)hits.push(n);
 }
 if(!hits.length)return null;
 return Math.round(Math.min(...hits)*100)/100;
}
export function normalizeCards(cards,product){
 const out=new Map();
 for(const r of cards){
  if(!r||typeof r.title!=='string'||typeof r.url!=='string')continue;
  let u;try{u=new URL(r.url)}catch{continue}
  if(u.protocol!=='https:'||u.hostname!=='www.kabum.com.br'||!/^\/produto\/\d+/.test(u.pathname))continue;
  if(!relevant(product.name,r.title))continue;
  if(!r.text||!r.text.includes("R$"))continue;
  const value=parseBRL(r.text);
  if(value===null)continue;
  if(String(product.name).toLowerCase().includes('dualsense') && value<180)continue;
  const couponLabel=String(r.text).match(/(?:^|\s)Cupom\s+([A-Z][A-Z0-9_-]{4,21})(?=\s|$)/);
  const couponCode=couponLabel&&!['COPIAR','CUPONS','DESCONTO','ESGOTADO','ENCERRADO'].includes(couponLabel[1])?couponLabel[1]:null;
  out.set(u.href,{title:r.title.slice(0,170),price:value,couponCode,shop:'KaBuM!',url:u.href,
   source:'Página pública de busca KaBuM! (navegador)',checkedAt:new Date().toISOString(),
   directStoreUrl:true});
 }
 return [...out.values()].sort((a,b)=>a.price-b.price).slice(0,8);
}
async function extract(page){
 return page.evaluate(()=>{
  const anchors=[...document.querySelectorAll('a[href*="/produto/"]')].slice(0,180);
  const items=[];
  for(const a of anchors){
   const box=a.closest('article,li,[data-testid*="product"],[class*="productCard"],[class*="product-card"]')||a.parentElement?.parentElement;
   if(!box)continue;
   const heading=box.querySelector('h2,h3,[class*="nameCard"],[class*="productName"]');
   const title=(heading?.textContent||a.getAttribute('title')||a.querySelector('img')?.getAttribute('alt')||a.textContent||'').trim().replace(/\s+/g,' ');
   // Price must belong to THIS product anchor. Never use a broad parent card
   // that could include neighboring products or sidebar promotions.
   const text=(a.innerText||'').slice(0,1500);
   items.push({url:a.href,title,text});
  }
  return items;
 });
}
async function main(){
const perId=new Map((state.items||[]).map(p=>[p.id,p]));
let browser=null,scanned=0,accepted=0;
const previousCoupons=(listingCoupons.coupons||[]).filter(c=>c&&c.store==='KaBuM!'&&c.productUrl);
let nextCoupons=[...previousCoupons];
try{
 browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 const context=await browser.newContext({locale:'pt-BR',timezoneId:'America/Sao_Paulo',viewport:{width:1200,height:780}});
 for(const watch of selection){
  const searchTerm=watch.id==='dualsense'?'controle-dualsense-sony-original-ps5':slug(watch.name);
  const url='https://www.kabum.com.br/busca/'+searchTerm;
  const old=perId.get(watch.id)||{...watch,status:'pending',offers:[],history:[]};
  try{
   const page=await context.newPage();
   const response=await page.goto(url,{timeout:30000,waitUntil:'domcontentloaded'});
   if(!response||response.status()>=400)throw Error('Loja respondeu HTTP '+response?.status());
   await page.waitForTimeout(1900);
   const pageText=(await page.locator('body').innerText({timeout:5000})).slice(0,600);
   if(/verifique\s+que\s+voc[eê]\s+[eé]\s+humano|captcha|access denied|acesso negado/i.test(pageText))throw Error('Proteção antibot ou verificação humana');
   const parsed=normalizeCards(await extract(page),watch);
   if(parsed.length>=4){
      const counts=new Map();
      for(const o of parsed)counts.set(o.price,(counts.get(o.price)||0)+1);
      if(Math.max(...counts.values())/parsed.length>=0.75)
         throw Error('Valores repetidos de forma suspeita entre cartões diferentes; não serão publicados.');
   }
   await page.close();
   const other=(old.offers||[]).filter(o=>o.source!=='Página pública de busca KaBuM! (navegador)');
   nextCoupons=nextCoupons.filter(c=>c.productId!==watch.id);
   for(const offer of parsed.filter(o=>o.couponCode)){
     nextCoupons.push({store:'KaBuM!',code:offer.couponCode,sourceUrl:offer.url,productUrl:offer.url,
       productId:watch.id,availability:'publicado_na_fonte_oficial',checkoutValidated:false,
       lastSeen:new Date().toISOString(),firstSeen:new Date().toISOString(),rules:['cupom divulgado no anúncio específico'],
       matches:[{productId:watch.id,product:watch.name,status:'pode_ser_compativel_com_restricoes',
       why:'Código exibido no anúncio específico. Verificar elegibilidade no carrinho.',offer:{url:offer.url,listedPrice:offer.price,checkedAt:offer.checkedAt}}],
       discount:null,excerpt:'Cupom '+offer.couponCode+' divulgado na página pública de busca da loja.'});
   }
   if(parsed.length){
    const merged=new Map([...other,...parsed].filter(o=>o?.url).map(o=>[o.url,o]));
    old.offers=[...merged.values()].sort((a,b)=>a.price-b.price).slice(0,12);
    old.lastSuccessAt=new Date().toISOString();
    old.history=[...(old.history||[]),{at:old.lastSuccessAt,price:parsed[0].price,source:'KaBuM!'}].slice(-90);
    old.status='ok';old.errors=[];
   }else{
    old.offers=other;old.status=other.length?'ok':'no_results';
    old.errors=['Nenhum cartão de produto com preço confiável localizado nesta vitrine.'];
   }
   scanned++;accepted+=parsed.length;
   console.log('Loja: '+watch.name+' • cartões aceitos: '+parsed.length+' • '+(parsed[0]?.price??'sem preço confirmado'));
  }catch(e){
   old.errors=['Consulta a KaBuM!: '+String(e.message||e).slice(0,180)];
   old.checkedAt=new Date().toISOString();
   if(!(old.offers||[]).length)old.status='error';
   console.log('Loja: '+watch.name+' • indisponível: '+old.errors[0]);
  }
  old.id=watch.id;perId.set(watch.id,old);
  await new Promise(r=>setTimeout(r,600));
 }
 await context.close();
}finally{await browser?.close().catch(()=>{})}
state.items=allWatches.map(x=>perId.get(x.id)||{...x,status:'pending',offers:[],history:[]});
state.freeCursor=supported.length?(cursor+selection.length)%supported.length:0;
state.freeLastRun=new Date().toISOString();
state.freeAccepted=accepted;
state.freeScanned=scanned;
write('monitor/search_results.json',state);
listingCoupons.coupons=nextCoupons.filter(c=>Date.now()-Date.parse(c.lastSeen)<86400000).slice(-60);
listingCoupons.lastRun=new Date().toISOString();
write('monitor/listing_coupons.json',listingCoupons);
console.log(JSON.stringify({freeLastRun:state.freeLastRun,scanned,accepted,nextCursor:state.freeCursor}));
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))main().catch(e=>{console.error(e);process.exitCode=1});

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here=dirname(fileURLToPath(import.meta.url));
const resultsDir=join(here,'results');
mkdirSync(resultsDir,{recursive:true});

const requestedUrl=(process.env.PRODUCT_URL||'').trim();
const coupon=(process.env.COUPON_CODE||'TESTE20').trim();
const allowlist=['kabum.com.br','pichau.com.br','terabyteshop.com.br','netshoes.com.br','nike.com.br','centauro.com.br','mercadolivre.com.br','amazon.com.br','magazineluiza.com.br','sephora.com.br','epocacosmeticos.com.br','adidas.com.br','puma.com.br','hering.com.br'];
let server;
let url=requestedUrl;
let store='Simulação local';
if(url){
  const obj=new URL(url);
  const host=obj.hostname.toLowerCase();
  if(obj.protocol!=='https:'||obj.username||obj.password||!(allowlist.some(h=>host===h||host.endsWith('.'+h))))throw Error('Link fora das lojas permitidas.');
  store=host;
}else{
  server=createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(readFileSync(join(here,'demo-cart.html'),'utf8'))});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  url='http://127.0.0.1:'+server.address().port+'/';
}
const out={testedAt:new Date().toISOString(),store,productUrl:url,mode:requestedUrl?'real-store-experimental':'demo-only',
  status:'inconclusive',reason:null,before:null,after:null,discount:null,code:coupon,checkoutReached:false,
  evidence:'Cart UI only; no payment, no order, no login'};
let browser, page;
function parseCurrency(s){
 if(!s)return null;
 const str=String(s).replace(/\s/g,'').replace(/\u00a0/g,'');
 const hits=[...str.matchAll(/R\$\s*(\d[\d.,]*)/g)];
 if(!hits.length)return null;
 let v=hits.at(-1)[1];
 if(v.includes(','))v=v.replace(/\./g,'').replace(',','.');
 else if(v.split('.').length>2)v=v.replace(/\./g,'');
 const n=Number(v);
 return Number.isFinite(n)&&n>0&&n<1e7?Math.round(n*100)/100:null;
}
async function pick(locators){
 for(const loc of locators){
  try{if(await loc.count()&&await loc.first().isVisible({timeout:1800}))return loc.first()}catch{}
 }
 return null;
}
const report=()=>writeFileSync(join(resultsDir,'cart-result.json'),JSON.stringify(out,null,2));
try{
 browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 page=await browser.newPage({locale:'pt-BR',viewport:{width:1280,height:800}});
 page.setDefaultTimeout(6000);
 await page.goto(url,{waitUntil:'domcontentloaded',timeout:25000});
 const cookies=await pick([page.getByRole('button',{name:/aceitar todos|aceitar cookies|aceito/i}),page.locator('#onetrust-accept-btn-handler')]);
 if(cookies)await cookies.click({timeout:2500}).catch(()=>{});
 const add=await pick([page.getByRole('button',{name:/adicionar ao carrinho|adicionar à sacola|colocar no carrinho/i}),page.locator('[data-testid="add-to-cart-button"]')]);
 if(!add){out.status='unsupported';out.reason='Botão de adicionar ao carrinho não foi encontrado ou página bloqueada.';throw Error(out.reason)}
 await add.click({timeout:6000});
 await page.waitForTimeout(1200);
 const cart=await pick([page.getByRole('link',{name:/ver carrinho|ir para o carrinho|carrinho de compras/i}),page.locator('a[href*="/carrinho"]'),page.locator('a[href*="/cart"]')]);
 if(cart){await cart.click({timeout:5000}).catch(()=>{});await page.waitForTimeout(800)}
 // Some storefronts show a toast and cart counter but no accessible cart link.
 // Navigate to the documented basket route, never to payment or order submission.
 if(store==='www.kabum.com.br'&&page.url().includes('/produto/')){
   await page.goto('https://www.kabum.com.br/carrinho',{waitUntil:'domcontentloaded',timeout:25000}).catch(()=>{});
   await page.waitForTimeout(1200);
 }
 out.cartPageUrl=page.url();
 const couponInput=await pick([page.getByRole('textbox',{name:/cupom|c[oó]digo promocional|c[oó]digo de desconto/i}),page.locator('input[placeholder*="upom"]'),page.locator('input[name*="coupon"]'),page.locator('#coupon')]);
 if(!couponInput){
  const toggle=await pick([page.getByRole('button',{name:/cupom|c[oó]digo promocional/i}),page.getByText(/adicionar cupom|tenho um cupom|usar cupom|inserir cupom|c[oó]digo de desconto/i)]);
  if(toggle)await toggle.click({timeout:3000}).catch(()=>{});
 }
 let input=await pick([page.getByRole('textbox',{name:/cupom|c[oó]digo promocional|c[oó]digo de desconto/i}),page.locator('input[placeholder*="upom"]'),page.locator('input[name*="coupon"]'),page.locator('#coupon')]);
 if(!input && store==='www.kabum.com.br' && page.url().startsWith('https://www.kabum.com.br/carrinho')){
   const continueButton=await pick([page.getByRole('button',{name:/^continuar$/i})]);
   if(continueButton){
     await continueButton.click({timeout:5000}).catch(()=>{});
     await page.waitForTimeout(1500);
     out.nextStepUrl=page.url();
     // Never submit any login, address, payment, review or place-order form.
     input=await pick([page.getByRole('textbox',{name:/cupom|c[oó]digo promocional|c[oó]digo de desconto/i}),
       page.locator('input[placeholder*="upom"]'),page.locator('input[name*="coupon"]')]);
   }
 }

 if(!input){
   out.status='unsupported';
   out.reason='Campo de cupom indisponível antes de login/endereço: '+page.url();
   throw Error(out.reason);
 }
 const sum=async()=>{
  const els=[page.locator('#total'),page.locator('[data-testid="cart-total"]'),page.locator('[data-testid="order-total"]'),page.locator('[data-testid="total-price"]'),page.locator('[class*="grand-total"]'),page.locator('[class*="order-total"]'),page.locator('[class*="total-price"]')];
  for(const loc of els){
   try{const count=Math.min(await loc.count(),8);for(let i=0;i<count;i++){const t=await loc.nth(i).innerText({timeout:1800});const p=parseCurrency(t);if(p!==null)return p}}catch{}
  }
  return null;
 };
 const before=await sum();out.before=before;
 await input.fill(coupon);
 const apply=await pick([page.getByRole('button',{name:/aplicar cupom|aplicar|validar cupom|utilizar cupom/i}),page.locator('#apply')]);
 if(!apply){out.status='unsupported';out.reason='Não foi encontrado botão para aplicar cupom.';throw Error(out.reason)}
 await apply.click({timeout:6000});
 await page.waitForTimeout(1800);
 const after=await sum();out.after=after;
 const messages=(await page.locator('[role="status"],[role="alert"],[class*="error"],[class*="success"]').allInnerTexts().catch(()=>[])).join(' ').slice(0,600);
 const rejected=/cupom\s+(inv[aá]lido|expirado|esgotado|n[aã]o\s+aplic[aá]vel)|c[oó]digo\s+(inv[aá]lido|incorreto)/i.test(messages);
 if(rejected){out.status='rejected';out.reason=messages.slice(0,300)||'Cupom rejeitado';}
 else if(before!==null&&after!==null&&before>after){out.status='applied_in_cart';out.discount=Math.round((before-after)*100)/100;out.reason='Total exibido no carrinho diminuiu após a aplicação. Ainda não garante reserva do cupom até o pagamento.';}
 else{out.status='inconclusive';out.reason='Cupom enviado, mas não foi observada redução verificável do total: '+messages.slice(0,150)}
}catch(e){if(out.status==='inconclusive')out.reason=String(e.message||e).slice(0,300);}
finally{
 if(page)await page.screenshot({path:join(resultsDir,'cart-evidence.png'),fullPage:false,timeout:3000}).catch(()=>{});
 await browser?.close().catch(()=>{});
 if(server)server.close();
 report();
 console.log(JSON.stringify(out,null,2));
 if(out.mode==='demo-only'){
 const correct=coupon.toUpperCase()==='TESTE20'
   ?out.status==='applied_in_cart'&&out.discount===79.98
   :out.status==='rejected'&&out.after===399.9;
 if(!correct)process.exitCode=1;
}
}

import {readFileSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {candidates} from './candidate-core.mjs';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const load=p=>JSON.parse(readFileSync(resolve(ROOT,p),'utf8'));
const coupons=load('monitor/coupons.json');
const listing=load('monitor/listing_coupons.json');
coupons.coupons=[...(coupons.coupons||[]),...(listing.coupons||[])];
const searches=load('monitor/search_results.json');
const previous=load('monitor/cart_checks.json');
const choices=candidates(coupons,searches,previous);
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

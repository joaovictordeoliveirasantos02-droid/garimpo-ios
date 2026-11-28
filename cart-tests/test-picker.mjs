import test from 'node:test';
import assert from 'node:assert/strict';
import {validMerchantUrl,candidates} from './candidate-core.mjs';
const now=Date.parse('2026-11-28T11:00:00Z');
const src={coupons:[{store:'KaBuM!',code:'OFERTA20',checkoutValidated:false,availability:'publicado_na_fonte_oficial',lastSeen:'2026-11-28T10:45:00Z',matches:[{productId:'ssd',status:'compatibilidade_nao_comprovada'}]}]};
const products={items:[{id:'ssd',name:'SSD 1TB',offers:[{price:299,store:'KaBuM!',url:'https://www.kabum.com.br/produto/1000',checkedAt:'2026-11-28T10:50:00Z',directStoreUrl:true}]}]};
test('encontra um par produto/cupom/loja recente',()=>assert.equal(candidates(src,products,{checks:[]},now).length,1));
test('não cruza outra loja com cupom KaBuM',()=>{
 const copy=structuredClone(products);copy.items[0].offers[0].url='https://www.nike.com.br/produto/1';
 assert.equal(candidates(src,copy,{checks:[]},now).length,0);
});
test('não testa anúncio Google sem URL direta',()=>{
 const copy=structuredClone(products);copy.items[0].offers[0].directStoreUrl=false;
 assert.equal(candidates(src,copy,{checks:[]},now).length,0);
});
test('não repete par no mesmo dia',()=>assert.equal(candidates(src,products,{checks:[{url:'https://www.kabum.com.br/produto/1000',code:'OFERTA20',testedAt:'2026-11-28T09:00:00Z'}]},now).length,0));
test('recusa códigos expirados, fontes antigas e URL perigosa',()=>{
 const copy=structuredClone(src);copy.coupons[0].expiresAt='2026-11-27';
 assert.equal(candidates(copy,products,{checks:[]},now).length,0);
 assert.equal(validMerchantUrl('https://kabum.com.br.evil.test/x','KaBuM!'),false);
 assert.equal(validMerchantUrl('https://www.kabum.com.br/\nFOO=bar','KaBuM!'),false);
});

test('cupom vinculado a produto específico não é testado em outro SKU',()=>{
 const x=structuredClone(src);x.coupons[0].productUrl='https://www.kabum.com.br/produto/9999';
 assert.equal(candidates(x,products,{checks:[]},now).length,0);
 x.coupons[0].productUrl='https://www.kabum.com.br/produto/1000';
 assert.equal(candidates(x,products,{checks:[]},now).length,1);
});

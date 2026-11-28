import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBRL,relevant,normalizeCards,digits} from './store-search.mjs';
test('preço em reais e parcelamento',()=>{
 assert.equal(parseBRL('R$ 599,00 No PIX ou 10x de R$ 66,55'),599);
 assert.equal(parseBRL('R$ 650,00 R$ 559,90 no pix ou 10x de R$ 62,00'),559.90);
 assert.equal(parseBRL('Sem preço'),null);
});
test('filtro de capacidade',()=>{
 assert.equal(relevant('SSD NVMe 1TB','SSD Kingston NV3 1TB NVMe'),true);
 assert.equal(relevant('SSD NVMe 1TB','SSD Kingston NV3 2TB NVMe'),false);
 assert.equal(relevant('RAM DDR5 16GB SO-DIMM 5600','SSD 16GB DDR5'),false);
});
test('só link de anúncio KaBuM!',()=>{
 const p={name:'SSD NVMe 1TB'};
 const c=[
  {title:'SSD NVMe 1TB',text:'R$ 490,00',url:'https://www.kabum.com.br/produto/12345'},
  {title:'SSD NVMe 1TB',text:'R$ 220,00',url:'https://malware.example/produto/12345'},
  {title:'SSD NVMe 2TB',text:'R$ 200,00',url:'https://www.kabum.com.br/produto/22222'}
 ];
 assert.equal(normalizeCards(c,p).length,1);
});

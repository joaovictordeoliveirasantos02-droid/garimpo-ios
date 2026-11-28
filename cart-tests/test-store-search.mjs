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

test('controle completo não aceita capa, dock ou analógico',()=>{
 const p={name:'Controle DualSense PS5'};
 const cards=[
 {title:'Dock Base Carregador de Controle DualSense PS5',text:'R$ 59,90',url:'https://www.kabum.com.br/produto/101'},
 {title:'Analógico Hall Effect DualSense PS5 Controle',text:'R$ 39,99',url:'https://www.kabum.com.br/produto/102'},
 {title:'Controle Sony DualSense Sem Fio PS5 Original',text:'R$ 349,90',url:'https://www.kabum.com.br/produto/103'}
 ];
 const filtered=normalizeCards(cards,p);
 assert.equal(filtered.length,1);
 assert.equal(filtered[0].price,349.9);
});
test('memória SO-DIMM não mistura DIMM de desktop nem SSD SATA com NVMe',()=>{
 assert.equal(relevant('RAM DDR5 16GB SO-DIMM 5600','Memória RAM Kingston Fury Beast 16GB 5600 DDR5 DIMM desktop'),false);
 assert.equal(relevant('RAM DDR5 16GB SO-DIMM 5600','Memória RAM Notebook ADATA DDR5 16GB 5600 SO-DIMM'),true);
 assert.equal(relevant('SSD NVMe 1TB','SSD 1TB M.2 SATA'),false);
});

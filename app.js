
'use strict';
const REPO='joaovictordeoliveirasantos02-droid/garimpo-ios';
const DATA_ROOT='https://raw.githubusercontent.com/'+REPO+'/main/public-data/';
const KEY='garimpo-ios-v1-products';
const $=id=>document.getElementById(id);
const categories=['Todos','Tecnologia','Games','Perfumes','Moda','Outros'];
const samples=[['RAM DDR5 16GB SO-DIMM','Tecnologia',null],['SSD NVMe 1TB','Tecnologia',null],['SSD NVMe 2TB','Tecnologia',null],['Controle DualSense PS5','Games',null],['Montblanc Explorer','Perfumes',400],['Versace Eros','Perfumes',400],['Lattafa Asad','Perfumes',400],['Armaf Club de Nuit Intense Man','Perfumes',400],['Montblanc Legend Spirit','Perfumes',400],['Tênis Nike / Adidas / Puma 43','Moda',null],['Polos premium G/GG','Moda',180],['Bermudas de linho','Moda',180],['Meias kit 3 pares','Moda',60]];
function seed(){return samples.map((s,i)=>({id:'s'+i,name:s[0],category:s[1],target:s[2],url:'',history:[]}))}
function validList(a){return Array.isArray(a)&&a.every(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&Array.isArray(p.history))}
function load(){try{let s=localStorage.getItem(KEY);if(s!==null){let a=JSON.parse(s);if(validList(a))return a}}catch(e){console.warn(e)}return seed()}
let data=load(),filter='Todos',editingId=null,pricingId=null,cloud=[],discoveries=[];
function persist(){try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){toast('Falha ao salvar. Faça backup.')}}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function brl(v){return v==null?'—':new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v)}
function money(raw){let s=String(raw).trim();if(!s)return null;s=s.replace(/\s|R\$/gi,'');if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');let n=Number(s);if(!Number.isFinite(n)||n<=0||n>1e9)throw Error('Preço inválido.');return Math.round(n*100)/100}
function last(p){return p.history.length?p.history[p.history.length-1].price:null}
function notify(p){let v=last(p);if(v===null)return 'Ainda sem preços';if(p.target!=null&&v<=p.target)return '🎯 Meta atingida';if(p.history.length>1&&v<p.history[p.history.length-2].price)return '↘ Preço caiu';return 'Preço registrado'}
let toastTimer;function toast(s){let t=$('toast');t.textContent=s;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3500)}
function cloudMatch(p){return discoveries.find(c=>c.name.toLowerCase()===p.name.toLowerCase()) || (p.url ? cloud.find(c=>c.url&&c.url.replace(/\/$/,'')===p.url.replace(/\/$/,'')) : null)}
function render(){let search=$('search').value.toLocaleLowerCase('pt-BR');$('count').textContent=data.length;$('at-target').textContent=data.filter(p=>p.target!=null&&last(p)!=null&&last(p)<=p.target).length;$('drops').textContent=data.filter(p=>p.history.some((v,i)=>i>0&&v.price<p.history[i-1].price)).length;$('categories').innerHTML=categories.map(c=>'<button data-cat="'+c+'" class="'+(c===filter?'active':'')+'">'+c+'</button>').join('');let visible=data.filter(p=>(filter==='Todos'||filter===p.category)&&p.name.toLocaleLowerCase('pt-BR').includes(search));$('cards').innerHTML=visible.length?visible.map(p=>{let c=cloudMatch(p);let discovered=c&&Array.isArray(c.offers);let best=discovered&&c.offers.length?c.offers[0]:null;let cloudText=discovered?'🔎 '+(best?brl(best.price)+' • '+best.shop:'Busca '+(c.status==='pending'?'pendente':c.status==='error'?'sem resultado verificável':'sem ofertas')):c?'☁ '+(c.status==='ok'?brl(c.price)+' • '+(c.checkedAt||''):c.status==='error'?'Erro de leitura':'Aguardando consulta'):'🔎 Aguardando busca';let domain='Sem link';try{if(p.url)domain=new URL(p.url).hostname}catch(e){}return '<article class="product-card"><div class="cat">'+esc(p.category)+'</div><h3>'+esc(p.name)+'</h3><div class="shop">'+esc(domain)+'</div><div class="status">'+esc(notify(p))+'<br>'+esc(cloudText)+'</div><div class="prices"><div><small>Último preço manual</small><b>'+brl(last(p))+'</b></div><div><small>Preço-alvo</small><b class="target">'+brl(p.target)+'</b></div></div><div class="actions"><button data-act="price" data-id="'+esc(p.id)+'">＋ Preço</button><button data-act="history" data-id="'+esc(p.id)+'">Histórico</button><button data-act="monitor" data-id="'+esc(p.id)+'">🔎 Buscar pelo nome</button></div><div class="more-actions"><button data-act="edit" data-id="'+esc(p.id)+'">Editar</button>'+(best?'<a href="'+esc(best.url)+'" target="_blank" rel="noopener">Melhor oferta ↗</a>':p.url?'<a href="'+esc(p.url)+'" target="_blank" rel="noopener">Ver loja ↗</a>':'<span></span>')+'<button class="delete" data-act="delete" data-id="'+esc(p.id)+'">Excluir</button></div></article>'}).join(''):'<div class="empty">Nenhum produto neste filtro.</div>'}
function edit(id){editingId=id;let p=data.find(x=>x.id===id);$('editor-title').textContent=p?'Editar produto':'Novo produto';$('name').value=p?p.name:'';$('category').value=p?p.category:'Tecnologia';$('target').value=p&&p.target!=null?String(p.target).replace('.',','):'';$('url').value=p?p.url:'';$('editor').showModal()}
function price(id){pricingId=id;let p=data.find(x=>x.id===id);$('price-title').textContent=p?p.name:'Preço';$('price').value='';$('shop').value='';$('price-dialog').showModal()}
function history(id){let p=data.find(x=>x.id===id);if(!p)return;$('history-title').textContent=p.name;$('history-content').innerHTML=p.history.length?p.history.slice().reverse().map(h=>'<div class="history-row"><div>'+esc(new Date(h.at).toLocaleString('pt-BR'))+'<small>'+esc(h.shop||'Registro manual')+'</small></div><b>'+brl(h.price)+'</b></div>').join(''):'<p>Nenhum registro.</p>';$('history-dialog').showModal()}
function monitor(id){
 let p=data.find(x=>x.id===id);if(!p)return;
 let payload=JSON.stringify({name:p.name,category:p.category,target:p.target});
 let title='[Garimpo] Buscar '+p.name;
 let body='Buscar ofertas automaticamente pelo NOME do produto, sem link de loja.\n\nGARIMPO_SEARCH_START\n'+payload+'\nGARIMPO_SEARCH_END\n\nA solicitação e o nome do produto ficam públicos no GitHub.';
 window.open('https://github.com/'+REPO+'/issues/new?title='+encodeURIComponent(title)+'&body='+encodeURIComponent(body),'_blank','noopener');
 toast('Confirme a inclusão da busca no GitHub. Produtos da lista inicial já estão cadastrados.');
}
$('cards').addEventListener('click',e=>{let b=e.target.closest('[data-act]');if(!b)return;let id=b.dataset.id;switch(b.dataset.act){case 'edit':edit(id);break;case 'price':price(id);break;case 'history':history(id);break;case 'monitor':monitor(id);break;case 'delete':{let p=data.find(x=>x.id===id);if(p&&confirm('Excluir '+p.name+'?')){data=data.filter(x=>x.id!==id);persist();render();toast('Produto excluído localmente. Monitoramento na nuvem, se ativo, permanece até ser removido do GitHub.')}break;}}});
$('categories').addEventListener('click',e=>{let b=e.target.closest('[data-cat]');if(b){filter=b.dataset.cat;render()}});
$('search').addEventListener('input',render);$('add-main').onclick=$('add-small').onclick=()=>edit(null);
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$('guide').onclick=()=>$('install-dialog').showModal();
$('product-form').addEventListener('submit',e=>{e.preventDefault();try{let name=$('name').value.trim();if(!name)throw Error('Informe o nome.');let t=money($('target').value),url=$('url').value.trim();if(url&&!/^https:\/\/[^/]+/i.test(url))throw Error('Use um link HTTPS.');if(editingId){let p=data.find(x=>x.id===editingId);Object.assign(p,{name,category:$('category').value,target:t,url})}else data.unshift({id:globalThis.crypto?.randomUUID?.()||String(Date.now()),name,category:$('category').value,target:t,url,history:[]});persist();render();$('editor').close();toast('Produto salvo!')}catch(ex){toast(ex.message)}});
$('price-form').addEventListener('submit',e=>{e.preventDefault();try{let p=data.find(x=>x.id===pricingId),v=money($('price').value);if(!p||v===null)throw Error('Digite o preço.');let before=last(p);p.history.push({price:v,shop:$('shop').value.trim(),at:new Date().toISOString()});persist();render();$('price-dialog').close();toast(p.target!=null&&v<=p.target?'🎯 Meta atingida!':before!=null&&v<before?'Preço caiu!':'Preço registrado!')}catch(ex){toast(ex.message)}});
$('export').onclick=$('export-top').onclick=()=>{let b=new Blob([JSON.stringify({version:1,products:data},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='garimpo-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
$('import').onclick=()=>$('import-file').click();$('import-file').onchange=async e=>{try{let x=JSON.parse(await e.target.files[0].text());if(!validList(x.products))throw Error('Arquivo inválido.');if(confirm('Substituir seus produtos pelos dados do backup?')){data=x.products;persist();render();toast('Backup importado.')}}catch(ex){toast('Falha ao importar: '+ex.message)}e.target.value=''};
async function refreshCloud(){
 try{
  const [a,b]=await Promise.all([fetch(DATA_ROOT+'latest.json?t='+Date.now(),{cache:'no-store'}),fetch(DATA_ROOT+'search_results.json?t='+Date.now(),{cache:'no-store'})]);
  if(!a.ok||!b.ok)throw Error('dados indisponíveis');
  const [links,names]=await Promise.all([a.json(),b.json()]);
  cloud=Array.isArray(links.items)?links.items:[];
  discoveries=Array.isArray(names.items)?names.items:[];
  $('cloud-info').textContent='Buscas por nome: '+discoveries.length+' produtos • Última rotina: '+(names.lastRun?new Date(names.lastRun).toLocaleString('pt-BR'):'ainda não executada')+'. Os horários são aproximados.';
  $('cloud-list').innerHTML=discoveries.length?discoveries.map(p=>{
   let offers=Array.isArray(p.offers)?p.offers:[];
   return '<article class="product-card"><div class="cat">'+esc(p.category||'Produto')+'</div><h3>'+esc(p.name)+'</h3><div class="status">'+(offers.length?'🔎 '+offers.length+' ofertas registradas':'🔎 '+(p.status==='pending'?'Na fila de pesquisa':p.status==='error'?'Consulta falhou':'Ainda sem resultados confirmados'))+'</div>'+offers.slice(0,4).map(o=>'<div class="history-row"><div>'+esc(o.shop)+'<small>'+esc(o.title||'')+'</small><small>'+esc(o.checkedAt||'')+'</small></div><div><b>'+brl(o.price)+'</b><br><a target="_blank" rel="noopener" href="'+esc(o.url)+'">Ver ↗</a></div></div>').join('')+'<div class="fineprint">Meta: '+brl(p.target)+' • '+(p.lastSuccessAt?'Última oferta confirmada em '+esc(p.lastSuccessAt):'Sem preços confirmados')+(p.status==='error'?'<br>Última pesquisa falhou; ofertas anteriores podem estar desatualizadas.':'')+'</div></article>';
  }).join(''):'<div class="empty">Busca automática cadastrada, mas ainda não há execução. Veja GitHub Actions.</div>';
  render();
 }catch(e){$('cloud-info').textContent='Ainda sem dados do monitoramento na nuvem. Verifique o GitHub Actions.';render();}
}
$('refresh-cloud').onclick=refreshCloud;

async function refreshCoupons(){
 const info=$('coupons-info'),list=$('coupons-list');
 if(!info||!list)return;
 try{
  const [r,l]=await Promise.all([
    fetch(DATA_ROOT+'coupons.json?t='+Date.now(),{cache:'no-store'}),
    fetch(DATA_ROOT+'listing_coupons.json?t='+Date.now(),{cache:'no-store'})]);
  if(!r.ok||!l.ok)throw new Error('Dados de cupons indisponíveis');
  const [payload,listing]=await Promise.all([r.json(),l.json()]);
  const all=[...(Array.isArray(listing.coupons)?listing.coupons:[]),...(Array.isArray(payload.coupons)?payload.coupons:[])];
  const sourceCount=(Array.isArray(payload.sources)?payload.sources.length:0)+(listing.lastRun?1:0);
  const official=all.filter(x=>x.availability==='publicado_na_fonte_oficial'&&x.checkoutValidated===false);
  const possible=official.filter(x=>Array.isArray(x.matches)&&x.matches.some(m=>m.status!=='excluido_por_marca'));
  info.textContent=(payload.lastRun?'Última checagem: '+new Date(payload.lastRun).toLocaleString('pt-BR'):'Ainda sem primeira checagem')+' • '+sourceCount+' fontes consultadas • '+official.length+' códigos publicados • '+possible.length+' com possíveis aplicações. Cupons de anúncios também são apenas candidatos; o teste no carrinho aparece no painel.';
  list.innerHTML=all.length?all.slice(0,75).map(c=>{
   const ok=c.availability==='publicado_na_fonte_oficial',rules=Array.isArray(c.rules)?c.rules:[];
   const matches=Array.isArray(c.matches)?c.matches.filter(m=>m.status!=='excluido_por_marca'):[];
   const matchHtml=matches.slice(0,5).map(m=>{
    const note=m.status==='pode_ser_compativel_com_restricoes'?'Elegibilidade restrita':'Compatibilidade não confirmada';
    return '<div class="history-row"><div><b>'+esc(m.product)+'</b><small>'+esc(note)+'</small>'+(m.offer?'<small>Oferta publicada: '+brl(m.offer.listedPrice)+'</small>':'')+'</div></div>';
   }).join('');
   return '<article class="product-card"><div class="cat">'+esc(c.store)+' • '+(ok?'🟡 Encontrado na fonte':'⚪ Não confirmado atualmente')+'</div><h3>'+esc(c.code)+'</h3><div class="status">'+(c.discount?esc(c.discount.kind==='percent'?c.discount.value+'% informado':'R$ '+c.discount.value+' informado')+'<br>':'')+'<small>Não testado no carrinho</small></div><p class="fineprint">'+esc(rules.length?'Regras identificadas: '+rules.join(', '):'Regras completas ainda não identificadas')+'</p><p class="fineprint">Visto: '+esc(c.lastSeen||'sem data')+(c.expiresAt?' • validade informada: '+esc(c.expiresAt):'')+'</p><div class="status">Possíveis produtos da sua lista: '+matches.length+'</div>'+matchHtml+'<div class="actions"><a target="_blank" rel="noopener" href="'+esc(c.sourceUrl)+'">Fonte oficial ↗</a><button data-copy="'+esc(c.code)+'">Copiar código</button></div></article>';
  }).join(''):'<div class="empty">Nenhum código identificável nas fontes consultadas até agora. Isso não prova que não existam cupons disponíveis.</div>';
 }catch(e){info.textContent='Não foi possível consultar o arquivo de cupons. A rotina ainda pode não ter executado ou a publicação pode estar indisponível.';list.innerHTML='';}
}
$('refresh-coupons')?.addEventListener('click',refreshCoupons);
$('coupons-list')?.addEventListener('click',e=>{
 const el=e.target.closest('[data-copy]');if(!el)return;
 const code=el.dataset.copy;
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(code).then(()=>toast('Código copiado (ainda não validado no carrinho).')).catch(()=>toast('Não foi possível copiar.'));
 else toast('Copie manualmente: '+code);
});


async function refreshIntegrationStatus(){
  const apify=$('apify-info'),cart=$('cart-auto-info');
  try{
    const r=await fetch(DATA_ROOT+'apify_status.json?t='+Date.now(),{cache:'no-store'});
    if(!r.ok)throw Error();
    const d=await r.json();
    if(apify){
      if(!d.enabled)apify.textContent='Apify (Google Shopping): pronto no GitHub, mas sem chave autorizada. Nenhuma consulta paga executada.';
      else apify.textContent='Apify: '+(d.status==='ok'?d.acceptedOffers+' anúncios aceitos na última execução':d.status==='erro'?'falha na consulta':'consulta agendada')+' • '+(d.lastAttempt?new Date(d.lastAttempt).toLocaleString('pt-BR'):'sem data')+'. Os preços são anúncios, não valores finais.';
    }
  }catch(e){if(apify)apify.textContent='Status do Apify ainda não disponível.'}
  try{
    const r=await fetch(DATA_ROOT+'cart_checks.json?t='+Date.now(),{cache:'no-store'});
    if(!r.ok)throw Error();
    const d=await r.json(),one=Array.isArray(d.checks)&&d.checks.length?d.checks[0]:null;
    if(cart)cart.textContent=one?
      'Último carrinho real: '+one.product+' • '+one.store+' • '+(one.status==='applied_in_cart'?'desconto observado de '+brl(one.discount):one.status==='rejected'?'cupom rejeitado':'não confirmado ('+one.status+')')+' • '+new Date(one.testedAt).toLocaleString('pt-BR')+'. Nunca finaliza pedidos.':
      'Teste automático de carrinho: '+(d.lastRun?'última busca de candidatos em '+new Date(d.lastRun).toLocaleString('pt-BR'):'ainda não executado')+' • nenhum cupom e oferta compatíveis confirmados.';
  }catch(e){if(cart)cart.textContent='Status do teste automático de carrinho ainda não disponível.'}
}
$('refresh-cloud')?.addEventListener('click',refreshIntegrationStatus);
$('refresh-coupons')?.addEventListener('click',refreshIntegrationStatus);

render();refreshCloud();refreshCoupons();refreshIntegrationStatus();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline indisponível:',e));

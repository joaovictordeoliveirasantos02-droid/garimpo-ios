import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
const base=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const load=p=>JSON.parse(readFileSync(resolve(base,p),'utf8'));
const prev=load('monitor/cart_checks.json');
const pick=load('cart-tests/results/auto-pick.json');
let sample=null;
try{sample=load('cart-tests/results/cart-result.json')}catch{}
const result=pick.candidate?
 {testedAt:sample?.testedAt||new Date().toISOString(),
  store:pick.candidate.store,product:pick.candidate.product,code:pick.candidate.code,url:pick.candidate.url,
  status:sample?.status||'erro_na_execucao',reason:(sample?.reason||'O navegador não retornou resultado').slice(0,300),
  before:sample?.before??null,after:sample?.after??null,discount:sample?.discount??null,
  verification:'Automação experimental de carrinho; não implica disponibilidade até o pagamento.'}
 :null;
const record={
 lastRun:new Date().toISOString(),
 status:result?(result.status==='applied_in_cart'?'desconto_detectado':result.status):'sem_candidatos',
 message:result?result.reason:'Não havia cupom recente e anúncio correspondente com link direto da mesma loja.',
 checks:result?[result,...(prev.checks||[])].slice(0,30):(prev.checks||[]).slice(0,30)
};
writeFileSync(resolve(base,'monitor/cart_checks.json'),JSON.stringify(record,null,2)+'\n');
console.log(JSON.stringify({status:record.status,checked:!!result}));

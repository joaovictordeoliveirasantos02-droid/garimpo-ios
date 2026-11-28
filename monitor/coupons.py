#!/usr/bin/env python3
"""Official-source coupon watcher for Garimpo.

IMPORTANT: A code seen on a merchant's page is not checkout-validated.
No passwords, cart automation, CAPTCHAs, or claims of confirmed eligibility.
"""
import datetime as dt
import html
import json
import re
import time
import unicodedata
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

from check_prices import get, now, send_telegram

BASE=Path(__file__).resolve().parent
COUPONS=BASE/"coupons.json"
CATALOG=BASE/"catalog.json"
SEARCH=BASE/"search_results.json"
SOURCES=[
    {"store":"KaBuM!","url":"https://www.kabum.com.br/hotsite/cupons/","type":"tech"},
    {"store":"Netshoes","url":"https://www.netshoes.com.br/cupom-netshoes","type":"fashion"},
    {"store":"Nike","url":"https://www.nike.com.br/hotsite/cupom-nike","type":"nike"},
    {"store":"Nike","url":"https://www.nike.com.br/hotsite/ofertas","type":"nike"},
    {"store":"Pichau","url":"https://www.pichau.com.br/promocao/cupons","type":"tech"},
    {"store":"Pichau","url":"https://www.pichau.com.br/destaques","type":"tech"},
    {"store":"Mercado Livre","url":"https://www.mercadolivre.com.br/ofertas/cupons","type":"market"},
    {"store":"Netshoes","url":"https://www.netshoes.com.br/institucional/regulamentos","type":"fashion"},
    {"store":"Sephora","url":"https://www.sephora.com.br/cupom-de-desconto.html","type":"perfume"},
]
EXCLUDE={"CUPOM","CUPONS","DESCONTO","DESCONTOS","CODIGO","CÓDIGO","PROMOCAO",
         "PROMOÇÃO","PROMOCOES","PROMOÇÕES","COPIAR","CONFIRA","PRODUTOS",
         "PRODUTO","OFERTAS","OFERTA","VALIDE","VÁLIDO","VALIDO","VÁLIDA",
         "VALIDA","PARA","COMPRAR","SELECIONADOS","ESPECIAL","RESGATAR",
         "PROMOCIONAL","PAGAMENTO","APLICAR","DESTAQUE","CONFERIR","PRIMEIRA",
         "COMPRA","PRIMEIRO","GANHE","VEJA","TODOS","INATIVO","ESGOTADO",
         "INFORMAÇÕES","INFORMACOES","ACESSAR","DESCOBRIR","REGULAMENTO",
         "QUERO","GARANTA","DESCONTAR","GANHAR","ADICIONAL","MAIS","NINJA",
         "AQUI","NOSSO","NOSSA","OFICIAL","LOJA","NOVO","AGORA"}
RULES=[
    ("primeira compra",r"primeira\s+compra|primeiro\s+pedido"),
    ("exclusivo do app",r"\b(?:somente|apenas|exclusivo)\s+(?:no|do)\s+app\b|\bapp\s+(?:exclusivo|only)\b"),
    ("produtos selecionados",r"\b(?:produtos?|itens?)\s+(?:selecionados?|participantes?|da lista)\b"),
    ("uso limitado",r"\b(?:limitad[oa]s?\s+(?:a|por|de)|enquanto\s+durarem?\s+(?:os?\s+)?(?:estoques?|cupons?))\b"),
    ("não cumulativo",r"n[aã]o\s+(?:s[aã]o\s+)?cumulativ"),
    ("membros cadastrados",r"\b(?:adiclub|membros?\s+(?:cadastrados?|do clube))\b"),
]
class Visible(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts=[]
        self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ("script","style","svg","noscript","template"):self.skip+=1
        if self.skip:return
        if tag in ("p","div","span","li","h1","h2","h3","h4","br","section","article","button","a"):
            self.parts.append(" ")
        for k,v in attrs:
            if k in ("alt","title","aria-label") and v:self.parts.append(" "+v+" ")
    def handle_endtag(self,tag):
        if tag in ("script","style","svg","noscript","template") and self.skip:self.skip-=1
        if not self.skip:self.parts.append(" ")
    def handle_data(self,data):
        if not self.skip:self.parts.append(data)
def flat_html(doc):
    p=Visible()
    p.feed(doc)
    text=html.unescape("".join(p.parts))
    return re.sub(r"\s+"," ",text).strip()[:500000]
def extract_codes(text):
    # A code needs an explicit coupon-context keyword on the official page.
    # Prefer an uppercase coupon code (exact typography from merchant page).
    # Never reinterpret ordinary lower-case Portuguese words as coupon codes.
    patterns=[
        re.compile(r"(?i:\b(?:USE|UTILIZE|APLIQUE|INSIRA)\s+(?:O\s+)?(?:C[ÓO]DIGO|CUPOM)\s*[:\-–]?\s*)([A-Z][A-Z0-9_-]{4,21})\b"),
        re.compile(r"(?i:\bC[ÓO]DIGO\s+(?:DO\s+)?CUPOM\s*[:\-–]\s*)([A-Z][A-Z0-9_-]{4,21})\b"),
        re.compile(r"(?i:\bCUPOM\s*[:\-–]\s*)([A-Z][A-Z0-9_-]{4,21})\b"),
        re.compile(r"(?i:\bCUPOM\s+)([A-Z][A-Z0-9_-]*\d[A-Z0-9_-]*)\b"),
        re.compile(r"\b([A-Z][A-Z0-9_-]{4,21})\s+(?i:COPIAR\s+(?:C[ÓO]DIGO|CUPOM))\b"),
    ]
    found={}
    for pattern in patterns:
        for match in pattern.finditer(text):
            raw_code=match.group(1).strip("-_")
            if raw_code != raw_code.upper() or not re.search(r"[A-Z]",raw_code):
                continue
            code=raw_code
            if code in EXCLUDE or len(code)<5 or not re.fullmatch(r"[A-Z0-9_-]{5,22}",code):
                continue
            # Restrict to explicit coupon label and immediate context only.
            left=max(0,match.start()-90);right=min(len(text),match.end()+230)
            excerpt=text[left:right].strip()
            if re.search(r"(?:cupom|c[oó]digo)\s+(?:inv[aá]lido|expirado|esgotado|encerrado)",excerpt,re.I):
                continue
            attrs={"code":code,"excerpt":excerpt[:320],"discount":None,"rules":[],"expiresAt":None}
            after=text[match.end():min(len(text),match.end()+135)]
            before=text[max(0,match.start()-85):match.start()]
            scope=before+" "+after
            discount=re.search(r"\b(\d{1,2})\s*%\s*(?:off|de desconto)\b",scope,re.I)
            if discount:
                n=int(discount.group(1))
                if 1<=n<=95:attrs["discount"]={"kind":"percent","value":n}
            amount=re.search(r"\bR\$\s*(\d+(?:[.,]\d{2})?)\s*(?:off|de desconto)\b",scope,re.I)
            if amount and attrs["discount"] is None:
                attrs["discount"]={"kind":"brl","value":float(amount.group(1).replace(",","."))}
            attrs["rules"]=[name for name,expr in RULES if re.search(expr,scope,re.I)]
            expire=re.search(r"(?:v[aá]lid[oa]\s+(?:at[eé]|a)|expira\s+em)\s*(\d{2}/\d{2}/\d{4})",scope,re.I)
            if expire:
                try:attrs["expiresAt"]=dt.datetime.strptime(expire.group(1),"%d/%m/%Y").date().isoformat()
                except ValueError:pass
            prev=found.get(code)
            if prev is None or len(attrs["rules"])>len(prev["rules"]) or (attrs["discount"] and not prev["discount"]):
                found[code]=attrs
    return list(found.values())[:45]
def norm(s):
    return unicodedata.normalize("NFKD",str(s).lower()).encode("ascii","ignore").decode()
def products():
    catalog=json.loads(CATALOG.read_text(encoding="utf-8"))
    try:
        search=json.loads(SEARCH.read_text(encoding="utf-8"))
        for item in search.get("items",[]):
            if item.get("id","").startswith("issue-") and not any(x["id"]==item["id"] for x in catalog):
                catalog.append(item)
    except (OSError,ValueError,KeyError,TypeError):pass
    return catalog[:60]
def potential(product,source,excerpt,rule_names):
    p=norm(product.get("name","")+" "+product.get("query",""))
    cat=norm(product.get("category",""))
    kind=source["type"]
    store=source["store"]
    if kind=="nike" and "nike" not in p:return None
    if kind=="fashion" and cat!="moda":return None
    if kind=="tech" and cat not in ("tecnologia","games"):return None
    if kind=="perfume" and cat!="perfumes":return None
    if store=="Hering" and any(v in p for v in ("nike","adidas","puma")):return None
    if store=="Netshoes" and not any(v in p for v in ("tenis","meia","polo","bermuda","nike","adidas","puma")):return None
    restrictive=bool(rule_names) or any(k in norm(excerpt) for k in ("selecionado","exclusivo","primeira compra","membro","somente","especifico"))
    status="pode_ser_compativel_com_restricoes" if restrictive else "compatibilidade_nao_comprovada"
    why=("Há restrições publicadas. Confira elegibilidade, vendedor e categoria no carrinho." if restrictive else
         "Loja/categoria potencialmente compatíveis, mas sem prova de que o item participa.")
    return {"status":status,"why":why}
def link_offer(product,source,search_data):
    kind=source["store"].lower().replace("!","").replace(" ","")
    for x in search_data.get("items",[]):
        if x.get("id")!=product.get("id"):continue
        for offer in x.get("offers",[]):
            host=urlsplit(str(offer.get("url",""))).hostname or ""
            if kind in host.lower().replace(".","") and offer.get("price"):
                return {"url":offer["url"],"listedPrice":offer["price"],"checkedAt":offer.get("checkedAt")}
    return None
def scan():
    watch=products()
    try:search_data=json.loads(SEARCH.read_text(encoding="utf-8"))
    except (OSError,ValueError):search_data={}
    try:old=json.loads(COUPONS.read_text(encoding="utf-8"))
    except (OSError,ValueError):old={"coupons":[]}
    previous={c["store"]+"|"+c["code"]:c for c in old.get("coupons",[]) if c.get("parserVersion")==2}
    current={}
    states=[]
    for source in SOURCES:
        status={"store":source["store"],"url":source["url"],"checkedAt":now(),"status":"pending","found":0}
        old_for_store={k:v for k,v in previous.items() if v["store"]==source["store"]}
        try:
            text=flat_html(get(source["url"]))
            discovered=extract_codes(text)
            status.update({"status":"ok","found":len(discovered)})
            for candidate in discovered:
                key=source["store"]+"|"+candidate["code"]
                former=previous.get(key,{})
                detected={"store":source["store"],"sourceUrl":source["url"],
                    **candidate,"parserVersion":2,"firstSeen":former.get("firstSeen") or now(),
                    "lastSeen":now(),"availability":"publicado_na_fonte_oficial",
                    "checkoutValidated":False}
                if candidate.get("expiresAt") and candidate["expiresAt"]<dt.date.today().isoformat():
                    detected["availability"]="validade_informada_encerrada"
                detected["matches"]=[]
                for product in watch:
                    match=potential(product,source,candidate["excerpt"],candidate["rules"])
                    if match:
                        offer=link_offer(product,source,search_data)
                        detected["matches"].append({"productId":product["id"],"product":product["name"],
                           **match,"offer":offer})
                # Do not send alerts on obviously expired codes or with no plausible match.
                if key not in previous and detected["matches"] and detected["availability"]=="publicado_na_fonte_oficial":
                    possible=[m for m in detected["matches"] if m["status"]!="excluido_por_marca"]
                    if possible:
                        send_telegram("🎟 Cupom publicado em página oficial (não testado no carrinho)\n"+
                          source["store"]+" • "+candidate["code"]+"\nPossível para: "+
                          ", ".join(m["product"] for m in possible[:3])+
                          "\nConfira as regras: "+source["url"])
                existing=current.get(key)
                if not existing or len(detected["matches"])>len(existing["matches"]):
                    current[key]=detected
            for key,former in old_for_store.items():
                if key not in current:
                    prev={**former,"availability":"nao_localizado_na_ultima_consulta","checkoutValidated":False}
                    current[key]=prev
        except Exception as e:
            status.update({"status":"erro_de_consulta","error":str(e)[:180]})
            for key,former in old_for_store.items():
                if key not in current:
                    current[key]={**former,"availability":"consulta_falhou","checkoutValidated":False}
        states.append(status)
        print(source["store"],status["status"],status["found"],status.get("error",""))
        time.sleep(0.7)
    coupons=sorted(current.values(),key=lambda x:x.get("lastSeen",""),reverse=True)[:220]
    payload={"lastRun":now(),"disclaimer":"Código na fonte oficial não garante saldo, elegibilidade nem desconto no carrinho.","sources":states,"coupons":coupons}
    COUPONS.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("Cupons identificados/retidos:",len(coupons))
if __name__=="__main__":scan()

# Testes de regressão: buscar apenas em fontes oficiais, sem promessa de checkout.

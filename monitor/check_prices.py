#!/usr/bin/env python3
"""Garimpo monitor: consult public product pages, without pretending blocked pages have prices.
Requires Python 3 stdlib only. Runs on GitHub Actions; nothing to install on iPhone.
"""
import datetime as dt, json, os, re, html, urllib.request, urllib.parse, urllib.error, time, subprocess
from html.parser import HTMLParser
from pathlib import Path

OWNER="joaovictordeoliveirasantos02-droid"
REPO=f"{OWNER}/garimpo-ios"
BASE=Path(__file__).resolve().parent
OUT=BASE/"latest.json"
MAX=40
HOSTS=("amazon.com.br","kabum.com.br","pichau.com.br","terabyteshop.com.br",
       "mercadolivre.com.br","magazineluiza.com.br","casasbahia.com.br",
       "nike.com.br","adidas.com.br","puma.com","puma.com.br","centauro.com.br",
       "netshoes.com.br","epocacosmeticos.com.br","beleza na web.com.br","sephora.com.br",
       "dafiti.com.br","lojasrenner.com.br","cea.com.br","hering.com.br",
       "reserva.ink","aramis.com.br","kingston.com","crucial.com")
HOSTS=tuple(h for h in HOSTS if " " not in h)
UA="Mozilla/5.0 (compatible; GarimpoPriceMonitor/1.0; +https://github.com/"+REPO+")"
def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
def good_url(url):
    try:
        o=urllib.parse.urlsplit(url)
        host=(o.hostname or "").lower().rstrip(".")
        # Strict host whitelist; redirects are validated again below.
        return o.scheme=="https" and o.username is None and o.password is None and o.port in (None,443) and any(host==d or host.endswith("."+d) for d in HOSTS) and len(url)<1500
    except Exception:
        return False
class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if not good_url(newurl):
            raise ValueError("Redirecionamento para loja não autorizada")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
opener=urllib.request.build_opener(SafeRedirect())
def get(url,token=None):
    headers={"User-Agent":UA,"Accept":"application/json" if token else "text/html,application/xhtml+xml","Accept-Language":"pt-BR,pt;q=0.9"}
    if token: headers["Authorization"]="Bearer "+token;headers["X-GitHub-Api-Version"]="2022-11-28"
    with opener.open(urllib.request.Request(url,headers=headers),timeout=16) as f:
        if int(f.headers.get("Content-Length","0") or "0")>3_000_000:raise ValueError("Página muito grande")
        raw=f.read(3_000_001)
        if len(raw)>3_000_000:raise ValueError("Página muito grande")
        return raw.decode("utf-8","replace")
class MetaParser(HTMLParser):
    def __init__(self):
        super().__init__();self.meta={};self.scripts=[];self.capture=False;self.script=''
    def handle_starttag(self,t,a):
        attrs=dict(a)
        if t=="meta":
            k=(attrs.get("property") or attrs.get("name") or attrs.get("itemprop") or "").lower()
            if k and attrs.get("content"):self.meta.setdefault(k,attrs["content"])
        if t=="script" and attrs.get("type","").lower()=="application/ld+json":self.capture=True;self.script=''
    def handle_data(self,d):
        if self.capture:self.script+=d[:150000]
    def handle_endtag(self,t):
        if t=="script" and self.capture:
            self.capture=False
            if self.script:self.scripts.append(self.script[:150000])
def parse_number(v):
    if isinstance(v,(int,float)): n=float(v)
    else:
        s=str(v).replace("\u00a0","").strip().replace("R$","").replace(" ","")
        if not re.fullmatch(r"\d[\d.,]*",s):return None
        if "," in s:s=s.replace(".","").replace(",",".")
        elif s.count(".")>1:s=s.replace(".","")
        elif "." in s and len(s.split(".")[-1])==3:s=s.replace(".","")
        try:n=float(s)
        except ValueError:return None
    return round(n,2) if 1<=n<=1_000_000 else None
def json_prices(v,depth=0):
    if depth>12:return []
    found=[]
    if isinstance(v,dict):
        typ=v.get("@type","")
        if isinstance(typ,list):typ=" ".join(map(str,typ))
        if "Offer" in str(typ) or "AggregateOffer" in str(typ):
            cur=str(v.get("priceCurrency","BRL")).upper()
            if cur in ("BRL","R$",""):
                for name in ("price","lowPrice","highPrice"):
                    p=parse_number(v.get(name)) if v.get(name) is not None else None
                    if p is not None:found.append((p,"JSON-LD "+name))
        for k,q in v.items():
            if isinstance(q,(dict,list)):found.extend(json_prices(q,depth+1))
    elif isinstance(v,list):
        for q in v:found.extend(json_prices(q,depth+1))
    return found
def price_from_html(body):
    parser=MetaParser()
    parser.feed(body)
    choices=[]
    meta=parser.meta
    currency=(meta.get("product:price:currency") or meta.get("og:price:currency") or "BRL").upper()
    if currency in ("BRL","R$"):
        for key in ("product:price:amount","og:price:amount","twitter:data1","price"):
            p=parse_number(meta.get(key)) if key in meta else None
            if p is not None:choices.append((p,"Meta "+key))
    for s in parser.scripts:
        try:choices.extend(json_prices(json.loads(s)))
        except (json.JSONDecodeError,RecursionError):pass
    # Prefer product:price:amount or structured Product/Offer over generic page text.
    if choices:
        p,src=choices[0]
        return p,src
    raise ValueError("Preço não identificado (site pode usar JavaScript ou bloqueio)")
def issues(token):
    url=f"https://api.github.com/repos/{REPO}/issues?state=open&per_page=100"
    req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":"application/vnd.github+json","Authorization":"Bearer "+token,"X-GitHub-Api-Version":"2022-11-28"})
    with urllib.request.urlopen(req,timeout=20) as r:return json.load(r)
def monitor_items(token):
    result={}
    for issue in issues(token):
        if len(result)>=MAX:break
        if "pull_request" in issue:continue
        if issue.get("user",{}).get("login","").lower()!=OWNER.lower():continue
        if not issue.get("title","").startswith("[Garimpo] Monitorar "):continue
        body=issue.get("body") or ""
        m=re.search(r"GARIMPO_START\s*(\{[^\r\n]*\})\s*GARIMPO_END",body)
        if not m:continue
        try:
            item=json.loads(m.group(1))
            name=str(item["name"]).strip()[:120]
            url=str(item["url"]).strip()
            target=parse_number(item["target"])
            if not name or target is None or not good_url(url):continue
            result[url]={"name":name,"url":url,"target":target,"issue":issue["number"]}
        except (ValueError,KeyError,TypeError):continue
    return list(result.values())
def send_telegram(text):
    token=os.environ.get("TELEGRAM_BOT_TOKEN","")
    chat=os.environ.get("TELEGRAM_CHAT_ID","")
    if not token or not chat:return
    data=urllib.parse.urlencode({"chat_id":chat,"text":text,"disable_web_page_preview":"true"}).encode()
    req=urllib.request.Request("https://api.telegram.org/bot"+token+"/sendMessage",data=data)
    try:
        with urllib.request.urlopen(req,timeout=12) as response:response.read()
    except Exception as e:print("Telegram falhou:",str(e)[:150])
def main():
    token=os.environ.get("GITHUB_TOKEN","")
    if not token:raise RuntimeError("GITHUB_TOKEN ausente")
    before={}
    if OUT.exists():
        try:before={x["url"]:x for x in json.loads(OUT.read_text()).get("items",[])}
        except (ValueError,TypeError,KeyError):pass
    registered=monitor_items(token)
    results=[]
    for item in registered:
        prev=before.get(item["url"],{})
        record={**item,"checkedAt":now(),"price":prev.get("price"),"status":"pending","error":None,"source":prev.get("source"),"lastSuccessAt":prev.get("lastSuccessAt")}
        try:
            body=get(item["url"])
            price,source=price_from_html(body)
            record.update({"price":price,"status":"ok","error":None,"source":source,"lastSuccessAt":now()})
            old=prev.get("price")
            # Send only on entering target or price dropping further below target.
            if price<=item["target"] and (not isinstance(old,(int,float)) or old>item["target"] or price<old):
                send_telegram("🎯 Garimpo: "+item["name"]+"\nPreço: R$ "+format(price,".2f").replace(".",",")+"\nMeta: R$ "+format(item["target"],".2f").replace(".",",")+"\n"+item["url"])
            print(item["name"],price,source)
        except Exception as e:
            record.update({"status":"error","error":str(e)[:200]})
            print(item["name"],"ERRO:",str(e)[:120])
        results.append(record)
        time.sleep(1)
    OUT.write_text(json.dumps({"lastRun":now(),"items":results},ensure_ascii=False,indent=2)+"\n")
    print("Total:",len(results))
if __name__=="__main__":main()

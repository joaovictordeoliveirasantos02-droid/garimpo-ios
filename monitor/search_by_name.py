#!/usr/bin/env python3
"""Garimpo: discover Brazilian offers by product name on GitHub Actions.

Search engine: Bing's public RSS (experimental, no key). Optional:
SERPER_API_KEY enables structured Google Shopping search, with quota/terms.
Never invent prices. Results are estimates from merchant structured data or API.
"""
import datetime as dt
import html
import json
import os
import re
import time
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from check_prices import get, price_from_html, parse_number, good_url, send_telegram, issues, now

BASE=Path(__file__).parent
DB=BASE/"search_results.json"
CAT=BASE/"catalog.json"
COUNT=3
STOP={"de","da","do","dos","das","para","com","por","original","masculino","masculina","comprar","novo","premium","kit","numero","tamanho","e"}
def tokens(s):
    s=unicodedata.normalize("NFKD",s.lower()).encode("ascii","ignore").decode()
    return [t for t in re.findall(r"[a-z]+|\d+",s) if len(t)>1 and t not in STOP]
def match(q,title):
    # Match the actual product, not the entire query (which may include alternative brands).
    def normal(v):
        v=unicodedata.normalize("NFKD",str(v).lower()).encode("ascii","ignore").decode()
        return re.sub(r"(\d+)\s*(tb|gb|ml)\b",r"\1\2",v)
    qn,tn=normal(q),normal(title)
    a=[t for t in re.findall(r"[a-z]+|\d+[a-z]*",qn) if t not in STOP and len(t)>1]
    b=set(t for t in re.findall(r"[a-z]+|\d+[a-z]*",tn) if len(t)>1)
    if not a or not b:return False
    # Capacity/volume is critical: a 1TB SSD must never match 2TB, and 100ml
    # perfume must not be confused with a 50ml bottle.
    sizes=lambda t:set(re.findall(r"(?<![a-z0-9])\d+(?:[.,]\d+)?(?:tb|gb|ml)\b",t))
    required=sizes(qn)
    available=sizes(tn)
    if required and not required.issubset(available):return False
    if required and any(v not in required for v in available):return False
    if "ssd" in a and "ssd" not in b:return False
    if "ram" in a and "ram" not in b and "memoria" not in b:return False
    if "nvme" in a and "nvme" not in b:return False
    common=sum(t in b for t in set(a))
    return common>=min(2,len(set(a))) and common/max(len(set(a)),1)>=0.48
def safe_link(v):
    if not isinstance(v,str):return False
    try:
        o=urllib.parse.urlsplit(v)
        return o.scheme=="https" and bool(o.hostname) and not o.username and not o.password and len(v)<1800
    except ValueError:return False
def search_bing(query):
    params=urllib.parse.urlencode({"q":query+" comprar preço Brasil","format":"rss","setlang":"pt-BR"})
    url="https://www.bing.com/search?"+params
    req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0 (compatible; Garimpo/1.0)","Accept":"application/rss+xml,application/xml","Accept-Language":"pt-BR"})
    with urllib.request.urlopen(req,timeout=15) as f:
        raw=f.read(900000)
    root=ET.fromstring(raw)
    if root.tag.lower() not in ("rss","{http://www.w3.org/2005/atom}feed"):
        raise ValueError("Bing não retornou RSS")
    output=[]
    for node in root.findall("./channel/item"):
        link=(node.findtext("link") or "").strip()
        title=html.unescape((node.findtext("title") or "").strip())
        if good_url(link) and title:
            output.append({"title":title,"link":link})
    return output[:8]
def search_serper(query,match_name):
    key=os.environ.get("SERPER_API_KEY")
    if not key:return None
    body=json.dumps({"q":query,"gl":"br","hl":"pt-br","num":12}).encode()
    req=urllib.request.Request("https://google.serper.dev/shopping",data=body,
            headers={"X-API-KEY":key,"Content-Type":"application/json","Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=18) as f:response=json.load(f)
    results=[]
    for v in response.get("shopping",[]):
        title=str(v.get("title") or "")
        link=v.get("link") or v.get("productLink") or ""
        if not safe_link(link) or not match(match_name,title):continue
        p=parse_number(v.get("price"))
        if p is None:continue
        results.append({"title":title[:150],"price":p,"shop":str(v.get("source") or urllib.parse.urlsplit(link).hostname)[:80],
             "url":link,"source":"Google Shopping (API Serper)","checkedAt":now(),
             "directStoreUrl":urllib.parse.urlsplit(link).hostname not in ("www.google.com","google.com","shopping.google.com")})
    return results[:12]
def title_of_page(markup):
    m=re.search(r'<meta[^>]+(?:property|name)=["\x27]og:title["\x27][^>]+content=["\x27]([^"\x27]+)',markup,re.I)
    if m:return html.unescape(m.group(1))
    m=re.search(r"<title[^>]*>(.*?)</title>",markup,re.I|re.S)
    return html.unescape(re.sub("<[^>]+>"," ",m.group(1)).strip()) if m else ""
def search_product(item):
    query=item.get("query") or item["name"]
    errors=[]
    found=[]
    try:
        direct=search_serper(query,item['name']+((' '+re.search(r'\b\d+\s*ml\b',query,re.I).group(0)) if item.get('category')=='Perfumes' and re.search(r'\b\d+\s*ml\b',query,re.I) else ''))
        if direct is not None:
            found.extend(direct)
    except Exception as e:
        errors.append("Busca Shopping: "+str(e)[:110])
    if not found:
        try:
            listed=search_bing(query)
            if not listed:errors.append("Sem anúncios de lojas reconhecidas no índice consultado")
            for x in listed[:5]:
                if not match(item["name"],x["title"]):continue
                try:
                    body=get(x["link"])
                    page=title_of_page(body)
                    if page and not match(item["name"],page):continue
                    p,src=price_from_html(body)
                    found.append({"title":page[:150] if page else x["title"][:150],"price":p,
                        "shop":urllib.parse.urlsplit(x["link"]).hostname,"url":x["link"],
                        "source":"Metadados da loja: "+src,"checkedAt":now(),"directStoreUrl":True})
                except Exception as e:
                    errors.append("Leitura indisponível: "+str(e)[:80])
                time.sleep(0.5)
        except Exception as e:
            errors.append("Busca RSS indisponível: "+str(e)[:120])
    uniq={}
    for x in found:
        if x["url"] not in uniq or x["price"]<uniq[x["url"]]["price"]:
            uniq[x["url"]]=x
    offers=sorted(uniq.values(),key=lambda x:x["price"])[:8]
    return offers,errors
def load_json(path,fallback):
    try:return json.loads(path.read_text(encoding="utf-8"))
    except (OSError,ValueError):return fallback
def get_watches():
    data=load_json(CAT,[])
    allowed={item["id"]:{**item,"query":item.get("query") or item["name"]} for item in data}
    token=os.environ.get("GITHUB_TOKEN")
    if not token:return list(allowed.values())
    try:
        for issue in issues(token):
            if "pull_request" in issue:continue
            if issue.get("user",{}).get("login","").lower()!="joaovictordeoliveirasantos02-droid":continue
            if not issue.get("title","").startswith("[Garimpo] Buscar "):continue
            m=re.search(r"GARIMPO_SEARCH_START\s*(\{[^\r\n]*\})\s*GARIMPO_SEARCH_END",issue.get("body") or "")
            if not m:continue
            try:
                d=json.loads(m.group(1))
                name=str(d["name"]).strip()[:110]
                if not name:continue
                target=parse_number(d.get("target")) if d.get("target") is not None else None
                ident="issue-"+str(issue["number"])
                allowed[ident]={"id":ident,"name":name,"query":name,"category":str(d.get("category") or "Outros")[:40],"target":target}
            except (ValueError,KeyError,TypeError):continue
    except Exception as e:print("Erro nas Issues:",str(e)[:170])
    return list(allowed.values())[:50]
def run():
    state=load_json(DB,{"lastRun":None,"cursor":0,"items":[]})
    watches=get_watches()
    previous={x["id"]:x for x in state.get("items",[])}
    if not watches:
        print("Nenhum produto cadastrado");return
    cursor=int(state.get("cursor",0))%len(watches)
    pick=[watches[(cursor+i)%len(watches)] for i in range(min(COUNT,len(watches)))]
    for w in pick:
        old=previous.get(w["id"],{})
        result={**w,"status":"checking","checkedAt":now(),"offers":old.get("offers",[]),
                "lastSuccessAt":old.get("lastSuccessAt"),"history":old.get("history",[]),"errors":[]}
        offers,errors=search_product(w)
        result["errors"]=errors[:4]
        result["checkedAt"]=now()
        result["status"]="ok" if offers else ("error" if errors else "no_results")
        if offers:
            result["offers"]=offers
            result["lastSuccessAt"]=now()
            low=offers[0]["price"]
            result["history"]=(old.get("history",[])+[{"at":now(),"price":low}])[-90:]
            target=w.get("target")
            old_offers=old.get("offers",[])
            old_low=min((x["price"] for x in old_offers),default=None)
            if target is not None and low<=target and (old_low is None or old_low>target or low<old_low):
                send_telegram("🎯 Garimpo encontrou oferta\n"+w["name"]+
                    "\nMenor preço: R$ "+f"{low:.2f}".replace(".",",")+
                    "\nMeta: R$ "+f"{target:.2f}".replace(".",",")+
                    "\nLoja: "+offers[0]["shop"]+"\n"+offers[0]["url"])
        previous[w["id"]]=result
        print(w["name"], result["status"],len(offers),errors[:1])
        time.sleep(.8)
    DB.write_text(json.dumps({"lastRun":now(),"cursor":(cursor+len(pick))%len(watches),
        "items":[previous.get(w["id"],{**w,"status":"pending","offers":[],"history":[]}) for w in watches]},
         ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
if __name__=="__main__":run()

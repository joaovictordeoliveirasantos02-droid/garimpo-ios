#!/usr/bin/env python3
"""Optional Apify source for Garimpo. Runs at most once per scheduled day.
No API token => dry status, zero external calls/charges.
Uses official Apify sync Actor endpoint, bounded actor run, and strict normalized listings.
"""
import datetime as dt
import json
import os
import re
import urllib.request
import urllib.parse
from pathlib import Path
from search_by_name import get_watches, load_json, match
from check_prices import parse_number, now, send_telegram

BASE=Path(__file__).resolve().parent
SEARCH=BASE/"search_results.json"
STATE=BASE/"apify_status.json"
ACTOR="scrapewise~google-shopping"
API="https://api.apify.com/v2/acts/"+ACTOR+"/run-sync-get-dataset-items"
MAX_PRODUCTS=2
RESULTS_PER_QUERY=4
MAX_CHARGE_USD=0.10
def safe_https(value):
    try:
        o=urllib.parse.urlsplit(str(value))
        return o.scheme=="https" and bool(o.hostname) and o.username is None and o.password is None and o.port in (None,443) and len(str(value))<1900
    except (TypeError,ValueError):
        return False
def normalize_price(raw):
    if isinstance(raw,dict):
        raw=raw.get("value") or raw.get("amount")
    return parse_number(raw) if raw is not None else None
def normalize(records,watch):
    offers=[]
    for r in records:
        if not isinstance(r,dict) or r.get("errorCode"):
            continue
        title=str(r.get("title") or "").strip()[:160]
        query=watch.get("query") or watch["name"]
        if not title or not match(watch["name"],title):
            continue
        currency=str(r.get("currency") or "BRL").upper()
        if currency not in ("BRL","R$"):continue
        # Do not use ambiguous or foreign currencies, and don't invent seller URL.
        price=normalize_price(r.get("price"))
        if price is None:continue
        url=str(r.get("storeUrl") or r.get("productUrl") or "")
        if not safe_https(url):continue
        merchant=str(r.get("storeUrlStore") or r.get("store") or urllib.parse.urlsplit(url).hostname)[:90]
        offers.append({"title":title,"price":price,"shop":merchant,"url":url,
                       "checkedAt":str(r.get("scrapedAt") or now())[:40],
                       "source":"Google Shopping via Apify (anúncio, não carrinho)",
                       "directStoreUrl":bool(r.get("storeUrl"))})
    return sorted({o["url"]:o for o in offers}.values(),key=lambda o:o["price"])[:8]
def fetch_apify(queries, token):
    data={
      "queries":queries,"country":"br","language":"pt-BR",
      "maxItems":len(queries)*RESULTS_PER_QUERY,
      "maxItemsPerQuery":RESULTS_PER_QUERY,
      "maxPagesPerQuery":1,
      "includeStoreLink":True,"includeOffers":False,
      "includeDetails":False,"maxStores":0,
      "itemCondition":"new",
    }
    endpoint=API+"?"+urllib.parse.urlencode({"format":"json","maxTotalChargeUsd":MAX_CHARGE_USD})
    req=urllib.request.Request(endpoint,data=json.dumps(data).encode(),
        headers={"Authorization":"Bearer "+token,"Content-Type":"application/json","Accept":"application/json"},
        method="POST")
    with urllib.request.urlopen(req,timeout=260) as resp:
        raw=resp.read(1_600_000)
        if len(raw)>=1_600_000:raise ValueError("Dataset Apify excedeu limite seguro")
        items=json.loads(raw)
        if not isinstance(items,list):raise ValueError("Apify não retornou lista de anúncios")
        return items
def update_status(**kwargs):
    old=load_json(STATE,{})
    old.update(kwargs)
    STATE.write_text(json.dumps(old,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
def main():
    token=os.environ.get("APIFY_TOKEN","").strip()
    if not token:
        update_status(enabled=False,lastAttempt=now(),status="sem_credencial",message="APIFY_TOKEN não configurado: nenhum custo ou consulta Apify.")
        print("Apify desativado: sem APIFY_TOKEN")
        return
    old=load_json(SEARCH,{"items":[],"cursor":0})
    watches=get_watches()
    if not watches:
        update_status(enabled=True,lastAttempt=now(),status="sem_produtos")
        return
    # Daily round-robin with max 2 products, bounded spend per run.
    cursor=int(old.get("apifyCursor",0))%len(watches)
    selected=[watches[(cursor+i)%len(watches)] for i in range(min(MAX_PRODUCTS,len(watches)))]
    queries=[w.get("query") or w["name"] for w in selected]
    update_status(enabled=True,lastAttempt=now(),status="consultando",queries=queries,actor="scrapewise/google-shopping",maxChargeUsd=MAX_CHARGE_USD)
    try:rows=fetch_apify(queries,token)
    except Exception as exc:
        update_status(enabled=True,lastAttempt=now(),status="erro",message=str(exc)[:250])
        print("Apify falhou:",str(exc)[:200])
        return
    previous={p["id"]:p for p in old.get("items",[]) if isinstance(p,dict) and "id" in p}
    applied=0
    for w,query in zip(selected,queries):
        # Respect actual query attribution, never attach unrelated products across queries.
        specific=[r for r in rows if isinstance(r,dict) and str(r.get("searchQuery") or "").strip().casefold()==query.strip().casefold()]
        offers=normalize(specific,w)
        if not offers:continue
        p=previous.get(w["id"],{**w,"offers":[],"history":[],"status":"pending"})
        original=p.get("offers") or []
        merged={o["url"]:o for o in original if isinstance(o,dict) and o.get("url")}
        for o in offers:merged[o["url"]]=o
        p.update({**w,"offers":sorted(merged.values(),key=lambda a:a.get("price",1e20))[:10],
             "status":"ok","lastSuccessAt":now(),"checkedAt":now(),"errors":[]})
        low=min(o["price"] for o in offers)
        p["history"]=(p.get("history",[])+[{"at":now(),"price":low,"source":"Apify"}])[-90:]
        previous[w["id"]]=p
        applied+=len(offers)
        target=w.get("target")
        old_prices=[a["price"] for a in original if isinstance(a,dict) and isinstance(a.get("price"),(int,float))]
        if target is not None and low<=target and (not old_prices or min(old_prices)>target or low<min(old_prices)):
            best=offers[0]
            send_telegram("🎯 Garimpo via Google Shopping\n"+w["name"]+
              "\nPreço anunciado: R$ "+f"{low:.2f}".replace(".",",")+"\n"+best["shop"]+
              "\n"+best["url"]+"\nConfirme preço, frete e estoque no checkout.")
    old["items"]=[previous[w["id"]] if w["id"] in previous else {**w,"status":"pending","offers":[],"history":[]} for w in watches]
    old["lastRun"]=now()
    old["apifyCursor"]=(cursor+len(selected))%len(watches)
    SEARCH.write_text(json.dumps(old,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    update_status(enabled=True,lastAttempt=now(),lastSuccessAt=now(),status="ok",
                  queries=queries,resultsInActor=len(rows),acceptedOffers=applied,maxChargeUsd=MAX_CHARGE_USD,
                  message="Preços de anúncios do Google Shopping, não preços finais no carrinho.")
    print(f"Apify: {len(rows)} registros, {applied} ofertas aceitas.")
if __name__=="__main__":main()

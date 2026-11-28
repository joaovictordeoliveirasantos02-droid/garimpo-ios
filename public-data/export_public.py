#!/usr/bin/env python3
"""Publish STRICTLY public Garimpo snapshots, excluding login/session/account data.

This is the only data schema consumed by the public iPhone PWA.
Inputs: monitor/*.json (existing public monitor, future private backend export).
Outputs: public-data/*.json. Never copy arbitrary keys or raw errors.
"""
import json
import math
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

ROOT=Path(__file__).resolve().parent.parent
SOURCE=ROOT/"monitor"
DEST=ROOT/"public-data"
DEST.mkdir(parents=True,exist_ok=True)

def safe_text(v, limit=160):
    if not isinstance(v,(int,float,str)):return ""
    return str(v).replace("\x00","").replace("\r"," ").replace("\n"," ").strip()[:limit]

def safe_link(v):
    if not isinstance(v,str):return ""
    try:
        u=urlsplit(v)
        if u.scheme!="https" or not u.hostname or u.username or u.password or u.port not in (None,443):return ""
        if len(v)>2000:return ""
        # All untrusted query parameters and fragments are removed (may contain session IDs).
        return urlunsplit(("https",u.netloc.lower(),u.path,"",""))
    except (ValueError,TypeError):return ""

def cash(v):
    return round(float(v),2) if isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) and 0<=v<1000000 else None

def iso(v):
    t=safe_text(v,50)
    return t if len(t)>=10 and t[4:5]=="-" and t[7:8]=="-" else None

def offer(v):
    if not isinstance(v,dict):return None
    u=safe_link(v.get("url"))
    p=cash(v.get("price"))
    if not u or p is None:return None
    return {"title":safe_text(v.get("title"),170),"price":p,"shop":safe_text(v.get("shop"),90),
      "url":u,"source":safe_text(v.get("source"),90),"checkedAt":iso(v.get("checkedAt")),
      "directStoreUrl":v.get("directStoreUrl") is True}

def price_item(v):
    if not isinstance(v,dict):return None
    name=safe_text(v.get("name"),130)
    if not name:return None
    outputs=[]
    for o in (v.get("offers") or [])[:20]:
        x=offer(o)
        if x:outputs.append(x)
    history=[]
    for h in (v.get("history") or [])[-90:]:
        if isinstance(h,dict) and cash(h.get("price")) is not None:
            history.append({"at":iso(h.get("at")),"price":cash(h["price"])})
    return {"id":safe_text(v.get("id"),80),"name":name,"category":safe_text(v.get("category"),40),
      "target":cash(v.get("target")),"status":safe_text(v.get("status"),50),
      "checkedAt":iso(v.get("checkedAt")),"lastSuccessAt":iso(v.get("lastSuccessAt")),
      "offers":outputs,"history":history}

def public_search(v):
    items=[]
    for item in (v.get("items") or [])[:100]:
        x=price_item(item)
        if x:items.append(x)
    return {"lastRun":iso(v.get("lastRun")),"freeLastRun":iso(v.get("freeLastRun")),
       "freeAccepted":max(0,int(v.get("freeAccepted") or 0)),"items":items}

def latest(v):
    items=[]
    for p in (v.get("items") or [])[:100]:
        if not isinstance(p,dict):continue
        url=safe_link(p.get("url"))
        if not url:continue
        items.append({"name":safe_text(p.get("name"),120),"url":url,"target":cash(p.get("target")),
          "price":cash(p.get("price")),"status":safe_text(p.get("status"),40),
          "checkedAt":iso(p.get("checkedAt"))})
    return {"lastRun":iso(v.get("lastRun")),"items":items}

def coupon_offer(v):
    if not isinstance(v,dict):return None
    link=safe_link(v.get("url"))
    if not link:return None
    return {"url":link,"listedPrice":cash(v.get("listedPrice")),
      "checkedAt":iso(v.get("checkedAt"))}

def coupon(v):
    if not isinstance(v,dict):return None
    code=safe_text(v.get("code"),30)
    if not code or not code.replace("-","").replace("_","").isalnum():return None
    matches=[]
    for m in (v.get("matches") or [])[:60]:
        if not isinstance(m,dict):continue
        rec={"productId":safe_text(m.get("productId"),80),
          "product":safe_text(m.get("product"),130),
          "status":safe_text(m.get("status"),70)}
        o=coupon_offer(m.get("offer"))
        if o:rec["offer"]=o
        matches.append(rec)
    discount=v.get("discount")
    if not isinstance(discount,dict):discount=None
    elif discount.get("kind") not in ("percent","brl") or cash(discount.get("value")) is None:discount=None
    else:discount={"kind":discount["kind"],"value":cash(discount["value"])}
    return {"store":safe_text(v.get("store"),90),"code":code,
      "sourceUrl":safe_link(v.get("sourceUrl")),"productUrl":safe_link(v.get("productUrl")),
      "discount":discount,"rules":[safe_text(x,80) for x in (v.get("rules") or [])[:10]],
      "availability":safe_text(v.get("availability"),70),
      "checkoutValidated":v.get("checkoutValidated") is True,
      "lastSeen":iso(v.get("lastSeen")),"firstSeen":iso(v.get("firstSeen")),
      "expiresAt":iso(v.get("expiresAt")),"matches":matches}

def coupon_feed(v):
    coupons=[]
    for c in (v.get("coupons") or [])[:230]:
        x=coupon(c)
        if x:coupons.append(x)
    sources=[]
    for x in (v.get("sources") or [])[:30]:
        if not isinstance(x,dict):continue
        sources.append({"store":safe_text(x.get("store"),90),"status":safe_text(x.get("status"),50),
         "checkedAt":iso(x.get("checkedAt"))})
    return {"lastRun":iso(v.get("lastRun")),"coupons":coupons,"sources":sources}

def apify(v):
    return {"enabled":v.get("enabled") is True,"status":safe_text(v.get("status"),80),
      "lastAttempt":iso(v.get("lastAttempt")),"lastSuccessAt":iso(v.get("lastSuccessAt")),
      "acceptedOffers":int(v.get("acceptedOffers") or 0) if isinstance(v.get("acceptedOffers"),int) else 0}

def cart_checks(v):
    checks=[]
    for c in (v.get("checks") or [])[:30]:
        if not isinstance(c,dict):continue
        checks.append({"testedAt":iso(c.get("testedAt")),"store":safe_text(c.get("store"),70),
         "product":safe_text(c.get("product"),130),"code":safe_text(c.get("code"),30),
         "url":safe_link(c.get("url")),"status":safe_text(c.get("status"),60),
         "before":cash(c.get("before")),"after":cash(c.get("after")),
         "discount":cash(c.get("discount"))})
    return {"lastRun":iso(v.get("lastRun")),"status":safe_text(v.get("status"),60),"checks":checks}

SPECS={
 "latest.json":latest,
 "search_results.json":public_search,
 "coupons.json":coupon_feed,
 "listing_coupons.json":coupon_feed,
 "apify_status.json":apify,
 "cart_checks.json":cart_checks,
}
for filename,project in SPECS.items():
    src=SOURCE/filename
    try: original=json.loads(src.read_text(encoding="utf-8"))
    except (OSError,ValueError):original={}
    projected=project(original)
    target=DEST/filename
    serialized=json.dumps(projected,ensure_ascii=False,indent=2)+"\n"
    if not target.exists() or target.read_text(encoding="utf-8")!=serialized:
        target.write_text(serialized,encoding="utf-8")
    print(filename,"bytes",len(serialized))

"""Keep one immutable record per revision and a small weekly observation index."""
import datetime as dt
import json
import math
import re
import statistics
from collections import defaultdict
from pathlib import Path
from region_stats import region_for

DATA = Path(__file__).resolve().parents[1] / "data"
CONFIG = json.loads((DATA/"config.json").read_text())

def timestamp(s):
    v = dt.datetime.fromisoformat(str(s).replace("Z","+00:00"))
    return v.replace(tzinfo=v.tzinfo or dt.timezone.utc).astimezone(dt.timezone.utc)

def validate(records, now):
    rows, seen, groups = [], set(), defaultdict(list)
    for x in records:
        key = x["id"]
        if not re.fullmatch(r"[A-Za-z0-9_-]{3,64}", key) or key in seen:
            raise ValueError("Invalid or duplicate ID")
        seen.add(key)
        p, a = x["price_iqd"], x["area_m2"]
        unit = round(p/a)
        if not (math.isfinite(unit) and min(p,a,unit)>0):
            raise ValueError("Invalid price or area")
        terms = x["sale_terms_status"]
        flag = ""
        try:
            if timestamp(x["created_at"]) > now or timestamp(x["expires_at"]) <= now:
                flag = "date"
        except (ValueError, TypeError, KeyError):
            flag = "date"
        if not x.get("complex_id") or not x.get("complex_key") and not region_for(x):
            flag = "unmapped"
        if x.get("area_conflict") or not 20 <= a <= 1500 or abs(x["price_per_m2_iqd"]/unit-1) > .01:
            flag = "mismatch"
        if terms in ("finance","review") or not x["price_eligible"]:
            flag = "finance" if terms != "review" else "review"
        if not flag and key in {"FFH49I","88JG97","66J4G8","CIJ77D"}:
            # A6 west, sixth floor, 140 m². Concurrent 158M and 160M quotes.
            flag = "conflict"
        if not flag and key=="BD0G8H":
            # Al Wud, floor 7, identical area, rooms, view and cash quote to 62H2G8.
            flag="repeat"
        checked=x.get("detail_checked") is True
        if not flag and terms=="cash" and not checked:
            flag="detail"
        row = dict(id=key, key=x.get("complex_key"), group=x.get("complex_id"),
                   region=region_for(x), created=str(x["created_at"])[:10], price=p,
                   area=a, checked=checked, unit=unit, terms=terms, flag=flag)
        if key=="BD0G8H" and flag=="repeat":
            row["related"]="62H2G8"
        rows.append(row)
        if not flag:
            groups[row["key"] or row["group"]].append((x,row))
    for entries in groups.values():
        units=[r["unit"] for _,r in entries]
        center=statistics.median(units)
        q1,_,q3=statistics.quantiles(units,method="inclusive") if len(units)>=8 else (0,0,0)
        width=q3-q1
        images, signatures = {}, {}
        for x,r in sorted(entries,key=lambda pair:(not pair[1]["checked"],pair[1]["created"],pair[1]["id"])):
            u=r["unit"]
            if (len(units)>=5 and not .4*center<=u<=2.5*center) or (width>0 and not q1-3*width<=u<=q3+3*width):
                r["flag"]="outlier"
                continue
            normalized=re.sub(r"\W+","",str(x.get("title") or "").lower())
            sig=(normalized,r["area"],r["price"],x.get("bedrooms"),x.get("bathrooms"))
            image=(str(x.get("image") or ""),r["area"],r["price"])
            base=(image[0] and images.get(image)) or (len(normalized)>14 and signatures.get(sig))
            if base and abs((dt.date.fromisoformat(r["created"])-dt.date.fromisoformat(base["created"])).days)<=14:
                r["flag"]="repeat"
                r["related"]=base["id"]
            else:
                signatures[sig]=images[image]=r
    return sorted(rows,key=lambda r:r["id"])

def publish(records, now, pages, root=DATA, initial=False):
    file=root/"market.json"
    book=json.loads(file.read_text()) if file.exists() else {"version":2,"versions":[],"weeks":[]}
    weeks=book["weeks"]
    prior=weeks[-1] if weeks else {}
    if not weeks and not initial:
        raise ValueError("Missing ledger, restore the last published version")
    if len(records)<max(100,.7*prior.get("count",0)):
        raise ValueError("Feed coverage below threshold")
    if not initial and sum(bool(r["has_description"]) for r in records)<len(records)*.75:
        raise ValueError("Description coverage below 75%")
    rows=validate(records,now)
    candidates=[r for r in rows if r["terms"]=="cash"]
    if not candidates or sum(r["checked"] for r in candidates)<.75*len(candidates):
        raise ValueError("Detail verification rate below 75%")
    if sum(x['flag'] in ('date','mismatch') for x in rows)>.05*len(rows):
        raise ValueError("Too many invalid dates or price mismatches")
    versions=book["versions"]
    old={versions[i]["id"]:i for i in prior.get("refs",[])}
    refs=[]
    added=changed=0
    for r in rows:
        i=old.get(r["id"])
        if i is None or versions[i]!=r:
            if i is None: added+=1
            else: changed+=1
            i=len(versions)
            versions.append(r)
        refs.append(i)
    if old and len(set(old).intersection(x["id"] for x in rows)) < .55*len(old):
        raise ValueError("Unexpected turnover, check feed")
    date=now.date().isoformat()
    if prior and date<prior["date"]:
        raise ValueError("Backdated run")
    if prior and date==prior["date"]:
        if refs==prior["refs"]: return
        raise ValueError("Conflicting snapshot for the same day")
    eligible=sum(not x["flag"] and x["terms"]=="cash" for x in rows)
    if not eligible or eligible < .5*prior.get("cash",0):
        raise ValueError("Cash sample collapse")
    weeks.append(dict(date=date,pages=pages,refs=refs,count=len(rows),cash=eligible,
                      added=added,changed=changed,removed=len(set(old)-{r["id"] for r in rows})))
    tmp=file.with_suffix(".tmp")
    tmp.write_text(json.dumps(book,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n")
    tmp.replace(file)
    print(date,len(rows),"rows",eligible,"cash",added,"new",changed,"changed")

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Collect Baghdad apartment asking prices from ibaity's public client API.

The API returns approved sale listings in pages of ten.  This collector walks
all pages, keeps only usable apartment sale records, removes duplicate listing
IDs, groups listings by the provider's residential-complex name, and writes a
privacy-safe snapshot for the SISE dashboard.
"""

from __future__ import annotations

import datetime as dt
import json
import time
import re
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

import math
from validation import publish, CONFIG
from sale_terms import classify_sale_terms

API_BASE = "https://v3.ibaity.com/api/client/Realestate"
PAGE_SIZE = 10
MAX_PAGES = 500
REQUEST_DELAY_SEC = 0.35
TIMEOUT_SEC = 30
# Confirmed financing/upfront-payment listing.  Its visible API price is only
# the deposit, so it must stay in the raw source list but never enter price
# statistics until the full obligation is verified.
FINANCING_EXCLUDED_IDS = {
    "H7H15E",
    "86BCD7",  # Zohour Baghdad: Rashid Bank loan, 16 years remaining
    "DC268G",  # Zohour Baghdad: down payment plus 73M IQD and monthly installments
    # Bismayah listings whose advertised amount is a guarantor-transfer,
    # assignment-fee, remaining-loan, or installment amount rather than a
    # fully settled cash sale price.
    "241BGF",  # 58M IQD
    "IF3H8C",  # 51M IQD
    "IF3B6C",  # 26M IQD / east-contract condition
    "DC9ECG",  # 45M IQD
    "78I310",  # 48M IQD
    "07C9JB",  # 75M IQD
    "86F1D7",  # 65M IQD
}

# Price alone is not proof of financing. Listings with no payment terms remain
# eligible unless the listing ID or wording confirms a conditional obligation.

COMPLEX_KEY_BY_AR = {
    "المنصور ستي": "mansour_city",
    "بغداد مارينا": "baghdad_marina",
    "مدينة النسيم السكنية": "nasim_city",
    "دار السلام السكني": "dar_alsalam",
    "مجمع ابراج النخلة السكني": "palm_towers",
    "مجمع أبراج النخلة السكني": "palm_towers",
    "جواهر دجلة": "jawahir_dijla",
    "مجمع الود السكني": "al_wud",
}

COMPLEX_KEY_BY_PROVIDER_NAME = {
    "almnswr sty": "mansour_city",
    "bghdad maryna": "baghdad_marina",
    "alnsym a residential city": "nasim_city",
    "dar alslam residential": "dar_alsalam",
    "abraj alnkhla residential complex": "palm_towers",
    "royal city residential complex": "royal_city",
    "jwahr djla residential complex": "jawahir_dijla",
    "alwd residential complex": "al_wud",
    "mylynywm residential towers": "millennium",
    "alyrmwk residential complex": "yarmouk_compound",
    "alymama city": "yamama_city",
    "bsmaya residential": "bismayah_complex",
    "bwaba alaraq residential": "iraq_gate",
    "bwaba alaraq alb ra district": "iraq_gate",
}

PARAMS = {
    "PageSize": PAGE_SIZE,
    "offerType": "SELL",
    "CityId": "G76HDC",
    "CategoryId": "C8D46D",
    "SubCategoryId": "DEG8GH",
}

HEADERS = {
    "User-Agent": "SISE-Ibaity-Collector/1.0 (+https://sultjung.github.io/Sise/)",
    "Accept": "application/json",
    "Accept-Language": "ar,en;q=0.8",
}


def api_url(page: int) -> str:
    query = dict(PARAMS)
    query["PageNumber"] = page
    return f"{API_BASE}?{urlencode(query)}"


def detail_url(listing_id: str) -> str:
    return f"https://ibaity.com/realestate/{listing_id}?searchCountry=IQ&currency=IQD"


def fetch_page(page: int) -> list[dict[str, Any]]:
    request = Request(api_url(page), headers=HEADERS, method="GET")
    with urlopen(request, timeout=TIMEOUT_SEC) as response:
        body = json.loads(response.read().decode("utf-8"))
    if body.get("success") is not True:
        raise RuntimeError(f"ibaity API returned success={body.get('success')!r}")
    payload = body.get("payload")
    if not isinstance(payload,list):
        raise ValueError("Invalid listing payload")
    return payload


def area_conflict(text,area):
    # Explicit area phrases only, never prices, room counts or block numbers.
    pattern=r"(?:\barea|مساح[ةه])\s*[:/=-]?\s*(\d{2,4}(?:[.,]\d+)?)\b|(?<![\d.])(\d{2,4}(?:[.,]\d+)?)\s*(?:متر|م²|م\b|square meters?|m²|m2\b|meters?\b|m\b)"
    for pair in re.findall(pattern,str(text or "").lower()):
        value=float((pair[0] or pair[1]).replace(",","."))
        if abs(value-area)>0.51:
            return True
    return False


def clean_listing(item: dict[str, Any], observed_at: str) -> dict[str, Any] | None:
    if item.get("offerType") != "SELL" or item.get("status") != "APPROVED":
        return None
    if item.get("isPublished") is False:
        return None
    if item.get("isSold") is not False or item.get("isExpired") is not False:
        return None
    if any((item.get(field) or {}).get("id") != PARAMS[param] for field,param in
           [("city","CityId"),("category","CategoryId"),("subCategory","SubCategoryId")]):
        return None
    price = item.get("price")
    area = item.get("area")
    per_meter = item.get("perMeter")
    if not isinstance(price, (int, float)) or price <= 0:
        return None
    if not isinstance(area, (int, float)) or area <= 0:
        return None
    if not all(math.isfinite(v) for v in (price, area)):
        return None
    calculated = round(price / area)
    if not isinstance(per_meter, (int, float)) or per_meter <= 0:
        per_meter = calculated
    # Keep only non-sensitive fields. Do not write owner names, phones or IDs.
    complex_info = item.get("buildingComplexGroup") or {}
    district = item.get("district") or {}
    subdistrict = item.get("subDistrict") or {}
    images = item.get("images") or []
    listing_id = str(item.get("id") or "")
    complex_key = CONFIG["complexIds"].get(complex_info.get("id")) or COMPLEX_KEY_BY_AR.get(complex_info.get("name")) or COMPLEX_KEY_BY_PROVIDER_NAME.get(str(complex_info.get("name") or "").strip().lower())
    sale_terms_status = classify_sale_terms(item.get("description"))
    title_terms = classify_sale_terms(item.get("title"))
    if title_terms in ("finance","review"):
        sale_terms_status = title_terms
    elif title_terms=="cash" and sale_terms_status in ("clear","unspecified","missing"):
        sale_terms_status = "cash"
    if item.get("installmentDetails") or item.get("isTotalPricePrimary") is False or item.get("payType") not in (None,"CASH"):
        sale_terms_status="finance"
    is_excluded = listing_id in FINANCING_EXCLUDED_IDS or sale_terms_status == "finance"
    exclusion_reason = "대출·잔여 할부·선납 등 조건부 거래 확인" if is_excluded else None
    return {
        "id": listing_id,
        "area_conflict": any(area_conflict(item.get(field),area) for field in ("title","description")),
        "observed_at": observed_at,
        "created_at": item.get("createdAt"),
        "expires_at": item.get("expiresAt"),
        "title": item.get("title"),
        "price_iqd": round(price),
        "area_m2": round(area, 2),
        "price_per_m2_iqd": round(per_meter),
        "calculated_price_per_m2_iqd": calculated,
        "bedrooms": item.get("noOfBedRooms"),
        "bathrooms": item.get("noOfBathRooms"),
        "lat": item.get("lat"),
        "lng": item.get("lng"),
        "complex_id": complex_info.get("id"),
        "complex_name_ar": complex_info.get("name"),
        "complex_key": complex_key,
        "district_ar": district.get("name"),
        "subdistrict_ar": subdistrict.get("name"),
        "image": images[0] if images else item.get("image"),
        "source_url": detail_url(str(item.get("id") or "")),
        "source_api_url": api_url(1),
        "has_description": bool(str(item.get("description") or "").strip()),
        "sale_terms_status": sale_terms_status,
        "price_eligible": not is_excluded,
        "price_exclusion_reason": exclusion_reason,
    }


def verify_detail(row):
    """Cross-check the published detail, including payment fields and original language."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{3,64}",row["id"]):
        return False
    req=Request(API_BASE+"/"+row["id"],headers=HEADERS)
    for attempt in range(3):
        try:
            with urlopen(req,timeout=TIMEOUT_SEC) as resp:
                body=json.load(resp)
            if body.get("success") is not True:
                return False
            return matches(row,body["payload"])
        except (HTTPError, URLError, TimeoutError, ValueError):
            if attempt==2: raise
            time.sleep(2*(attempt+1))

def matches(row,detail):
    if not detail or detail.get("isPublished") is not True or detail.get("payType")!="CASH" or detail.get("isTotalPricePrimary") is not True or detail.get("installmentDetails"):
        return False
    other=clean_listing(detail,row["observed_at"])
    return bool(other and not other["area_conflict"] and other["price_eligible"] and other["sale_terms_status"]=="cash" and
                all(row[k]==other[k] for k in ("id","price_iqd","area_m2","complex_id","created_at","expires_at")))

def verify_all(records):
    for row in records:
        if row["sale_terms_status"]=="cash" and row["price_eligible"]:
            row["detail_checked"]=verify_detail(row)
            time.sleep(REQUEST_DELAY_SEC)

def collect() -> tuple[list[dict[str, Any]], int]:
    observed_at = dt.datetime.now(dt.timezone.utc).date().isoformat()
    records: list[dict[str, Any]] = []
    seen_ids = {}
    pages = 0
    for page in range(1, MAX_PAGES + 1):
        for attempt in range(3):
            try:
                payload = fetch_page(page)
                break
            except (HTTPError, URLError, TimeoutError, ValueError, RuntimeError):
                if attempt == 2: raise
                time.sleep(3 * (attempt+1))
        pages = page
        if not payload:
            break
        before=len(records)
        for item in payload:
            record = clean_listing(item, observed_at)
            if record and not record["id"]:
                raise ValueError("Missing listing ID")
            if record and record["id"] in seen_ids:
                if any(seen_ids[record["id"]][k]!=record[k] for k in ("price_iqd","area_m2","complex_id","sale_terms_status")):
                    raise ValueError("Conflicting listing in pagination")
            elif record:
                seen_ids[record["id"]]=record
                record["source_api_url"] = api_url(page)
                records.append(record)
        if len(payload)==PAGE_SIZE and before==len(records) and all(str(x.get("id")) in seen_ids for x in payload):
            raise ValueError("Repeated page")
        if len(payload) < PAGE_SIZE:
            break
        time.sleep(REQUEST_DELAY_SEC)
    else:
        raise ValueError("Page limit reached")
    return records, pages



if __name__ == "__main__":
    rows, pages = collect()
    verify_all(rows)
    publish(rows, dt.datetime.now(dt.timezone.utc), pages)

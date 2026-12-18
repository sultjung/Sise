#!/usr/bin/env python3
"""Baghdad district prices from approved Ibaity apartment listings.

The region metric is the median of each mapped complex's listing-price median.
This gives each complex one vote and matches the dashboard's regional map,
trend and workbook. Missing samples remain missing.
"""
from __future__ import annotations



REGION_GROUPS = {
    "mansour": ("mansour_city", "iraq_gate", "palm_towers", "royal_city"),
    "saydiya": ("baghdad_marina",),
    "kadhimiya": ("jawahir_dijla",),
    "jihad": ("nasim_city",),
    "amiriya": ("al_wud", "millennium"),
    "yarmouk": ("yarmouk_compound",),
    "bismayah": ("bismayah_complex",),
    "karrada": ("DECCG8",),
    "newbaghdad": ("D58DG8",),
    "zayouna": ("2E44F6",),
}
REGION_SUBDISTRICTS = {
    "mansour": ("mansour",),
    "yarmouk": ("yarmouk",),
    "kadhimiya": ("kadhimiya",),
    "newbaghdad": ("baghdad al-jadeeda",),
    "amiriya": ("ameria",),
    "saydiya": ("saidiya",),
    "jihad": ("jihad",),
    "bismayah": ("pasmaya",),
}
ALL_REGION_KEYS = (
    "mansour", "jadriya", "harthiya", "karrada", "yarmouk",
    "kadhimiya", "zayouna", "newbaghdad", "amiriya", "saydiya",
    "jihad", "sadrcity", "bismayah",
)

ALIASES = {"المنصور":"mansour","اليرموك":"yarmouk","الكاظمية":"kadhimiya",
    "بغداد الجديدة":"newbaghdad", "العامرية":"amiriya", "السيدية":"saydiya",
    "الجهاد":"jihad","بسماية":"bismayah","زيونة":"zayouna","الكرادة":"karrada",
    "ziyouna":"zayouna","karada":"karrada","الجادرية":"jadriya","الحارثية":"harthiya"}

def region_for(row):
    for name, keys in REGION_GROUPS.items():
        if row.get("complex_key") in keys or row.get("complex_id") in keys:
            return name
    sub = str(row.get("subdistrict_ar") or "").lower().strip()
    return ALIASES.get(sub) or next((k for k, names in REGION_SUBDISTRICTS.items() if sub in names), None)

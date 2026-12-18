import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts"))
import scrape_ibaity as api
from sale_terms import classify_sale_terms as terms
from validation import validate, timestamp, publish, DATA

NOW=timestamp("2026-12-18T00:00:00Z")

def fixture():
    return dict(id="TF01",price_iqd=116000000,area_m2=100,price_per_m2_iqd=1160000,
        created_at="2026-12-01",expires_at="2027-01-01",complex_key="bismayah_complex",
        complex_id="IHFGCF",sale_terms_status="cash",detail_checked=True,price_eligible=True,
        has_description=True)

class MarketTest(unittest.TestCase):
    def test_language(self):
        for s in ("cash only","مدفوعة الثمن","كاش بدون أقساط","fully paid"):
            self.assertEqual(terms(s),"cash",s)
        for s in ("غير مدفوعة بالكامل","no cash","not fully paid","شقة للبيع","بدون قروض","كاش و الباقي أقساط","cash + remaining loan","down payment","للبيع بالتقسيط",""):
            self.assertNotEqual(terms(s),"cash",s)
    def test_identity(self):
        self.assertEqual(api.CONFIG['complexIds']['0EDJB4'],api.CONFIG['complexIds']['81J571'])
        self.assertRaises(ValueError,validate,[fixture(),fixture()],NOW)
        r=fixture()
        for field,v,reason in [("detail_checked",False,"detail"),("expires_at","2026-01-01","date"),("price_iqd",1000,"mismatch"),("id","88JG97","conflict")]:
            self.assertEqual(validate([{**r,field:v}],NOW)[0]['flag'],reason)
    def test_cross_checks(self):
        self.assertTrue(api.area_conflict("شقة مساحة ١٢٠ غربي B7",100))
        self.assertTrue(api.area_conflict("Apartment area 120 west of B7",100))
        self.assertFalse(api.area_conflict("198.5m2 price 327 million",198.5))
        self.assertNotEqual(terms("Cash, payment options half in cash"),"cash")
    def test_details(self):
        d=dict(id="TEST",offerType="SELL",status="APPROVED",isSold=False,isExpired=False,isPublished=True,
            city={"id":api.PARAMS["CityId"]},category={"id":api.PARAMS["CategoryId"]},subCategory={"id":api.PARAMS["SubCategoryId"]},
            price=116000000,area=100,description="cash",payType="CASH",isTotalPricePrimary=True,buildingComplexGroup={"id":"IHFGCF"})
        x=api.clean_listing(d,"2026-12-18")
        self.assertTrue(api.matches(x,d))
        for k,v in [("isSold",True),("price",115000000),("area",140),("payType","INSTALLMENT"),("isPublished",False),("description","cash with loan")]:
            self.assertFalse(api.matches(x,{**d,k:v}))
    def test_outlier_and_duplicates(self):
        rs=[dict(fixture(),id="A%02d"%i,title="Apartment Bismayah East 100") for i in range(8)]
        rs[-1].update(price_iqd=4500000000,area_m2=199,price_per_m2_iqd=22613065)
        rows=validate(rs,NOW)
        self.assertEqual(rows[-1]['flag'],'outlier')
        self.assertEqual(rows[1]['flag'],'repeat')
    def test_snapshot(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            f=root/'market.json'
            rs=[dict(fixture(),id="K%03d"%i) for i in range(120)]
            publish(rs,NOW,12,root,initial=True)
            before=f.read_bytes()
            publish(rs,NOW,12,root)
            self.assertRaises(ValueError,publish,rs[:20],NOW,2,root)
            self.assertEqual(f.read_bytes(),before)
            rs[-1].update(price_iqd=119000000,price_per_m2_iqd=1190000)
            publish(rs,timestamp("2026-12-25"),12,root)
            book=json.loads(f.read_text())
            self.assertEqual(len(book["versions"]),121)
            self.assertEqual(book["weeks"][1]["changed"],1)
            self.assertEqual(book["versions"][119]['price'],116000000)
    def test_feed_shape(self):
        with patch.object(api,'fetch_page',return_value=[{}]*10),patch.object(api,'MAX_PAGES',1),patch.object(api,'REQUEST_DELAY_SEC',0):
            self.assertRaises(ValueError,api.collect)

"""Explicit payment language only. A missing condition never proves cash."""
import re
import unicodedata

CLEAR = re.compile(
    r"(?:خال[يى]ه?|خالية|خالي|معفيه?) من (?:ال)?(?:اقساط|قروض|ديون)|"
    r"(?:بدون|بلا|لا يوجد|لا توجد|ليس عليها|لايوجد|لاتوجد) (?:اي )?(?:ال)?(?:قروض|قرض|اقساط|قسط|ديون|متبقي)|"
    r"(?:no|without) (?:outstanding |remaining )?(?:loans?|mortgages?|installments?|debt)\b")
FINANCE = re.compile(
    r"قرض|قروض|اقساط|قسط|تقسيط|دفع[هة]|دفعات|مقدم|متبق|باقي|واصل|مصرف|بنك|كفيل|تبديل|تنازل|تسديد|تمويل|شهري|رهن|عربون|"
    r"payment options|half in cash|in advance|loan|instal+ments?|mortgage|down[ -]?payment|deposit|remaining|monthly|bank|guarantor|sponsor|assignment|balance due|credit sale")
CASH = re.compile(r"نقد(?:ا|ي|يه|ية)?\b|كا+ش|مدفوع[هة]? الثمن|مسدد[ةه]? بالكامل|مدفوع[ةه]? بالكامل|\bcash\b|fully[ -]?paid|paid[ -]?in[ -]?full")
NEGATIVE = re.compile(r"(?:غير|ليس|بدون|مو|لا|not|no|un)\s*(?:مسدد|مدفوع|نقد|كا+ش|cash|paid|fully)")

def classify_sale_terms(description):
    text = unicodedata.normalize("NFKC", str(description or "")).lower()
    text = re.sub("[ً-ٟـ]", "", text).translate(str.maketrans("أإآى", "اااي"))
    text = " ".join(text.split())
    if not text:
        return "missing"
    if NEGATIVE.search(text):
        return "review"
    rest = CLEAR.sub(" ", text)
    if FINANCE.search(rest):
        return "finance"
    if CASH.search(rest):
        return "cash"
    return "clear" if text != rest else "unspecified"

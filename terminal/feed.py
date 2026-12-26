"""Data for the terminal: CNBC's public RSS headlines and delayed Yahoo prices.

Writes feed.js. Never raises out of main(): the screen must publish regardless.
This repo is public, so the symbol list is a broad universe, never anyone's
holdings. Holdings live only in the browser.
"""

import json
import math
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

HERE = Path(__file__).parent
FEEDS = {"Top": 100003114, "World": 100727362, "Finance": 10000664, "Investing": 15839069,
         "Earnings": 15839135, "Economy": 20910258, "Europe": 19794221, "Tech": 19854910,
         "Health": 10000108}
PER_FEED = 30

UNIVERSE = """
^GSPC ^NDX ^DJI ^RUT ^FTSE ^FTMC ^GDAXI ^STOXX50E ^N225 ^HSI ^VIX ^IRX ^FVX ^TNX ^TYX
GBPUSD=X EURUSD=X GBPEUR=X GBPSEK=X GBPAUD=X GBPNOK=X GC=F SI=F BZ=F CL=F NG=F HG=F BTC-USD ETH-USD
VWRP.L VWRL.L VUSA.L VUAG.L CSPX.L EQQQ.L SWDA.L ISF.L VUKE.L SGLN.L
SPY QQQ IWM IGLT.L VGOV.L IGLS.L INXG.L SLXX.L VAGS.L SHY IEF TLT TIP LQD HYG XBI SMH SOXX XLK XLF XLE XLV XLI XLY XLP XLU XLB XLRE XLC ARKK BOTZ URA
AAPL MSFT NVDA AMZN GOOGL META TSLA AVGO AMD MU INTC TSM ASML ARM QCOM ORCL CRM ADBE NFLX PLTR
NBIS BE VRT CEG SMCI DELL ANET MRVL COIN HOOD SOFI UBER SHOP
JPM GS MS BAC C WFC BLK BX EVR LAZ HLI V MA AXP BRK-B
UNH LLY JNJ PFE MRK ABBV AMGN GILD VRTX REGN
CAT DE HON GE BA LMT RTX XOM CVX WMT COST HD MCD NKE KO PEP DIS
CRH NOVT OUST SYM USAR ROK ISRG TER
BBY.L SHEL.L BP.L HSBA.L BARC.L LLOY.L NWG.L STAN.L AZN.L GSK.L ULVR.L DGE.L BATS.L RIO.L
GLEN.L AAL.L ANTO.L RR.L BA.L REL.L LSEG.L EXPN.L NG.L SSE.L VOD.L BT-A.L TSCO.L SBRY.L
III.L MNG.L LGEN.L AV.L PRU.L IAG.L EZJ.L WTB.L NXT.L MKS.L BKG.L PSN.L
""".split()


def parse_feed(xml, label):
    out = []
    for item in ET.fromstring(xml).iter("item"):
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        if not title or not link.startswith("https://www.cnbc.com/"):
            continue
        try:
            when = parsedate_to_datetime(item.findtext("pubDate")).astimezone(timezone.utc)
        except (TypeError, ValueError):
            continue
        out.append({"t": title, "u": link, "d": when.isoformat(timespec="minutes"), "f": label})
    return out[:PER_FEED]


def news():
    seen, out, errors = set(), [], []
    for label, ident in FEEDS.items():
        url = f"https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id={ident}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (personal RSS reader)"})
            with urllib.request.urlopen(req, timeout=20) as res:
                items = parse_feed(res.read(), label)
            if not items:
                errors.append(f"{label}: empty")
        except Exception as exc:  # noqa: BLE001
            items = []
            errors.append(f"{label}: {type(exc).__name__}")
        for it in items:
            if it["u"] not in seen:
                seen.add(it["u"])
                out.append(it)
    out.sort(key=lambda x: x["d"], reverse=True)
    return out, errors


def row(closes):
    """Last, previous close, a year of closes, one-month % change."""
    c = [round(float(v), 5) for v in closes if not math.isnan(v)]
    if len(c) < 2:
        return None
    month = c[-22] if len(c) >= 22 else c[0]
    return {"p": c[-1], "pc": c[-2], "s": [round(v, 4) for v in c[-253:]], "m": round(100 * (c[-1] / month - 1), 2)}


def quotes(symbols):
    import yfinance as yf

    frame = yf.download(symbols, period="1y", auto_adjust=False, progress=False,
                        group_by="ticker", threads=True)
    out = {}
    for s in symbols:
        try:
            series = frame[s]["Close"].dropna()
            r = row(series.tolist())
        except KeyError:
            r = None
        if r:
            # Dates at the start of the 1y, 6m, 3m and 1m views, then the last close.
            r["dt"] = [series.index[-min(n, len(series))].strftime("%Y-%m-%d") for n in (253, 126, 66, 22, 1)]
            # Days before the last close, one per price, so the chart can name each date.
            r["o"] = [int((series.index[-1] - d).days) for d in series.index[-len(r["s"]):]]
            vol = frame[s]["Volume"].dropna() if "Volume" in frame[s] else []
            if len(vol) > 20 and vol.iloc[-21:-1].mean() > 0:
                r["vr"] = round(float(vol.iloc[-1] / vol.iloc[-21:-1].mean()), 2)
            r["c"] = currency(s)
            out[s] = r
    return out


def currency(symbol):
    if symbol.startswith("^") or symbol.endswith("=X"):
        return ""
    # London lines quote in pence, except the ETFs listed in sterling.
    if symbol.endswith(".L"):
        return "GBP" if symbol in {"VWRP.L", "VUAG.L"} else "GBp"
    for suffix, ccy in ((".ST", "SEK"), (".AX", "AUD"), (".OL", "NOK"), (".DE", "EUR"), (".PA", "EUR")):
        if symbol.endswith(suffix):
            return ccy
    return "USD"


FIELDS = {"name": "shortName", "sector": "sector", "cap": "marketCap", "capccy": "currency",
          "pe": "trailingPE", "fpe": "forwardPE", "evebitda": "enterpriseToEbitda",
          "growth": "revenueGrowth", "margin": "operatingMargins", "short": "shortPercentOfFloat",
          "earn": "earningsTimestampStart"}
NOT_COMPANIES = set("IGLT.L VGOV.L IGLS.L INXG.L SLXX.L VAGS.L SHY IEF TLT TIP LQD HYG SPY QQQ IWM XBI SMH SOXX XLK XLF XLE XLV XLI XLY XLP XLU XLB XLRE XLC ARKK BOTZ URA "
                    "VWRP.L VWRL.L VUSA.L VUAG.L CSPX.L EQQQ.L SWDA.L ISF.L VUKE.L SGLN.L BTC-USD ETH-USD".split())


def company(info):
    """Keep only the fields the Research screen shows; drop anything non-finite."""
    out = {}
    for key, field in FIELDS.items():
        v = info.get(field)
        if isinstance(v, str) and v:
            out[key] = v
        elif isinstance(v, (int, float)) and math.isfinite(v):
            out[key] = round(v, 4)
    return out


def fundamentals(symbols):
    import yfinance as yf
    from concurrent.futures import ThreadPoolExecutor

    def one(s):
        try:
            return s, company(yf.Ticker(s).info)
        except Exception:  # noqa: BLE001
            return s, {}

    wanted = [s for s in symbols if not s.startswith("^") and "=" not in s and s not in NOT_COMPANIES]
    with ThreadPoolExecutor(4) as pool:
        return {s: c for s, c in pool.map(one, wanted) if len(c) > 2}


INFO_URL = "https://fredh2005.github.io/event-screen/terminal/info.js"


def info_step(out, symbols):
    """Company figures move slowly and are slow to fetch: reuse the published
    copy if it is under 20 hours old."""
    old = None
    try:
        with urllib.request.urlopen(INFO_URL, timeout=20) as res:
            text = res.read().decode()
        old = json.loads(text.split("=", 1)[1].strip().rstrip(";"))
        age = datetime.now(timezone.utc) - datetime.fromisoformat(old["built"])
        if old["companies"] and age.total_seconds() < 20 * 3600:
            Path(out).write_text(text)
            return
    except Exception as exc:  # noqa: BLE001
        print(f"  terminal info: no reusable copy ({type(exc).__name__})")
    found = fundamentals(symbols)
    # A thin fetch (rate limit) keeps the older figures rather than blanking them.
    if old and len(found) < len(old["companies"]) // 2:
        found, stamp = old["companies"], old["built"]
    else:
        stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    Path(out).write_text("window.__INFO__ = " + json.dumps({"built": stamp, "companies": found}) + ";\n")
    print(f"  terminal info: {len(found)} companies")


def london_currencies(symbols):
    import yfinance as yf
    from concurrent.futures import ThreadPoolExecutor

    def one(s):
        try:
            return s, yf.Ticker(s).fast_info["currency"]
        except Exception:  # noqa: BLE001
            return s, None

    with ThreadPoolExecutor(8) as pool:
        return {s: c for s, c in pool.map(one, [s for s in symbols if s.endswith(".L")]) if c}


def main(out, extra=()):
    symbols = sorted(set(UNIVERSE) | set(extra))
    items, errors = news()
    try:
        prices = quotes(symbols)
        for s, ccy in london_currencies(list(prices)).items():
            prices[s]["c"] = ccy
    except Exception as exc:  # noqa: BLE001
        print(f"  terminal quotes failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        prices = {}
    payload = {"built": datetime.now(timezone.utc).isoformat(timespec="seconds"), "news": items,
               "newsErrors": errors, "quotes": prices,
               "missing": [s for s in symbols if s not in prices]}
    Path(out).write_text("window.__FEED__ = " + json.dumps(payload, separators=(",", ":")) + ";\n")
    info_step(Path(out).with_name("info.js"), symbols)
    print(f"  terminal: {len(items)} headlines ({errors or 'no feed errors'}), "
          f"{len(prices)}/{len(symbols)} prices")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else HERE / "feed.js")

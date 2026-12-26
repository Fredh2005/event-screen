"""How small and mid-cap drug stocks actually traded around FDA decision dates.

Reads events.json, pulls daily closes from Yahoo and writes study.js. Measurement
of what happened, not a forecast. Never raises out of main(): a failed study must
not stop the screen from publishing.

Windows, in trading days. D is the first session on or after the decision date.
EXIT is two sessions before D, so an announcement a day early is not counted as
run-up. Every return has XBI's return over the same sessions subtracted ("x_").
"""

import json
import math
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from statistics import mean, median

HERE = Path(__file__).parent
BENCH = "XBI"
RUNUPS = (40, 20, 10, 5)


def pct(a, b):
    return round(100.0 * (b / a - 1.0), 2)


def measure(event, closes, bench):
    """closes, bench: lists of (date, close) oldest first. Returns a row or None."""
    d = date.fromisoformat(event["d"])
    bmap = dict(bench)
    series = [(day, px) for day, px in closes if day in bmap]
    i = next((k for k, (day, _) in enumerate(series) if day >= d), None)
    # The stock must have traded around the date, with a session after D.
    if i is None or i < 2 or i + 1 >= len(series) or (series[i][0] - d).days > 6:
        return None
    exit_i = i - 2

    def ret(a, b):
        if a < 0 or b >= len(series):
            return None, None
        (da, pa), (db, pb) = series[a], series[b]
        raw = pct(pa, pb)
        return raw, round(raw - pct(bmap[da], bmap[db]), 2)

    row = dict(event)
    for n in RUNUPS:
        row[f"r{n}"], row[f"x_r{n}"] = ret(exit_i - n, exit_i)
    row["react"], row["x_react"] = ret(exit_i, i + 1)
    row["hold"], row["x_hold"] = ret(exit_i - 20, i + 5)
    row["px"] = round(series[exit_i][1], 2)
    return row


def fetch(symbols):
    import yfinance as yf

    frame = yf.download(symbols, start="2022-09-01", auto_adjust=True,
                        progress=False, group_by="ticker", threads=True)
    out = {}
    for s in symbols:
        try:
            col = frame[s]["Close"].dropna()
        except KeyError:
            continue
        out[s] = [(ix.date(), float(v)) for ix, v in col.items() if not math.isnan(v) and v > 0]
    for s in symbols:                       # a batch can drop a few; ask again singly
        if out.get(s):
            continue
        try:
            col = yf.Ticker(s).history(start="2022-09-01", auto_adjust=True)["Close"].dropna()
            out[s] = [(ix.date(), float(v)) for ix, v in col.items() if v > 0]
        except Exception as exc:  # noqa: BLE001
            print(f"  study: no history for {s}: {type(exc).__name__}")
    return out


def headline(rows):
    """Count, median, average and share above zero for each window and outcome."""
    out = {}
    for key in [f"x_r{n}" for n in RUNUPS] + ["x_react", "x_hold"]:
        for tag in ("all", "a", "c"):
            v = sorted(r[key] for r in rows if r[key] is not None and tag in ("all", r["o"]))
            if v:
                out[f"{key} {tag}"] = [len(v), round(median(v), 2), round(mean(v), 2),
                                       round(100 * sum(x > 0 for x in v) / len(v))]
    out["react_down_30"] = sum(1 for r in rows if (r["x_react"] or 0) <= -30)
    out["react_up_30"] = sum(1 for r in rows if (r["x_react"] or 0) >= 30)
    return out


def build(events, prices):
    rows, missing = [], []
    bench = prices.get(BENCH) or []
    for e in events:
        row = measure(e, prices.get(e["t"]) or [], bench)
        if row:
            rows.append(row)
        else:
            missing.append(e)
    return rows, missing


def main(out):
    events = json.loads((HERE / "events.json").read_text())
    try:
        prices = fetch(sorted({e["t"] for e in events} | {BENCH}))
        rows, missing = build(events, prices)
    except Exception as exc:  # noqa: BLE001
        print(f"  study failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        rows, missing = [], events
    payload = {"built": datetime.now(timezone.utc).isoformat(timespec="minutes"),
               "listed": len(events), "headline_n_median_mean_pctpos": headline(rows), "rows": rows,
               "missing": [f'{m["t"]} {m["d"]}' for m in missing]}
    Path(out).write_text("window.__STUDY__ = " + json.dumps(payload) + ";\n")
    print(f"  study: {len(rows)}/{len(events)} events priced; missing {payload['missing']}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else HERE / "study.js")

import feed

xml = b"""<rss><channel><item><title>A &amp; B</title><link>https://www.cnbc.com/x.html</link>
<pubDate>Sat, 26 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>bad</title><link>javascript:alert(1)</link><pubDate>Sat, 26 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>"""
got = feed.parse_feed(xml, "Top")
assert len(got) == 1 and got[0]["t"] == "A & B" and got[0]["d"].startswith("2026-12-26T10:00"), got
r = feed.row([10.0, float("nan"), 11.0, 12.1])
assert r["p"] == 12.1 and r["pc"] == 11.0 and r["m"] == 21.0, r
assert feed.row([1.0]) is None
assert feed.currency("BBY.L") == "GBp" and feed.currency("VWRP.L") == "GBP" and feed.currency("AAPL") == "USD"
assert len(feed.UNIVERSE) == len(set(feed.UNIVERSE))
assert feed.company({"shortName": "X", "trailingPE": float("inf"), "marketCap": 5, "junk": 1}) == {"name": "X", "cap": 5}
print("feed ok")

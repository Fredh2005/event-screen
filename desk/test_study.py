from datetime import date, timedelta
import study

days = [date(2024, 1, 1) + timedelta(n) for n in range(200)]
days = [d for d in days if d.weekday() < 5]
bench = [(d, 100.0) for d in days]
D = days[80]
i = 80
px = [10.0] * len(days)
for k in range(i - 22, len(days)):
    px[k] = 10.0
px[i - 2] = 12.0                 # exit session: +20% run-up
px[i - 1] = px[i] = px[i + 1] = 6.0   # then -50%
row = study.measure({"d": D.isoformat(), "t": "X", "n": "X", "o": "c"}, list(zip(days, px)), bench)
assert row["r20"] == 20.0 and row["x_r20"] == 20.0, row
assert row["react"] == -50.0, row
assert study.measure({"d": "2030-01-01", "t": "X"}, list(zip(days, px)), bench) is None
assert study.measure({"d": D.isoformat(), "t": "X"}, [], bench) is None
assert study.headline([row])["x_react all"] == [1, -50.0, -50.0, 0]
print("study ok")

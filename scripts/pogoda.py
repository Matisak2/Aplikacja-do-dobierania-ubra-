#!/usr/bin/env python3
"""Pobiera prognozę pogody dla Szczecina i zapisuje ją jako JSON
w formacie, który czyta aplikacja Szafa (dokument db `weather/szczecin`).

Źródło: MET Norway (api.met.no, darmowe, bez klucza).
Użycie:  python3 scripts/pogoda.py > pogoda.json
"""
import json
import sys
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

LAT, LON = 53.4285, 14.5528
TZ = ZoneInfo("Europe/Warsaw")
URL = f"https://api.met.no/weatherapi/locationforecast/2.0/complete?lat={LAT}&lon={LON}"
UA = "SzafaApp/1.0 (+https://github.com/Matisak2/Aplikacja-do-dobierania-ubra-)"

# Pory dnia (godziny lokalne) używane przez aplikację.
SLOTS = {"rano": range(6, 11), "dzien": range(11, 17), "wieczor": range(17, 22)}

SYMBOL_PL = {
    "clearsky": "bezchmurnie", "fair": "przeważnie słonecznie",
    "partlycloudy": "częściowe zachmurzenie", "cloudy": "pochmurno", "fog": "mgła",
    "lightrain": "słaby deszcz", "rain": "deszcz", "heavyrain": "ulewa",
    "lightrainshowers": "przelotny deszcz", "rainshowers": "przelotne opady",
    "heavyrainshowers": "silne przelotne opady",
    "lightsleet": "słaby deszcz ze śniegiem", "sleet": "deszcz ze śniegiem",
    "heavysleet": "silny deszcz ze śniegiem", "lightsleetshowers": "przelotny deszcz ze śniegiem",
    "sleetshowers": "przelotny deszcz ze śniegiem", "heavysleetshowers": "silny deszcz ze śniegiem",
    "lightsnow": "słaby śnieg", "snow": "śnieg", "heavysnow": "intensywny śnieg",
    "lightsnowshowers": "przelotny śnieg", "snowshowers": "przelotny śnieg",
    "heavysnowshowers": "silne opady śniegu",
}


def kind_of(symbol: str) -> str:
    s = symbol or ""
    if "thunder" in s:
        return "burza"
    if "snow" in s:
        return "snieg"
    if "sleet" in s:
        return "snieg"
    if "rain" in s:
        return "deszcz"
    if s.startswith("fog"):
        return "mgla"
    if s.startswith("cloudy"):
        return "chmury"
    if s.startswith("partlycloudy") or s.startswith("fair"):
        return "przejasnienia"
    return "slonce"


def describe(symbol: str) -> str:
    base = (symbol or "").split("_")[0]
    thunder = "andthunder" in base
    base = base.replace("andthunder", "")
    txt = SYMBOL_PL.get(base, base)
    return txt + (" z burzą" if thunder else "")


def avg(xs):
    return round(sum(xs) / len(xs), 1) if xs else None


def windows(hours):
    """Zbiór godzin z opadem -> lista przedziałów [{from, to}] w godzinach 6-22."""
    hs = sorted(h for h in hours if 6 <= h < 22)
    out = []
    for h in hs:
        if out and out[-1]["to"] == h:
            out[-1]["to"] = h + 1
        else:
            out.append({"from": h, "to": h + 1})
    return out


def main():
    req = urllib.request.Request(URL, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.load(r)

    days = defaultdict(lambda: {"t": [], "feel": [], "wind": [], "gust": [], "prob": [],
                                "rain": 0.0, "symbols": [], "wet": set(), "slots": defaultdict(lambda: {"t": [], "feel": []})})
    for ts in data["properties"]["timeseries"]:
        t_utc = datetime.fromisoformat(ts["time"].replace("Z", "+00:00"))
        t = t_utc.astimezone(TZ)
        d = days[t.date().isoformat()]
        inst = ts["data"]["instant"]["details"]
        n1 = ts["data"].get("next_1_hours")
        n6 = ts["data"].get("next_6_hours")
        temp = inst.get("air_temperature")
        feel = inst.get("apparent_air_temperature", temp)
        d["t"].append(temp)
        d["feel"].append(feel)
        d["wind"].append(inst.get("wind_speed", 0))
        if "wind_speed_of_gust" in inst:
            d["gust"].append(inst["wind_speed_of_gust"])
        for name, hours in SLOTS.items():
            if t.hour in hours:
                d["slots"][name]["t"].append(temp)
                d["slots"][name]["feel"].append(feel)
        nxt = n1 or n6
        if nxt:
            det = nxt.get("details", {})
            if "probability_of_precipitation" in det and 6 <= t.hour <= 22:
                d["prob"].append(det["probability_of_precipitation"])
            # Suma opadów: godzinowe kroki z next_1_hours, dalej 6-godzinne.
            if n1:
                d["rain"] += det.get("precipitation_amount", 0) or 0
            elif n6 and t_utc.hour % 6 == 0:
                d["rain"] += det.get("precipitation_amount", 0) or 0
            # Godziny z opadem (lokalnie 6-22): kroki godzinowe dokładnie, 6-godzinne blokami.
            amount = det.get("precipitation_amount", 0) or 0
            prob = det.get("probability_of_precipitation", 0) or 0
            if n1 and (amount >= 0.1 or prob >= 50):
                d["wet"].add(t.hour)
            elif not n1 and n6 and t_utc.hour % 6 == 0 and (amount >= 0.5 or prob >= 50):
                for h in range(t.hour, t.hour + 6):
                    if h < 24:
                        d["wet"].add(h)
            sym = nxt.get("summary", {}).get("symbol_code")
            if sym and 7 <= t.hour <= 20:
                d["symbols"].append(sym)

    out = []
    for date in sorted(days)[:7]:
        d = days[date]
        if len(d["t"]) < 2:
            continue
        syms = d["symbols"] or ["cloudy"]
        # Najbardziej "znaczący" symbol dnia: opady wygrywają z chmurami.
        rank = {"burza": 6, "snieg": 5, "deszcz": 4, "mgla": 3, "chmury": 2, "przejasnienia": 1, "slonce": 0}
        counts = defaultdict(int)
        for s in syms:
            counts[s] += 1
        main_sym = max(counts, key=lambda s: (counts[s] >= 2 or len(syms) < 3, rank[kind_of(s)], counts[s]))
        slots = {k: {"t": avg(v["t"]), "feel": avg(v["feel"])} for k, v in d["slots"].items() if v["t"]}
        out.append({
            "date": date,
            "tmin": round(min(d["t"]), 1), "tmax": round(max(d["t"]), 1),
            "feelMin": round(min(d["feel"]), 1), "feelMax": round(max(d["feel"]), 1),
            "slots": slots,
            "rainProb": round(max(d["prob"])) if d["prob"] else None,
            "rainMm": round(d["rain"], 1),
            "windMax": round(max(d["wind"]), 1),
            "gustMax": round(max(d["gust"]), 1) if d["gust"] else None,
            "rainWindows": windows(d["wet"]),
            "symbol": main_sym, "kind": kind_of(main_sym), "text": describe(main_sym),
        })

    doc = {
        "city": "Szczecin",
        "source": "MET Norway (api.met.no)",
        "updatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "days": out,
    }
    json.dump(doc, sys.stdout, ensure_ascii=False, indent=1)
    print()


if __name__ == "__main__":
    main()

# -*- coding: utf-8 -*-
"""Naechste Veroeffentlichungstermine (USA) fuer den PDF-Report -> daten/termine.js.

Quellen:
  1. FRED-Veroeffentlichungskalender (Schluessel aus FRED_API_KEY, wie die anderen Skripte)
  2. OFFIZIELL: Termine der Behoerden, die FRED noch nicht fuehrt (Stand 2026-12-20).
     Sobald FRED fuer eine Veroeffentlichung einen Termin in der Naehe hat, gilt FRED.
Auf dem Server (GitHub Actions) zeigt DASHBOARD_DATEN auf den Ordner "daten".
Schlaegt FRED fehl, bleibt die bestehende Datei stehen.
"""
import datetime
import json
import os
import time
import urllib.parse
import urllib.request

HIER = os.path.dirname(os.path.abspath(__file__))
ZIEL_ORDNER = os.environ.get("DASHBOARD_DATEN") or os.path.join(HIER, "..", "..", "01_Website", "daten")

# Schluessel: FRED-Release-ID oder eigener Name. Wert: (Bereiche, Anzeigename)
REIHEN = {
    50: (["arbeit"], "Arbeitsmarktbericht (NFP)"),
    192: (["arbeit"], "JOLTS"),
    180: (["arbeit"], "Initial Claims"),
    11: (["arbeit"], "Employment Cost Index"),
    10: (["infl"], "CPI"),
    46: (["infl"], "PPI"),
    "michigan": (["infl", "wachs"], "Michigan-Umfrage"),
    53: (["wachs"], "BIP"),
    386: (["wachs"], "GDPNow"),
    95: (["wachs"], "Auftragseing\u00e4nge"),
    27: (["wachs"], "Baugenehmigungen"),
    187: (["plumb"], "FED Stress Index"),
    "fomc": (["zins"], "FOMC-Zinsentscheid"),
    "fomc_sep": (["zins"], "FOMC mit Dot Plot"),
}

# bls.gov/schedule, bea.gov/news/schedule, census.gov/economic-indicators/calendar-listview.html,
# sca.isr.umich.edu, federalreserve.gov/monetarypolicy/fomccalendars.htm (abgerufen 2026-12-20)
OFFIZIELL = {
    50: ["2027-01-08", "2027-02-05", "2027-03-05"],
    192: ["2027-01-05", "2027-02-02", "2027-03-09", "2027-03-30"],
    11: ["2027-01-29"],
    10: ["2027-01-13", "2027-02-11", "2027-03-10"],
    46: ["2027-01-14", "2027-02-12", "2027-03-12"],
    53: ["2027-01-28", "2027-02-25", "2027-03-31"],
    95: ["2027-01-27", "2027-02-25", "2027-03-25"],
    27: ["2027-01-20", "2027-02-18", "2027-03-17"],
    "michigan": ["2027-01-08"],
    "fomc": ["2027-01-27", "2027-04-28", "2027-07-28", "2027-10-27", "2028-01-26"],
    "fomc_sep": ["2027-03-17", "2027-06-09", "2027-09-15", "2027-11-17"],
}


def fred_termine(release_id, schluessel, ab):
    p = {"release_id": release_id, "api_key": schluessel, "file_type": "json", "sort_order": "asc",
         "include_release_dates_with_no_data": "true", "realtime_start": ab,
         "realtime_end": "9999-12-31", "limit": 1000}
    url = "https://api.stlouisfed.org/fred/release/dates?" + urllib.parse.urlencode(p)
    for versuch in range(3):
        try:
            with urllib.request.urlopen(url, timeout=40) as r:
                return [e["date"] for e in json.load(r)["release_dates"]]
        except Exception:
            if versuch == 2:
                raise RuntimeError("FRED-Kalender fuer Release %s nicht abrufbar" % release_id)
            time.sleep(5 * (versuch + 1))


def nah(datum, liste, tage=12):
    d = datetime.date.fromisoformat(datum)
    return any(abs((datetime.date.fromisoformat(x) - d).days) <= tage for x in liste)


def main():
    schluessel = os.environ.get("FRED_API_KEY", "").strip()
    if not schluessel:
        raise SystemExit("FRED_API_KEY fehlt")
    ab = str(datetime.date.today() - datetime.timedelta(days=420))
    termine = []
    for rid, (bereiche, name) in REIHEN.items():
        daten = fred_termine(rid, schluessel, ab) if isinstance(rid, int) else []
        daten = sorted(set(daten) | {d for d in OFFIZIELL.get(rid, []) if not nah(d, daten)})
        termine += [{"d": d, "b": b, "n": name} for d in daten for b in bereiche]
        time.sleep(0.4)
    termine.sort(key=lambda t: (t["d"], t["b"], t["n"]))
    inhalt = {"erzeugt": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), "termine": termine}
    os.makedirs(ZIEL_ORDNER, exist_ok=True)
    with open(os.path.join(ZIEL_ORDNER, "termine.js"), "w", encoding="utf-8") as f:
        f.write("window.TERMINE_DATEN = " + json.dumps(inhalt, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print("termine.js geschrieben:", len(termine), "Eintraege")


if __name__ == "__main__":
    main()

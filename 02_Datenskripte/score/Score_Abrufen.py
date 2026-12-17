# -*- coding: utf-8 -*-
"""USD-Score fuer das Makro-Dashboard: rechnet alle Scores und schreibt daten/score.js.

Aufruf lokal:  python -X utf8 Score_Abrufen.py
Auf dem Server (GitHub Actions): Umgebungsvariable DASHBOARD_DATEN zeigt auf den Ordner "daten".
Die Rechenregeln stehen in 09_Trading_Plan/05_USD_Score.md (Abschnitt 3 bis 3i), die Module sind Kopien
der Verlaufsskripte (USD_Score_*_Verlauf.py). Ohne PDF-Ausgabe.
"""
import datetime as dt
import json
import os
import sys

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
os.environ.setdefault("MPLBACKEND", "Agg")

import numpy as np                                  # noqa: E402
import pandas as pd                                 # noqa: E402
import USD_Score_Inflation_Verlauf as I             # noqa: E402
import USD_Score_Wachstum_Verlauf as W              # noqa: E402

ZIEL_ORDNER = os.environ.get("DASHBOARD_DATEN") or os.path.join(HIER, "..", "..", "01_Website", "daten")
WEB_LOKAL = os.path.join(ZIEL_ORDNER, "webquellen.js")

# Auf dem Server zuerst die frisch geholte lokale Datei nehmen (der Schritt "Webquellen" laeuft vorher),
# sonst die veroeffentlichte Seite.
_orig = I.webquellen


def _webquellen():
    if os.path.exists(WEB_LOKAL):
        try:
            s = open(WEB_LOKAL, encoding="utf-8").read()
            return json.loads(s[s.index("=") + 1:].strip().rstrip(";"))["reihen"], "lokale Datei"
        except Exception:
            pass
    return _orig()


I.webquellen = _webquellen
W.I.webquellen = _webquellen

SPALTEN = ["wachstum", "arbeit", "zins", "infl", "kombi4", "dxy",
           "g1", "g2", "g3", "gA", "gB", "gC", "gD", "gE"]


def reihe(d, k):
    return [None if pd.isna(v) else round(float(v), 1 if k != "dxy" else 2) for v in d[k]]


def main():
    d, tp_stand, web_quelle, stand = W.rechnen()
    d = d[[c for c in SPALTEN if c in d.columns]]
    letzte = {}
    for k in d.columns:
        s = d[k].dropna()
        if len(s):
            letzte[k] = {"wert": round(float(s.iloc[-1]), 1 if k != "dxy" else 2), "datum": s.index[-1].strftime("%Y-%m-%d")}
    daten = {
        "bereich": "USD-Score",
        "erzeugt": dt.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "gewichte": {"zins": 38, "infl": 22.2, "arbeit": 22.2, "wachstum": 17.6},
        "quelleWeb": web_quelle,
        "datenstand": {k: str(v) for k, v in stand.items()},
        "termPremiumBis": tp_stand.strftime("%Y-%m-%d"),
        "letzte": letzte,
        "tage": [t.strftime("%Y-%m-%d") for t in d.index],
        "reihen": {k: reihe(d, k) for k in d.columns},
    }
    os.makedirs(ZIEL_ORDNER, exist_ok=True)
    ziel = os.path.join(ZIEL_ORDNER, "score.js")
    with open(ziel, "w", encoding="utf-8") as f:
        f.write("window.SCORE_DATEN = " + json.dumps(daten, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print("geschrieben:", ziel, os.path.getsize(ziel), "Bytes,", len(d), "Tage")
    print({k: v["wert"] for k, v in letzte.items()})


if __name__ == "__main__":
    main()

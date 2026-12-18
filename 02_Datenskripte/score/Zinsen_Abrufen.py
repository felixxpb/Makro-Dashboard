# -*- coding: utf-8 -*-
"""Zinsen-Seite des Makro-Dashboards: schreibt daten/zinsen.js mit den Kennzahlen des Zins-Scores.

Ersetzt Daten-Abrufen-Zinsen.ps1 (Leitzinsen der anderen Notenbanken, 10J-Rendite, Spread entfallen).
Kennzahlen = Parameter des Zins-Scores (05_USD_Score.md, Abschnitte 3e/3f):
  Nr. 12  FED_LEITZINS      Fed Funds Target Range, Mitte (FRED DFEDTARU/DFEDTARL)
  Nr. 3   dotplot           FOMC Dot Plot, Median je Jahr (feste Tabelle SEPS + FRED FEDTARMD/FEDTARMDLR)
  Nr. 13  DGS2              2-jaehrige Rendite (FRED)
  Nr. 14  DGS2_ABSTAND      2-jaehrige Rendite minus Leitzins-Mitte
  Nr. 18  DFII10            Realrendite 10 Jahre (FRED)
  Nr. 19  T10YIE            Breakeven 10 Jahre (FRED)
  Nr. 23  THREEFYTP10       Term Premium 10 Jahre (New York Fed ACM ueber FRED)
  Nr. 24  ZB_FUTURE + DXY   30J-Anleihe-Future (ZB=F) und Dollar-Index (Yahoo)
Aufruf lokal: python -X utf8 Zinsen_Abrufen.py     Server: Umgebungsvariable DASHBOARD_DATEN zeigt auf "daten".
"""
import csv
import datetime as dt
import io
import json
import os
import sys

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
os.environ.setdefault("MPLBACKEND", "Agg")

import pandas as pd                                  # noqa: E402
import USD_Score_Zins_Verlauf as u                   # noqa: E402
import USD_Score_Zins_DXY_2Jahre as z2               # noqa: E402

ZIEL_ORDNER = os.environ.get("DASHBOARD_DATEN") or os.path.join(HIER, "..", "..", "01_Website", "daten")
VON = "2015-01-01"
JETZT = dt.datetime.now().strftime("%Y-%m-%d %H:%M")


def fred(reihe):
    zeilen = list(csv.reader(io.StringIO(u.holen(
        f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={reihe}&cosd={VON}"))))[1:]
    return pd.Series({pd.Timestamp(d): float(v) for d, v in zeilen if v not in ("", ".")}).sort_index()


def eintrag(rid, titel, fred_titel, serie, quelle, url, nachkomma=3):
    serie = serie.dropna()
    return {"id": rid, "titel": titel, "fredTitel": fred_titel, "frequenz": "Daily", "aktualisiert": JETZT,
            "quelle": quelle, "quelleUrl": url,
            "punkte": [{"d": d.strftime("%Y-%m-%d"), "v": round(float(v), nachkomma)} for d, v in serie.items()]}


def main():
    ru, rl = fred("DFEDTARU"), fred("DFEDTARL")
    mitte = ((ru + rl) / 2).dropna()
    dgs2 = fred("DGS2")
    # Abstand: 2J-Rendite minus Leitzins-Mitte, Leitzins auf die Handelstage der Rendite gelegt
    abstand = dgs2 - mitte.reindex(dgs2.index.union(mitte.index)).ffill().reindex(dgs2.index)
    reihen = {
        "FED_LEITZINS": eintrag("FED_LEITZINS", "FED Leitzins (Target Range Mitte)",
                                "Federal Funds Target Range, Mitte aus Ober- und Untergrenze", mitte,
                                "FRED, berechnet", "https://fred.stlouisfed.org/series/DFEDTARU"),
        "DGS2": eintrag("DGS2", "2Y-Rendite", "Market Yield on U.S. Treasury Securities at 2-Year Constant Maturity",
                        dgs2, "FRED", "https://fred.stlouisfed.org/series/DGS2"),
        "DGS2_ABSTAND": eintrag("DGS2_ABSTAND", "2Y-Rendite minus Leitzins",
                                "2-Year Treasury Yield minus Fed Funds Target (Mitte)", abstand,
                                "FRED, berechnet", "https://fred.stlouisfed.org/series/DGS2"),
        "DFII10": eintrag("DFII10", "Realrendite (10 Jahre)",
                          "Market Yield on U.S. Treasury Securities at 10-Year Constant Maturity, Inflation-Indexed",
                          fred("DFII10"), "FRED", "https://fred.stlouisfed.org/series/DFII10"),
        "T10YIE": eintrag("T10YIE", "Breakeven-Inflation (10 Jahre)", "10-Year Breakeven Inflation Rate",
                          fred("T10YIE"), "FRED", "https://fred.stlouisfed.org/series/T10YIE"),
        "THREEFYTP10": eintrag("THREEFYTP10", "Term Premium (10 Jahre)",
                               "Term Premium on a 10 Year Zero Coupon Bond (New York Fed)", fred("THREEFYTP10"),
                               "FRED (New York Fed)", "https://fred.stlouisfed.org/series/THREEFYTP10"),
    }
    # Yahoo: Anleihe-Future und Dollar-Index, nur Handelstage
    for rid, symbol, titel in (("ZB_FUTURE", "ZB=F", "30J-Anleihe-Future (ZB)"), ("DXY", "DX-Y.NYB", "US-Dollar-Index (DXY)")):
        reihen[rid] = eintrag(rid, titel, symbol, u.yahoo(symbol, "10y"), "Yahoo Finance",
                              "https://finance.yahoo.com/quote/" + symbol.replace("=", "%3D"), 2)

    # Dot Plot: neueste Projektion (SEPS, bei neuer Sitzung automatisch aus FRED ergaenzt)
    print("Dot Plot:", z2.seps_ergaenzen())
    runde, werte = z2.SEPS[-1]
    lang = None
    try:
        lr = fred("FEDTARMDLR")
        lang = float(lr.iloc[-1])
    except Exception as e:
        print("Langfristwert nicht abrufbar:", e)
    daten = {
        "bereich": "Zinsen", "erzeugt": JETZT, "reihen": reihen,
        "dotplot": {"rundeDatum": runde.strftime("%Y-%m-%d"),
                    "ziele": [{"jahr": j, "wert": v} for j, v in sorted(werte.items()) if j >= runde.year],
                    "langfristig": lang, "quelle": "FRED", "quelleUrl": "https://fred.stlouisfed.org/series/FEDTARMD",
                    "hinweis": "FOMC Summary of Economic Projections, oeffentlich vierteljaehrlich veroeffentlicht (Maerz/Juni/September/Dezember)."},
    }
    os.makedirs(ZIEL_ORDNER, exist_ok=True)
    ziel = os.path.join(ZIEL_ORDNER, "zinsen.js")
    with open(ziel, "w", encoding="utf-8") as f:
        f.write("window.ZINSEN_DATEN = " + json.dumps(daten, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print("geschrieben:", ziel, os.path.getsize(ziel), "Bytes")
    for k, v in reihen.items():
        print(" ", k, len(v["punkte"]), "Punkte, letzter:", v["punkte"][-1])


if __name__ == "__main__":
    main()

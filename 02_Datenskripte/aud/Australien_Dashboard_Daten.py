# -*- coding: utf-8 -*-
"""Daten fuer die AUD-Seiten im Makro-Dashboard (2026-12-30). Aufbau wie beim CAD.

Rechnet mit den Regeln aus Pilot_Australien_Score.py (von Felix festgelegt) und schreibt
daten/aus.js (Zeitreihen der Kacheln) und daten/aus-score.js (Scores). Laedt nichts hoch.
Laeuft auf dem PC und im GitHub-Workflow des Dashboards (dort zeigt DASHBOARD_DATEN auf den Ordner daten).
Aufruf: python -I -B -X utf8 Australien_Dashboard_Daten.py
"""
import datetime as dt
import json
import os
import sys

sys.dont_write_bytecode = True
HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.append(HIER)

import pandas as pd

import Pilot_Australien_Score as K

I, u = K.I, K.u
DATEN = os.environ.get("DASHBOARD_DATEN") or os.path.join(HIER, "..", "..", "05_Dashboard", "01_Website", "daten")

# Gruppen je Bereich; Werte ohne Daten werden beim Rechnen uebersprungen
GRUPPEN = {
    "zins": {"a": ["n12"], "b": ["n13", "n14"], "c": ["n18", "n19", "n24"]},
    "infl": {"b1": ["cpi", "core"], "b2": ["ppi"], "b3": ["aig_preis"], "b4": ["erw5", "erw1"],
             "b5": ["gscpi"], "b6": ["brent"]},
    "arbeit": {"g1": ["aig_besch", "jobseeker"], "g2": ["paar_a", "paar_b", "paar_c"],
               "g3": ["beschaeftigung", "alq"]},
    "wachstum": {"gA": ["gdp"], "gB": ["neuauftr", "bestand", "aktivitaet", "kuenftige_verkaeufe"],
                 "gC": ["auftragstrend", "auftr_lief"], "gD": ["verbraucher", "kleine_firmen", "firmenstimmung"],
                 "gE": ["cli"], "gF": ["eisenerz", "gold"]},
}

RBA = "https://www.rba.gov.au/statistics/tables/"
ABS_CPI = "https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/consumer-price-index-australia/latest-release"
ABS_PREISE = "https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation"
ABS_LF = "https://www.abs.gov.au/statistics/labour/employment-and-unemployment/labour-force-australia/latest-release"
ABS_JV = "https://www.abs.gov.au/statistics/labour/jobs/job-vacancies-australia/latest-release"
ABS_WPI = "https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/wage-price-index-australia/latest-release"
AIG = "https://www.australianindustrygroup.com.au/news-insights/research-economics/australian-industry-index/"
XERO = "https://www.xero.com/au/resources/small-business-insights/latest-australia/"
OECD = "https://data-explorer.oecd.org/"
YAHOO = "https://finance.yahoo.com/quote/"


def punkte(s, stellen=4):
    s = s.dropna()
    tage = [(x.start_time if isinstance(x, pd.Period) else x).strftime("%Y-%m-%d") for x in s.index]
    return [{"d": d, "v": round(float(v), stellen)} for d, v in zip(tage, s.values)]


def reihen(d, lohn, web, brent_kurs, jetzt):
    aus = {}

    def neu(k, titel, s, frequenz, quelle, url):
        aus[k] = {"id": k, "titel": titel, "frequenz": frequenz, "aktualisiert": jetzt, "quelle": quelle,
                  "quelleUrl": url, "punkte": punkte(s)}

    weg = "" if set(K.RBA_QUELLE.values()) == {"direkt"} else " (Kopie DBnomics)"
    rba = "Reserve Bank of Australia, Tabelle %s" + weg
    y2, leit = d["y2"].dropna(), d["leit"].dropna()
    neu("LEIT", "Leitzins (Cash Rate Target)", leit, "Daily", rba % "F1", RBA)
    neu("Y2", "2-jährige Rendite", y2, "Daily", rba % "F2", RBA)
    neu("Y2_ABSTAND", "2-jährige Rendite minus Leitzins", y2 - leit.reindex(y2.index.union(leit.index)).ffill()
        .reindex(y2.index), "Daily", "RBA, berechnet", RBA)
    neu("REAL", "Lange Realrendite", d["real"], "Daily", rba % "F2", RBA)
    neu("BE", "Lange Breakeven-Inflation", d["be"], "Daily", "RBA, berechnet", RBA)
    neu("LANG", "10-jährige Rendite", d["y10"], "Daily", rba % "F2", RBA)
    neu("AUDUSD", "AUDUSD", d["fx"], "Daily", "Yahoo Finance (AUDUSD=X)", YAHOO + "AUDUSD=X")

    neu("CPI", "Verbraucherpreise", d["cpi"], "Monthly", "ABS, Consumer Price Index", ABS_CPI)
    neu("CORE", "Kerninflation", d["core"], "Monthly", "ABS, Consumer Price Index", ABS_CPI)
    neu("PPI", "Erzeugerpreise", d["ppi"], "Quarterly", "ABS, Producer Price Indexes", ABS_PREISE)
    neu("AIG_PREIS", "Ai Group Einkaufspreise", d["aig_preis"], "Monthly", "Ai Group, Australian Industry Index", AIG)
    neu("ERW5", "Erwartungen Marktökonomen, 2 Jahre", d["erw5"], "Quarterly", "RBA, Tabelle G3", RBA)
    neu("ERW1", "Erwartungen Haushalte, 1 Jahr", d["erw1"], "Quarterly", "RBA, Tabelle G3", RBA)
    neu("GSCPI", "Global Supply Chain Pressure Index", I.monatsreihe(web["GSCPI"]["punkte"]), "Monthly",
        "New York Fed", "https://www.newyorkfed.org/research/policy/gscpi")
    neu("BRENT", "Ölpreis Brent", brent_kurs, "Daily", "Yahoo Finance (BZ=F)", YAHOO + "BZ=F")

    neu("AIG_BESCH", "Ai Group Beschäftigung", d["aig_besch"], "Monthly", "Ai Group, Australian Industry Index", AIG)
    emp_q = d["besch"].groupby(d["besch"].index.asfreq("Q")).mean()
    neu("VAC", "Offene-Stellen-Quote", 100 * d["stellen"] / (d["stellen"] + emp_q.reindex(d["stellen"].index)),
        "Quarterly", "ABS, Job Vacancies und Labour Force, berechnet", ABS_JV)
    neu("LOHN", "Löhne zum Vorjahr", lohn, "Quarterly", "ABS, Wage Price Index", ABS_WPI)
    neu("NFP", "Beschäftigung, Veränderung zum Vormonat", d["besch"].diff() * 1000, "Monthly",
        "ABS, Labour Force", ABS_LF)
    neu("URATE", "Arbeitslosenquote", d["alq"], "Monthly", "ABS, Labour Force", ABS_LF)

    neu("GDP", "Reales BIP, annualisiert", d["gdp"], "Quarterly", "RBA, Tabelle H1, berechnet", RBA)
    neu("NEUAUFTR", "Ai Group Neuaufträge", d["neuauftr"], "Monthly", "Ai Group, Australian Industry Index", AIG)
    neu("NAB_LAGE", "NAB Geschäftslage", d["nab_lage"], "Monthly", "NAB, laut RBA-Tabelle H3", RBA)
    neu("VERBR", "Verbraucherstimmung (OECD)", d["verbraucher"], "Monthly", "OECD", OECD)
    neu("XERO", "Umsatz der Kleinfirmen (Xero)", d["xero_umsatz"], "Monthly", "Xero Small Business Insights", XERO)
    neu("FIRMEN", "Firmenstimmung (OECD)", d["firmenstimmung"], "Monthly", "OECD", OECD)
    neu("CLI", "OECD Frühindikator", d["cli"], "Monthly", "OECD", OECD)
    neu("EISEN", "Eisenerz", d["eisenerz"], "Daily", "Yahoo Finance (TIO=F)", YAHOO + "TIO=F")
    neu("GOLD", "Gold", d["gold"], "Daily", "Yahoo Finance (GC=F)", YAHOO + "GC=F")
    return aus


def schreiben(datei, name, inhalt):
    with open(os.path.join(DATEN, datei), "w", encoding="utf-8") as f:
        f.write("window.%s = %s;\n" % (name, json.dumps(inhalt, ensure_ascii=False, separators=(",", ":"),
                                                        allow_nan=False)))


def main():
    jetzt = dt.datetime.now().strftime("%Y-%m-%d %H:%M")
    print("Handelstage aus dem USD-Score laden ...")
    j = K.js_daten(K.USD_SCORE)
    us = pd.DataFrame(j["reihen"], index=pd.to_datetime(j["tage"]))[["zins", "infl", "arbeit", "wachstum", "kombi4"]]
    idx = us.astype(float).dropna().index
    print("Australien laden ...")
    d = K.daten()
    lohn = K.reihe(K.js_daten(K.AUS_JS)["arbeitsmarkt"]["reihen"]["lohn"]["r"], "Q")
    web, _ = I.webquellen()
    br = u.yahoo("BZ=F", "5y")
    brent = K.preis_tage(br, I.MARKE_BRENT, idx)
    gscpi = I.tag_reihe(I.gscpi_score(I.monatsreihe(web["GSCPI"]["punkte"])), "gscpi", idx)
    p = K.bereiche(d, idx, brent, gscpi)
    sc, _ = K.zusammen(p, K.ANTEILE)

    fx = d["fx"].reindex(idx.union(d["fx"].index)).ffill().reindex(idx)
    liste = lambda s, st: [None if pd.isna(v) else round(float(v), st) for v in s]
    letzter = lambda s, st=1: {"wert": round(float(s.dropna().iloc[-1]), st),
                               "datum": s.dropna().index[-1].strftime("%Y-%m-%d")}
    komp, letzte = {}, {}
    for b, gruppen in GRUPPEN.items():
        w = K.ANTEILE[b]
        assert sorted(x for t in gruppen.values() for x in t if x in w) == sorted(w), b
        komp[b] = {k: letzter(p[k]) for k in w if k in p}
        for g, teil in gruppen.items():
            teil = [k for k in teil if k in p]
            if not teil:
                continue
            gew = pd.Series({k: w[k] for k in teil})
            da = p[teil].notna().mul(gew, axis=1).sum(axis=1)
            wert = p[teil].fillna(0).mul(gew, axis=1).sum(axis=1) / da
            komp[b][g] = letzte[g] = letzter(wert)
        letzte[b] = letzter(sc[b])
    letzte["kombi4"] = letzter(sc["gesamt"])
    letzte["dxy"] = letzter(fx, 4)

    ergebnis = {"bereich": "AUD-Score", "erzeugt": jetzt, "gewichte": K.BEREICHE,
                "tage": [t.strftime("%Y-%m-%d") for t in idx],
                "reihen": {**{b: liste(sc[b], 1) for b in K.BEREICHE}, "kombi4": liste(sc["gesamt"], 1),
                           "dxy": liste(fx, 4)},
                "letzte": letzte, "komp": komp}
    kacheln = reihen(d, lohn, web, br, jetzt)
    schreiben("aus-score.js", "SCORE_DATEN", ergebnis)
    schreiben("aus.js", "AUS_DATEN", {"bereich": "Australien", "erzeugt": jetzt, "reihen": kacheln})

    for tag in ("2026-12-28", idx[-1].strftime("%Y-%m-%d")):
        z = sc[:tag].iloc[-1]
        print("Score am", tag, {k: round(float(v), 1) for k, v in z.items()}, "AUDUSD", round(float(fx[:tag].iloc[-1]), 4))
    print("RBA-Weg:", K.RBA_QUELLE)
    print("Leere Tage je Kennzahl:", {k: int(n) for k, n in p.isna().sum().items() if n})
    for k, v in kacheln.items():
        print("  %-11s %5d  %s  %s" % (k, len(v["punkte"]), v["punkte"][-1]["d"], v["punkte"][-1]["v"]))


if __name__ == "__main__":
    main()

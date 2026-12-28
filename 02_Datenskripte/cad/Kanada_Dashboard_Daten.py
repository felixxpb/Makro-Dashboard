# -*- coding: utf-8 -*-
"""Daten fuer die CAD-Seiten im Makro-Dashboard (2026-12-28).

Rechnet mit den Regeln aus Pilot_Kanada_Score.py (von Felix festgelegt) und schreibt
daten/can.js (Zeitreihen der Kacheln) und daten/can-score.js (Scores).
Aufruf: python -I -B -X utf8 Kanada_Dashboard_Daten.py
"""
import datetime as dt
import json
import os
import sys

sys.dont_write_bytecode = True
HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.append(HIER)

import pandas as pd

import Pilot_Kanada_Score as K

I, u, A = K.I, K.u, K.A
DATEN = os.environ.get("DASHBOARD_DATEN") or os.path.join(HIER, "..", "..", "05_Dashboard", "01_Website", "daten")

GRUPPEN = {
    "zins": {"a": ["n12"], "b": ["n13", "n14"], "c": ["n18", "n19", "n24"]},
    "infl": {"b1": ["cpi", "core"], "b2": ["ppi", "cppi"], "b3": ["iv_preis"], "b4": ["erw5", "erw1"],
             "b5": ["gscpi"], "b6": ["brent"]},
    "arbeit": {"g1": ["iv_besch", "claims"], "g2": ["paar_a", "paar_b", "paar_c"], "g3": ["nfp", "urate"]},
    "wachstum": {"gA": ["gdp"], "gB": ["neuauftr", "bestand", "iv_akt", "fsi"], "gC": ["dg", "ratio"],
                 "gD": ["verbraucher", "cfib", "bos"], "gE": ["cli"], "gF": ["oel"]},
}

SC = "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid="
BOC = "https://www.bankofcanada.ca/valet/observations/"
BOS_SEITE = "https://www.bankofcanada.ca/publications/bos/"
CES_SEITE = "https://www.bankofcanada.ca/publications/canadian-survey-of-consumer-expectations/"


def punkte(s, stellen=4):
    s = s.dropna()
    tage = [(x.start_time if isinstance(x, pd.Period) else x).strftime("%Y-%m-%d") for x in s.index]
    return [{"d": d, "v": round(float(v), stellen)} for d, v in zip(tage, s.values)]


def reihen(d, web, brent_kurs, jetzt):
    aus = {}

    def neu(k, titel, s, frequenz, quelle, url):
        aus[k] = {"id": k, "titel": titel, "frequenz": frequenz, "aktualisiert": jetzt, "quelle": quelle,
                  "quelleUrl": url, "punkte": punkte(s)}

    boc, sc = "Bank of Canada", "Statistics Canada"
    y2, leit = d["y2"].dropna(), d["leit"].dropna()
    neu("LEIT", "Leitzins (Target Rate)", leit, "Daily", boc, BOC + "V39079")
    neu("Y2", "2-jährige Rendite", y2, "Daily", boc, BOC + "BD.CDN.2YR.DQ.YLD")
    neu("Y2_ABSTAND", "2-jährige Rendite minus Leitzins", y2 - leit.reindex(y2.index.union(leit.index)).ffill()
        .reindex(y2.index), "Daily", boc + ", berechnet", BOC + "BD.CDN.2YR.DQ.YLD")
    neu("REAL", "Lange Realrendite", d["real"], "Daily", boc, BOC + "BD.CDN.RRB.DQ.YLD")
    neu("BE", "Lange Breakeven-Inflation", d["be"], "Daily", boc + ", berechnet", BOC + "BD.CDN.RRB.DQ.YLD")
    neu("LANG", "Lange Rendite", d["ylang"], "Daily", boc, BOC + "BD.CDN.LONG.DQ.YLD")
    neu("CADUSD", "CADUSD", d["fx"], "Daily", boc + ", Kehrwert von USD/CAD", BOC + "FXUSDCAD")

    neu("CPI", "Verbraucherpreise", d["cpi"], "Monthly", sc + " 18-10-0004", SC + "1810000401")
    neu("CORE", "Kerninflation", d["core"], "Monthly", sc + " 18-10-0004", SC + "1810000401")
    neu("PPI", "Industriegüterpreise", d["ppi"], "Monthly", sc + " 18-10-0265", SC + "1810026501")
    neu("CPPI", "Industriegüterpreise ohne Energie", d["cppi"], "Monthly", sc + " 18-10-0265", SC + "1810026501")
    ivey = ("Ivey Business School", "https://iveypmi.uwo.ca/")
    neu("IVEY_PREIS", "Ivey Preise", d["iv"]["preis"], "Monthly", *ivey)
    neu("ERW5", "Inflationserwartung 5 Jahre", d["e5"], "Quarterly", boc + ", Verbraucherbefragung", CES_SEITE)
    neu("ERW1", "Inflationserwartung 1 Jahr", d["e1"], "Quarterly", boc + ", Verbraucherbefragung", CES_SEITE)
    neu("GSCPI", "Global Supply Chain Pressure Index", I.monatsreihe(web["GSCPI"]["punkte"]), "Monthly",
        "New York Fed", "https://www.newyorkfed.org/research/policy/gscpi")
    neu("BRENT", "Ölpreis Brent", brent_kurs, "Daily", "Yahoo Finance (BZ=F)",
        "https://finance.yahoo.com/quote/BZ=F")

    neu("IVEY_BESCH", "Ivey Beschäftigung", d["iv"]["besch"], "Monthly", *ivey)
    neu("CLAIMS", "Anträge Arbeitslosenversicherung", d["claims"], "Monthly", sc + " 14-10-0005", SC + "1410000501")
    neu("VAC", "Offene-Stellen-Quote", d["vac"], "Monthly", sc + " 14-10-0432", SC + "1410043201")
    kq = 100 * d["leavers"] / d["emp_roh"]
    tq = 100 * (d["leavers"] + d["losers"]) / d["emp_roh"]
    neu("TRENN", "Trennungen, Veränderung zum Vorjahr", tq - tq.shift(12), "Monthly",
        sc + " 14-10-0125, berechnet", SC + "1410012501")
    neu("KUEND", "Eigenkündigungen, Veränderung zum Vorjahr", kq - kq.shift(12), "Monthly",
        sc + " 14-10-0125, berechnet", SC + "1410012501")
    neu("LOHN_STD", "Stundenlohn zum Vorjahr", I.jahresrate(d["stundenlohn"]), "Monthly",
        sc + " 14-10-0063", SC + "1410006301")
    neu("LOHN_WOCHE", "Wochenverdienst zum Vorjahr", I.jahresrate(d["wochenlohn"]), "Monthly",
        sc + " 14-10-0223", SC + "1410022301")
    neu("NFP", "Beschäftigung, Veränderung zum Vormonat", d["emp"].diff() * 1000, "Monthly",
        sc + " 14-10-0287", SC + "1410028701")
    neu("URATE", "Arbeitslosenquote", d["urate"], "Monthly", sc + " 14-10-0287", SC + "1410028701")

    neu("GDP", "Reales BIP, annualisiert", d["gdp"], "Quarterly", "FRED (NGDPRSAXDCCAQ), berechnet",
        "https://fred.stlouisfed.org/series/NGDPRSAXDCCAQ")
    mfg = (sc + " 16-10-0047", SC + "1610004701")
    neu("NEUAUFTR", "Neue Aufträge der Industrie", d["no"] / 1e6, "Monthly", *mfg)
    neu("BESTAND", "Auftragsbestand der Industrie", d["uf"] / 1e6, "Monthly", *mfg)
    neu("IVEY_AKT", "Ivey PMI", d["iv"]["akt"], "Monthly", *ivey)
    neu("FSI", "Verkaufs-Indikatoren", d["fsi"], "Quarterly", boc + ", Business Outlook Survey", BOS_SEITE)
    neu("DG", "Neue Aufträge zum Vormonat", (d["no"] / d["no"].shift(1) - 1) * 100, "Monthly",
        sc + " 16-10-0047, berechnet", mfg[1])
    neu("RATIO", "Aufträge zu Lieferungen", d["no"] / d["sh"], "Monthly", sc + " 16-10-0047, berechnet", mfg[1])
    neu("CSCE", "Verbraucherstimmung (CSCE)", d["csce"], "Quarterly", boc + ", Verbraucherbefragung", CES_SEITE)
    neu("CFIB", "CFIB Business Barometer", d["cfib"], "Monthly", "CFIB",
        "https://www.cfib-fcei.ca/en/research-economic-analysis/business-barometer")
    neu("BOS", "Firmenstimmung (BOS)", d["bos"], "Quarterly", boc + ", Business Outlook Survey", BOS_SEITE)
    neu("CLI", "OECD Frühindikator", d["cli"], "Monthly", "OECD",
        "https://data-explorer.oecd.org/")
    return aus


def schreiben(datei, name, inhalt):
    with open(os.path.join(DATEN, datei), "w", encoding="utf-8") as f:
        f.write("window.%s = %s;\n" % (name, json.dumps(inhalt, ensure_ascii=False, separators=(",", ":"),
                                                        allow_nan=False)))


def main():
    jetzt = dt.datetime.now().strftime("%Y-%m-%d %H:%M")
    print("Handelstage aus dem USD-Score laden ...")
    s = K.holen(K.USD_SCORE)
    idx = pd.to_datetime(json.loads(s[s.index("=") + 1:].strip().rstrip(";"))["tage"])
    print("Kanada laden ...")
    d = K.daten_kanada()
    web, _ = I.webquellen()
    br = u.yahoo("BZ=F", "5y")
    teile = {n: I.auf_tage(50 + 65 * I.clip(I.tag_aenderung(br, pd.Timedelta(days=n), prozent=True) / m), idx)
             for n, m in I.MARKE_BRENT.items()}
    brent = I.gewichtet(teile, I.ZEIT_BRENT)
    gscpi = I.tag_reihe(I.gscpi_score(I.monatsreihe(web["GSCPI"]["punkte"])), "gscpi", idx)
    p, sc = K.bereiche_kanada(d, idx, brent, gscpi)

    fx = d["fx"].reindex(idx.union(d["fx"].index)).ffill().reindex(idx)
    liste = lambda s, st: [None if pd.isna(v) else round(float(v), st) for v in s]
    letzter = lambda s, st=1: {"wert": round(float(s.dropna().iloc[-1]), st),
                               "datum": s.dropna().index[-1].strftime("%Y-%m-%d")}
    komp, letzte = {}, {}
    for b, gruppen in GRUPPEN.items():
        w = K.ANTEILE[b]
        assert sorted(x for t in gruppen.values() for x in t) == sorted(w), b
        komp[b] = {k: letzter(p[k]) for k in w}
        for g, teil in gruppen.items():
            gew = pd.Series({k: w[k] for k in teil})
            da = p[teil].notna().mul(gew, axis=1).sum(axis=1)
            wert = p[teil].fillna(0).mul(gew, axis=1).sum(axis=1) / da
            komp[b][g] = letzte[g] = letzter(wert)
        letzte[b] = letzter(sc[b])
    letzte["kombi4"] = letzter(sc["gesamt"])
    letzte["dxy"] = letzter(fx, 4)

    ergebnis = {"bereich": "CAD-Score", "erzeugt": jetzt, "gewichte": K.BEREICHE,
                "tage": [t.strftime("%Y-%m-%d") for t in idx],
                "reihen": {**{b: liste(sc[b], 1) for b in K.BEREICHE}, "kombi4": liste(sc["gesamt"], 1),
                           "dxy": liste(fx, 4)},
                "letzte": letzte, "komp": komp}
    schreiben("can-score.js", "SCORE_DATEN", ergebnis)
    schreiben("can.js", "CAN_DATEN", {"bereich": "Kanada", "erzeugt": jetzt,
                                      "reihen": reihen(d, web, br, jetzt)})

    for tag in ("2026-12-22", idx[-1].strftime("%Y-%m-%d")):
        z = sc[:tag].iloc[-1]
        print("Score am", tag, {k: round(float(v), 1) for k, v in z.items()}, "CADUSD", round(float(fx[:tag].iloc[-1]), 4))
    print("Leere Tage je Kennzahl:", {k: int(n) for k, n in p.isna().sum().items() if n})
    for k, v in reihen(d, web, br, jetzt).items():
        print("  %-11s %5d  %s  %s" % (k, len(v["punkte"]), v["punkte"][-1]["d"], v["punkte"][-1]["v"]))


if __name__ == "__main__":
    main()

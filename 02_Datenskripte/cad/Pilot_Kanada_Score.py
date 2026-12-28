# -*- coding: utf-8 -*-
"""TESTLAUF Kanada-Score nach Felix' Festlegungen (Festlegungen_Kanada.md, Stand 2026-12-27).
Vergleich mit dem USD-Score, wie er im Dashboard steht (daten/score.js). Laeuft auf dem PC und im GitHub-Workflow des Dashboards.

Regeln: wo moeglich dieselben Funktionen wie beim USD-Score (05_Dashboard/02_Datenskripte/score).
Aufruf (liest die heruntergeladene CFIB-Datei, deshalb isoliert): python -I -B -X utf8 Pilot_Kanada_Score.py
"""
import io
import json
import os
import re
import glob
import sys
import time
import urllib.request

sys.dont_write_bytecode = True
HIER = os.path.dirname(os.path.abspath(__file__))
TB = os.path.normpath(os.path.join(HIER, "..", ".."))
sys.path.append(os.path.join(TB, "05_Dashboard", "02_Datenskripte", "score"))
sys.path.append(os.path.join(TB, "11_JPM_Prozess", "skripte"))
# im GitHub-Repository liegen diese Skripte unter 02_Datenskripte/cad, die USD-Skripte daneben unter score
sys.path.append(os.path.join(HIER, "..", "score"))
sys.path.append(HIER)

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import openpyxl
import pandas as pd

import Laender_Abrufen_CAN as can
import USD_Score_Wachstum_Verlauf as W

A, I = W.A, W.I
z2, u = I.z2, I.u
USD_SCORE = "https://felixxpb.github.io/Makro-Dashboard/daten/score.js"
VALET = "https://www.bankofcanada.ca/valet/"
# immer die neueste CFIB-Datei (Name endet auf Jahr-Monat)
CFIB_DATEI = max(glob.glob(os.path.join(glob.escape(os.path.join(HIER, "CFIB_Daten")), "CFIB_MBB-data-donnes-*.xlsx")),
                 default=os.path.join(HIER, "CFIB_Daten", "CFIB_MBB-data-donnes-fehlt.xlsx"))

# Sitzungen ohne Zinsaenderung (Ankuendigungstage), gelesen am 2026-12-27 auf bankofcanada.ca
# (Seite "Policy interest rate" und Pressemitteilungen vom 16.04. und 04.06.2025). Neue Termine hier nachtragen.
HALTE = ["2025-04-16", "2025-06-04", "2025-07-30", "2025-12-10", "2026-01-28", "2026-03-18", "2026-04-29",
         "2026-06-10", "2026-07-15", "2026-09-02"]
# Alle Zinstermine 2027 (Pressemitteilung der Bank of Canada vom 27.07.2026). Ein Termin zaehlt als "ohne Aenderung",
# sobald die Zinsreihe ueber ihn hinausgeht und an dem Tag nichts geaendert wurde. Termine 2028 hier ergaenzen.
TERMINE = ["2027-01-27", "2027-03-03", "2027-04-28", "2027-06-02", "2027-07-21", "2027-09-08", "2027-10-27",
           "2027-12-08"]
BEREICHE = {"zins": 38, "infl": 22.2, "arbeit": 22.2, "wachstum": 17.6}
# Anteile je Bereich in %
_STIMMUNG = 12.375 + 10.125 + 5.0625          # Verbraucher, CFIB, Firmenbefragung (halb so viel wie CFIB)
ANTEILE = {
    # Dot Plot -> Leitzins; FedWatch -> 2-Jahres-Werte; Term Premium -> uebrige Werte der Gruppe C
    "zins": {"n12": 33, "n13": 17.5, "n14": 17.5, "n18": 32 * .375 / .85, "n19": 32 * .275 / .85, "n24": 32 * .20 / .85},
    # 5y5y -> Ivey Preise und die beiden Erwartungen anteilig
    "infl": {"cpi": 10.92, "core": 13.08, "ppi": 7.735, "cppi": 9.265, "iv_preis": 15 * 32 / 26,
             "erw5": 8 * 32 / 26, "erw1": 3 * 32 / 26, "gscpi": 7, "brent": 20},
    # Challenger -> Ivey Beschaeftigung und Antraege anteilig
    "arbeit": {"iv_besch": 37 * 14.8 / 23.125, "claims": 37 * 8.325 / 23.125, "paar_a": 10, "paar_b": 10,
               "paar_c": 10, "nfp": 16.5, "urate": 16.5},
    # Oel 10 %, alles andere x 0,9; GDPNow -> BIP; FSI halb so viel wie die drei Auftragswerte
    "wachstum": {k: v * .9 for k, v in {
        "gdp": 30, "neuauftr": 27.5 / 3.5, "bestand": 27.5 / 3.5, "iv_akt": 27.5 / 3.5, "fsi": 27.5 / 7,
        "dg": 5, "ratio": 5, "verbraucher": 22.5 * 12.375 / _STIMMUNG, "cfib": 22.5 * 10.125 / _STIMMUNG,
        "bos": 22.5 * 5.0625 / _STIMMUNG, "cli": 10}.items()} | {"oel": 10},
}


def holen(url, versuche=4):
    for v in range(versuche):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            return urllib.request.urlopen(req, timeout=120).read().decode("utf-8", "ignore")
        except Exception:
            if v == versuche - 1:
                raise
            time.sleep(5 * (v + 1))


_holen = u.holen


def _holen_wiederholt(url):
    for versuch in range(4):
        try:
            return _holen(url)
        except Exception:
            if versuch == 3:
                raise
            time.sleep(5 * (versuch + 1))


u.holen = _holen_wiederholt


def voll(s, freq):
    s = s.sort_index()
    return s.reindex(pd.period_range(s.index[0], s.index[-1], freq=freq))


def monat(punkte):
    return voll(pd.Series({pd.Period(d[:7], "M"): v for d, v in punkte}), "M")


def tagesreihe(punkte):
    return pd.Series({pd.Timestamp(d): v for d, v in punkte}).sort_index()


def nach(tage_nach_monatsende):
    return lambda p: I.bd(p.end_time.normalize() + pd.Timedelta(days=tage_nach_monatsende))


# Naeherungen der Veroeffentlichungstermine (Tage nach Monats- bzw. Quartalsende)
I.REL.update({"ca_cpi": nach(18), "ca_lfs": nach(6), "ca_ppi": nach(20), "ca_claims": nach(50),
              "ca_mfg": nach(45), "ca_vac": nach(50), "ca_lohn2": nach(58), "cli": nach(10),
              "ivey": nach(6), "cfib": nach(-10), "ca_gdp": nach(60), "ca_umfrage": nach(10),
              # A.jolts_kombi und A.tabelle_tage nutzen feste Namen; hier gelten die kanadischen Termine
              "jolts": nach(6), "job": nach(6)})


# ---------- Daten ----------
def valet_reihe(serie):
    o = json.loads(holen(VALET + "observations/%s/json" % serie))["observations"]
    return voll(pd.Series({pd.Period(x["d"], "Q"): float(x[serie]["v"]) for x in o if x.get(serie, {}).get("v")}), "Q")


def csce_indikator():
    """Die Bank of Canada vergibt je Quartal einen neuen Reihennamen; den neuesten suchen."""
    alle = json.loads(holen(VALET + "lists/series/json"))["series"]
    treffer = [(m.groups(), n) for n, v in alle.items()
               if (m := re.fullmatch(r"CSCE_(\d{4})Q(\d)_C\d+_S\d+", n)) and v.get("label") == "CSCE indicator"]
    return valet_reihe(max(treffer)[1])


def ivey():
    t = pd.read_csv(os.path.join(HIER, "Ivey_Historie.csv"))
    ind = [pd.Period(str(x)[:7], "M") for x in t["Monat"]]
    return {k: voll(pd.Series(t[s].astype(float).values, index=ind), "M")
            for k, s in (("akt", "Ivey PMI"), ("besch", "Employment Index"), ("preis", "Prices Index"))}


def cfib():
    ws = openpyxl.load_workbook(CFIB_DATEI, read_only=True, data_only=True).worksheets[0]
    z = list(ws.iter_rows(values_only=True))
    zeile = next(r for r in z if r and str(r[0]).strip() == "Canada - outlook on 12 months")
    return voll(pd.Series({pd.Period(str(k)[:7], "M"): float(v) for k, v in zip(z[2][3:], zeile[3:])
                           if k and v not in (None, "")}), "M")


def daten_kanada():
    d = {}
    v = can.valet(["V39079", "BD.CDN.2YR.DQ.YLD", "BD.CDN.LONG.DQ.YLD", "BD.CDN.RRB.DQ.YLD", "FXUSDCAD"],
                  ab="2017-01-01")
    d["leit"] = tagesreihe(v["V39079"])
    d["y2"] = tagesreihe(v["BD.CDN.2YR.DQ.YLD"])
    d["ylang"] = tagesreihe(v["BD.CDN.LONG.DQ.YLD"])
    d["real"] = tagesreihe(v["BD.CDN.RRB.DQ.YLD"])
    d["be"] = (d["ylang"] - d["real"]).dropna()
    d["fx"] = 1 / tagesreihe(v["FXUSDCAD"])                              # USD je CAD
    delta = d["leit"].diff()
    # der neue Satz gilt ab dem Tag nach der Ankuendigung
    d["entscheide"] = sorted([((t - pd.offsets.BDay(1)).date(), int(round(x * 100))) for t, x in delta.items() if abs(x) > 0.01]
                             + [(pd.Timestamp(h).date(), 0) for h in HALTE])
    geaendert = {e[0] for e in d["entscheide"] if e[1]}
    d["entscheide"] = sorted(d["entscheide"] + [(pd.Timestamp(t).date(), 0) for t in TERMINE
                             if pd.Timestamp(t) < delta.index.max() and pd.Timestamp(t).date() not in geaendert])

    r = can.sc_zeilen(18100004, lambda r: r["GEO"] == "Canada" and r["REF_DATE"] >= "2015-01" and
                      r["Products and product groups"] in ("All-items", "All-items excluding food and energy"),
                      felder=("Products and product groups",))
    for k, n in (("cpi", "All-items"), ("core", "All-items excluding food and energy")):
        d[k] = I.jahresrate(monat([[x["d"], x["v"]] for x in r if x["Products and product groups"] == n]))
    n_ppi = "Total, Industrial product price index (IPPI)"
    n_cppi = "Total Industrial product price index (IPPI), excluding energy and petroleum products"
    nap = "North American Product Classification System (NAPCS)"
    r = can.sc_zeilen(18100265, lambda r: r["REF_DATE"] >= "2015-01" and r[nap] in (n_ppi, n_cppi), felder=(nap,))
    for k, n in (("ppi", n_ppi), ("cppi", n_cppi)):
        d[k] = I.jahresrate(monat([[x["d"], x["v"]] for x in r if x[nap] == n]))

    lc = "Labour force characteristics"
    r = can.sc_zeilen(14100287, lambda r: r["GEO"] == "Canada" and r["REF_DATE"] >= "2015-01" and
                      r[lc] in ("Employment", "Unemployment rate") and r["Gender"] == "Total - Gender" and
                      r["Age group"] == "15 years and over" and r["Statistics"] == "Estimate" and
                      r["Data type"] in ("Seasonally adjusted", "Unadjusted"), felder=(lc, "Data type"))
    reihe = lambda n, art: monat([[x["d"], x["v"]] for x in r if x[lc] == n and x["Data type"] == art])
    d["emp"] = reihe("Employment", "Seasonally adjusted")
    d["emp_roh"] = reihe("Employment", "Unadjusted")
    d["urate"] = reihe("Unemployment rate", "Seasonally adjusted")

    r = can.sc_zeilen(14100005, lambda r: r["GEO"] == "Canada" and r["REF_DATE"] >= "2015-01" and
                      r["Type of claim"] == "Initial and renewal claims, seasonally adjusted" and
                      r["Claim detail"] == "Received")
    d["claims"] = monat([[x["d"], x["v"]] for x in r])

    r = can.sc_zeilen(14100432, lambda r: r["GEO"] == "Canada" and r["Statistics"] == "Job vacancy rate",
                      felder=("Statistics",))
    d["vac"] = monat([[x["d"], x["v"]] for x in r])
    r = can.sc_zeilen(14100125, lambda r: r["GEO"] == "Canada" and r["REF_DATE"] >= "2015-01" and
                      r["Characteristics"] == "Total, unemployed and not in the labour force" and
                      r["Gender"] == "Total - Gender" and r["Age group"] == "15 years and over" and
                      r["Reason"] in ("Job leavers", "Jobs losers"), felder=("Reason",))
    d["leavers"] = monat([[x["d"], x["v"]] for x in r if x["Reason"] == "Job leavers"])
    d["losers"] = monat([[x["d"], x["v"]] for x in r if x["Reason"] == "Jobs losers"])
    na = "North American Industry Classification System (NAICS)"
    r = can.sc_zeilen(14100063, lambda r: r["GEO"] == "Canada" and r["REF_DATE"] >= "2015-01" and
                      r["Wages"] == "Average hourly wage rate" and
                      r["Type of work"] == "Both full- and part-time employees" and
                      r[na] == "Total employees, all industries" and r["Gender"] == "Total - Gender" and
                      r["Age group"] == "15 years and over")
    d["stundenlohn"] = monat([[x["d"], x["v"]] for x in r])
    r = can.sc_zeilen(14100223, lambda r: r["GEO"] == "Canada" and r["REF_DATE"] >= "2015-01" and
                      r["Estimate"] == "Average weekly earnings including overtime for all employees" and
                      r[na].startswith("Industrial aggregate excluding"), felder=("Estimate",))
    d["wochenlohn"] = monat([[x["d"], x["v"]] for x in r])

    ps = "Principal statistics"
    namen = {"no": "New orders, estimated values of orders received during month",
             "sh": "Sales of goods manufactured (shipments)",
             "uf": "Unfilled orders, estimated values of orders at end of month"}
    r = can.sc_zeilen(16100047, lambda r: r["GEO"] == "Canada" and r["REF_DATE"] >= "2015-01" and
                      r[ps] in namen.values() and r["Seasonal adjustment"] == "Seasonally adjusted" and
                      r[na].split(" [")[0] == "Manufacturing", felder=(ps,))
    for k, n in namen.items():
        d[k] = monat([[x["d"], x["v"]] for x in r if x[ps] == n])

    g = z2.fred_lang("NGDPRSAXDCCAQ")
    g.index = g.index.to_period("Q")
    d["gdp"] = voll(((g / g.shift(1)) ** 4 - 1) * 100, "Q")              # annualisiert wie beim USA-BIP
    cli = pd.read_csv(io.StringIO(holen(
        "https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_CLI,/CAN.M.LI...AA...H"
        "?startPeriod=2015-01&dimensionAtObservation=AllDimensions&format=csvfile")))
    d["cli"] = voll(pd.Series(cli["OBS_VALUE"].values, index=[pd.Period(x, "M") for x in cli["TIME_PERIOD"]]), "M")

    ces = json.loads(holen(VALET + "observations/group/CES_C1/json"))["observations"]
    for k, n in (("e1", "CES_C1_SHORT_TERM"), ("e5", "CES_C1_LONG_TERM")):
        d[k] = voll(pd.Series({pd.Period(o["d"], "Q"): float(o[n]["v"]) for o in ces if o.get(n, {}).get("v")}), "Q")
    d["csce"], d["bos"], d["fsi"] = csce_indikator(), valet_reihe("PC1"), valet_reihe("FSI")
    d["iv"], d["cfib"] = ivey(), cfib()
    return d


def usa_score():
    s = holen(USD_SCORE)
    j = json.loads(s[s.index("=") + 1:].strip().rstrip(";"))
    t = pd.DataFrame(j["reihen"], index=pd.to_datetime(j["tage"]))
    t = t[["zins", "infl", "arbeit", "wachstum", "kombi4"]].astype(float)
    print("Tage ohne vollstaendigen USD-Score (ausgelassen):",
          [str(x.date()) for x in t.index[t.isna().any(axis=1)]][-6:], int(t.isna().any(axis=1).sum()))
    return t.dropna(), j["erzeugt"]


# ---------- Bausteine ----------
def std_stufen(s, n):
    """Veraenderung ueber n Monate in Std-Stufen (Std 5 Jahre ohne 2020/21)."""
    c = s - s.shift(n)
    return A.stufen(c, A.std_ohne(c, n))


def auftraege(s):
    """40 % Niveau (Abstand zum 12-Monats-Mittel), 60 % Veraenderung in % ueber 1/3/6 Monate."""
    pct = {k: (s / s.shift(k) - 1) * 100 for k in I.ZEIT}
    tr = I.gewichtet({k: A.stufen(c, A.std_ohne(c, k)) for k, c in pct.items()}, I.ZEIT)
    return 0.4 * A.niveau_mittel(s) + 0.6 * tr, tr


def umfrage_q(s):
    """40 % Niveau (Abstand zum Mittel der 4 letzten Quartale), 60 % Veraenderung ueber 1 und 2 Quartale."""
    tr = []
    for n in (1, 2):
        c = s - s.shift(n)
        tr.append(A.stufen(c, W.stdq(c, (n,))))
    return 0.4 * W.niveauq(s, s) + 0.6 * (tr[0] + tr[1]) / 2


def erwartung_1j(s):
    """Nur Richtung wie Michigan, gegen 1 und 2 Quartale."""
    teile = []
    for n in (1, 2):
        c = (s - s.shift(n)).round(4)
        teile.append(pd.Series(np.select([c > 0, c < 0], [100, 0], 50), index=c.index, dtype=float).where(c.notna()))
    return (teile[0] + teile[1]) / 2


def erwartung_5j(s):
    """Gleitend 50 + 65 x clip(Veraenderung / 2 Std), Std 5 Jahre, gegen 1 und 2 Quartale."""
    teile = []
    for n in (1, 2):
        c = s - s.shift(n)
        teile.append(50 + 65 * (c / (2 * c.rolling(20, min_periods=8).std())).clip(-1, 1))
    return (teile[0] + teile[1]) / 2


def niveau_std(s, mitte):
    """Abstand zu einer festen Schwelle in Std-Stufen (Std 5 Jahre ohne 2020/21)."""
    m = s.copy()
    m[[A.gesperrt(x) for x in s.index]] = np.nan
    return A.stufen(s - mitte, m.rolling(60, min_periods=A.MIN_N).std())


def bereiche_kanada(d, idx, brent, gscpi):
    tag = lambda s, rel: I.tag_reihe(s, rel, idx)
    p = pd.DataFrame(index=idx)

    # Zinsen
    u.ENTSCHEIDE = sorted(d["entscheide"])
    # Anleihekurs aus der langen Rendite; der Laufzeitfaktor kuerzt sich in der Std-Bewertung weitgehend heraus
    paar = pd.concat({"a": np.exp(-15 * d["ylang"] / 100) * 100, "f": d["fx"]}, axis=1, sort=True).dropna()
    zeilen = []
    for t in idx:
        y2 = d["y2"][:t].iloc[-1]
        zeilen.append(dict(n12=u.leitzins_richtung(t.date()), n13=u.richtung(d["y2"][:t], t),
                           n14=u.abstand_punkte(y2 - d["leit"][:t].iloc[-1]), n18=u.richtung(d["real"][:t], t),
                           n19=u.richtung(d["be"][:t], t), n24=u.zb_dxy(paar["a"][:t], paar["f"][:t], t)))
    p = p.join(pd.DataFrame(zeilen, index=idx))

    # Inflation
    for k, rel in (("cpi", "ca_cpi"), ("core", "ca_cpi"), ("ppi", "ca_ppi"), ("cppi", "ca_ppi")):
        p[k] = tag(I.gleitend_monat(d[k]), rel)
    iv = d["iv"]
    p["iv_preis"] = tag((5.25 * I.ism_score(iv["preis"], (52, 48, 47)) +
                         9.75 * I.ism_score(iv["preis"], (54.5, 50.5, 49.5))) / 15, "ivey")
    p["erw1"] = tag(erwartung_1j(d["e1"]), "ca_umfrage")
    p["erw5"] = tag(erwartung_5j(d["e5"]), "ca_umfrage")
    p["gscpi"], p["brent"], p["oel"] = gscpi, brent, brent

    # Arbeitsmarkt
    p["iv_besch"] = tag(A.ism(iv["besch"], (53, 50, 47)), "ivey")
    cl = d["claims"]
    pct = (cl / cl.shift(2) - 1) * 100
    p["claims"] = tag(100 - A.stufen(pct, A.std_ohne(pct, 2)), "ca_claims")
    p["paar_a"] = tag(I.gewichtet({n: std_stufen(d["vac"], n) for n in A.ZEIT}, A.ZEIT), "ca_vac")
    q = 100 * d["leavers"] / d["emp_roh"]
    tr = 100 * (d["leavers"] + d["losers"]) / d["emp_roh"]
    q, tr = q - q.shift(12), tr - tr.shift(12)                      # Vorjahresvergleich gegen die Saison
    p["paar_b"] = A.jolts_kombi(tr, q, idx)
    lohn = [I.gewichtet({n: A.tabelle_tage(q, I.jahresrate(d[k]), n, n, "jolts", rel, idx) for n in A.ZEIT}, A.ZEIT)
            for k, rel in (("stundenlohn", "job"), ("wochenlohn", "ca_lohn2"))]
    p["paar_c"] = 0.5 * lohn[0] + 0.5 * lohn[1]
    nfp, ur = d["emp"].diff(), d["urate"]
    p["nfp"] = tag(0.4 * A.niveau_mittel(nfp) + 0.6 * A.trend(nfp), "ca_lfs")
    p["urate"] = tag(0.4 * (100 - A.niveau_mittel(ur)) + 0.6 * (100 - A.trend(ur)), "ca_lfs")

    # Wachstum
    g = d["gdp"]
    p["gdp"] = tag(0.4 * W.niveauq(g, g) + 0.6 * W.trendq(g), "ca_gdp")
    neu, neu_trend = auftraege(d["no"])
    p["neuauftr"] = tag(neu, "ca_mfg")
    p["bestand"] = tag(auftraege(d["uf"])[0], "ca_mfg")
    p["iv_akt"] = tag(W.ism_wachstum(iv["akt"], (53, 50, 47, 50)), "ivey")
    p["fsi"] = tag(umfrage_q(d["fsi"]), "ca_umfrage")
    p["dg"] = tag(neu_trend, "ca_mfg")
    ver = d["no"] / d["sh"]
    p["ratio"] = tag(0.4 * niveau_std(ver, 1) + 0.6 * A.trend(ver), "ca_mfg")
    p["verbraucher"] = tag(umfrage_q(d["csce"]), "ca_umfrage")
    p["bos"] = tag(umfrage_q(d["bos"]), "ca_umfrage")
    p["cfib"] = tag(0.4 * A.niveau_mittel(d["cfib"]) + 0.6 * A.trend(d["cfib"]), "cfib")
    p["cli"] = tag(0.4 * niveau_std(d["cli"], 100) + 0.6 * A.trend(d["cli"]), "cli")
    return p, zusammen(p, ANTEILE)


def zusammen(p, anteile):
    """Gewichtetes Mittel je Bereich; fehlt ein Wert, wird der Rest hochgerechnet (wird gemeldet)."""
    s = pd.DataFrame(index=p.index)
    for b, teile in anteile.items():
        g = pd.Series(teile)
        werte = p[list(teile)]
        da = werte.notna().mul(g, axis=1).sum(axis=1)
        s[b] = werte.fillna(0).mul(g, axis=1).sum(axis=1) / da
    s["gesamt"] = sum(BEREICHE[b] * s[b] for b in BEREICHE) / 100
    return s


def korrelation(diff, fx):
    m = pd.DataFrame({"d": diff, "fx": fx}).resample("ME").last().dropna()
    aus = {"Niveau": m["d"].corr(m["fx"])}
    for n in (1, 3):
        dd, dk = m["d"].diff(n), m["fx"].pct_change(n)
        aus["%dM gleichzeitig" % n] = dd.corr(dk)
        aus["%dM Score 1 Monat vorher" % n] = dd.shift(1).corr(dk)
    return pd.Series(aus).round(2), len(m)


def main():
    print("USD-Score laden ...")
    us, erzeugt = usa_score()
    idx = us.index
    print("Kanada laden ...")
    ca = daten_kanada()

    web, _ = I.webquellen()
    br = u.yahoo("BZ=F", "5y")
    teile = {n: I.auf_tage(50 + 65 * I.clip(I.tag_aenderung(br, pd.Timedelta(days=n), prozent=True) / m), idx)
             for n, m in I.MARKE_BRENT.items()}
    brent = I.gewichtet(teile, I.ZEIT_BRENT)
    gscpi = I.tag_reihe(I.gscpi_score(I.monatsreihe(web["GSCPI"]["punkte"])), "gscpi", idx)

    p, sc = bereiche_kanada(ca, idx, brent, gscpi)

    print("\nDatenstand Kanada:")
    for k, v in list(ca.items()) + [("ivey_" + k, v) for k, v in ca["iv"].items()]:
        if k not in ("iv", "entscheide"):
            v = v.dropna()
            print("  %-12s %s  %s" % (k, str(v.index[-1])[:10], round(float(v.iloc[-1]), 2)))
    print("USD-Score erzeugt:", erzeugt)

    print("\nKennzahlen Kanada am", idx[-1].date(), "(Punkte, Anteil am Bereich in %)")
    for b, anteile in ANTEILE.items():
        print(" ", b, {k: (round(float(p[k].iloc[-1]), 1), round(w, 1)) for k, w in anteile.items()},
              "Summe", round(sum(anteile.values()), 2))
    print("Leere Tage je Kennzahl:", {k: int(n) for k, n in p.isna().sum().items() if n})

    usb = us.rename(columns={"kombi4": "gesamt"})
    tab = pd.DataFrame({"Kanada": sc.iloc[-1], "USA": usb.iloc[-1][sc.columns]}).round(1)
    tab["Abstand"] = (tab["Kanada"] - tab["USA"]).round(1)
    print("\nBereiche\n", tab.to_string())
    diff = sc["gesamt"] - usb["gesamt"]
    fx = ca["fx"].reindex(idx.union(ca["fx"].index)).ffill().reindex(idx)
    for t in (30, 91, 182, 365):
        ende = idx[-1] - pd.Timedelta(days=t)
        print("Vor %3d Tagen: Kanada %.1f, USA %.1f, Abstand %.1f, CADUSD %.4f"
              % (t, sc["gesamt"][:ende].iloc[-1], usb["gesamt"][:ende].iloc[-1], diff[:ende].iloc[-1], fx[:ende].iloc[-1]))
    print("Abstand: min %.1f, max %.1f, heute %.1f, CADUSD heute %.4f" % (diff.min(), diff.max(), diff.iloc[-1], fx.iloc[-1]))

    k, n = korrelation(diff, fx)
    ohne_fx = {**ANTEILE, "zins": {a: w for a, w in ANTEILE["zins"].items() if a != "n24"}}
    ohne_oel = {**ANTEILE, "wachstum": {a: w for a, w in ANTEILE["wachstum"].items() if a != "oel"}}
    var = pd.DataFrame({"mit allem": k,
                        "ohne Wechselkurs-Wert": korrelation(zusammen(p, ohne_fx)["gesamt"] - usb["gesamt"], fx)[0],
                        "ohne Oel im Wachstum": korrelation(zusammen(p, ohne_oel)["gesamt"] - usb["gesamt"], fx)[0]})
    print("\nZusammenhang Abstand mit CADUSD (%d Monatswerte)\n" % n, var.to_string())

    pd.concat({"CA": sc, "US": usb[sc.columns]}, axis=1).assign(CADUSD=fx).round(4).to_csv(
        os.path.join(HIER, "Pilot_Kanada_Verlauf.csv"), sep=";", decimal=",")
    p.round(2).to_csv(os.path.join(HIER, "Pilot_Kanada_Kennzahlen.csv"), sep=";", decimal=",")
    fig, (a1, a2, a3) = plt.subplots(3, 1, figsize=(11, 9), dpi=130, sharex=True, height_ratios=(3, 2, 2))
    a1.plot(idx, sc["gesamt"], color="#B23A48", label="Kanada")
    a1.plot(idx, usb["gesamt"], color="#1F4E79", label="USA")
    a1.axhline(50, color="#999", lw=.8, ls=":")
    a1.legend(frameon=False)
    a1.set_title("Testlauf: Makro-Score Kanada und USA (50 = neutral)", loc="left")
    a2.plot(idx, diff, color="#7B2D8E")
    a2.axhline(0, color="#999", lw=.8, ls=":")
    a2.set_title("Abstand Kanada minus USA in Punkten", loc="left")
    a3.plot(idx, fx, color="#D9730D")
    a3.set_title("Wechselkurs CADUSD (US-Dollar je kanadischem Dollar)", loc="left")
    for a in (a1, a2, a3):
        a.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    fig.savefig(os.path.join(HIER, "Pilot_Kanada_Verlauf.png"))


if __name__ == "__main__":
    main()

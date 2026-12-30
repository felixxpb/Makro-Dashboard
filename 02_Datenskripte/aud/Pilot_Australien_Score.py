# -*- coding: utf-8 -*-
"""TESTLAUF AUD-Score nach Felix' Festlegungen (../Festlegungen_AUD.md) im Aufbau des Kanada-Scores.
Laeuft auf dem PC und im GitHub-Workflow des Dashboards, laedt selbst nichts hoch.

Datenquellen: Laenderseite Australien auf dem Server (aus.js), RBA-Tabellen (auf dem Server direkt, auf dem PC
ueber den Spiegel DBnomics, weil die RBA den PC sperrt), OECD, Yahoo, Ai-Group- und Xero-Verlaeufe (CSV).
Plaetze ohne Festlegung werden NICHT gerechnet; ihr Anteil verteilt sich im Bereich (Liste FEHLT).
Aufruf: python -I -B -X utf8 Pilot_Australien_Score.py
"""
import csv
import io
import json
import os
import sys
import time
import urllib.request

sys.dont_write_bytecode = True
HIER = os.path.dirname(os.path.abspath(__file__))
# Die CSV-Verlaeufe liegen auf dem Server neben dem Skript, auf dem PC eine Ebene hoeher (09_Trading_Plan)
PLAN = HIER if os.path.exists(os.path.join(HIER, "AUD_Xero_Umsatz.csv")) else os.path.normpath(os.path.join(HIER, ".."))
TB = os.path.normpath(os.path.join(HIER, "..", ".."))
sys.path.append(os.path.join(TB, "05_Dashboard", "02_Datenskripte", "score"))
sys.path.append(os.path.join(HIER, "..", "score"))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

import USD_Score_Wachstum_Verlauf as W

A, I = W.A, W.I
u = I.u
USD_SCORE = "https://felixxpb.github.io/Makro-Dashboard/daten/score.js"
AUS_JS = "https://felixxpb.github.io/JPM-Prozess/laender/daten/aus.js"
BEREICHE = {"zins": 38, "infl": 22.2, "arbeit": 22.2, "wachstum": 17.6}

# Anteile wie beim Kanada-Score (dort mit Namen der kanadischen Quellen)
_STIMMUNG = 12.375 + 10.125 + 5.0625
ANTEILE = {
    "zins": {"n12": 33, "n13": 17.5, "n14": 17.5, "n18": 32 * .375 / .85, "n19": 32 * .275 / .85, "n24": 32 * .20 / .85},
    "infl": {"cpi": 10.92, "core": 13.08, "ppi": 7.735 + 9.265, "aig_preis": 15 * 32 / 26,
             "erw5": 8 * 32 / 26, "erw1": 3 * 32 / 26, "gscpi": 7, "brent": 20},
    "arbeit": {"aig_besch": 37 * 14.8 / 23.125, "jobseeker": 37 * 8.325 / 23.125, "paar_a": 10, "paar_b": 10,
               "paar_c": 10, "beschaeftigung": 16.5, "alq": 16.5},
    # Rohstoff-Platz (beim CAD Oel 10 %): Eisenerz und Gold je 5 %
    "wachstum": {k: v * .9 for k, v in {
        "gdp": 30, "neuauftr": 27.5 / 3.5, "bestand": 27.5 / 3.5, "aktivitaet": 27.5 / 3.5,
        "kuenftige_verkaeufe": 27.5 / 7, "auftragstrend": 5, "auftr_lief": 5,
        "verbraucher": 22.5 * 12.375 / _STIMMUNG, "kleine_firmen": 22.5 * 10.125 / _STIMMUNG,
        "firmenstimmung": 22.5 * 5.0625 / _STIMMUNG, "cli": 10}.items()} | {"eisenerz": 5, "gold": 5},
}
# Nicht gerechnet: Grund
FEHLT = {
    # Kern-Erzeugerpreise: Anteil liegt laut Felix bei den gesamten Erzeugerpreisen
    "jobseeker": "Daten erst ab 4.1. abrufbar",
    "paar_b": "Daten zu Kuendigungen erst ab 4.1. pruefbar",
    "paar_c": "Daten zu Kuendigungen erst ab 4.1. pruefbar",
    "bestand": "von Felix gestrichen", "auftragstrend": "von Felix gestrichen", "auftr_lief": "von Felix gestrichen",
    "kuenftige_verkaeufe": "von Felix gestrichen",
}
# Marken fuer Eisenerz und Gold in % (8/14/30 Tage), von Felix bestaetigt
MARKEN = {"eisenerz": {8: 2.1, 14: 4.0, 30: 7.7}, "gold": {8: 2.7, 14: 3.8, 30: 5.8}}


def holen(url, versuche=4):
    for v in range(versuche):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            return urllib.request.urlopen(req, timeout=120).read().decode("utf-8", "replace")
        except Exception:
            if v == versuche - 1:
                raise
            time.sleep(5 * (v + 1))


def js_daten(url):
    # Auf dem Server den eben erst gerechneten USD-Score nehmen statt der veroeffentlichten Fassung
    lokal = os.path.join(os.environ.get("DASHBOARD_DATEN") or "", "score.js")
    if url == USD_SCORE and os.environ.get("DASHBOARD_DATEN") and os.path.exists(lokal):
        s = open(lokal, encoding="utf-8").read()
    else:
        s = holen(url)
    return json.loads(s[s.index("=") + 1:].strip().rstrip(";"))


def voll(s, freq):
    s = s.sort_index()
    return s.reindex(pd.period_range(s.index[0], s.index[-1], freq=freq))


def reihe(punkte, freq):
    s = pd.Series({pd.Period(d[:7], "M").asfreq(freq) if freq == "Q" else pd.Period(d[:7], "M"): float(v)
                   for d, v in punkte if v is not None})
    return voll(s, freq)


def dbn(tabelle, code):
    j = json.loads(holen("https://api.db.nomics.world/v22/series/RBA/%s/%s?observations=1" % (tabelle, code)))
    d = j["series"]["docs"][0]
    w = {pd.Timestamp(p): float(v) for p, v in zip(d["period"], d["value"]) if v not in (None, "NA")}
    return pd.Series(w).sort_index()


def rba_lesen(text, code):
    """Eine Reihe aus einer RBA-CSV-Tabelle (Kopfzeile 'Series ID', darunter Datum und Werte)."""
    spalte, werte = None, {}
    for z in csv.reader(io.StringIO(text.lstrip("\ufeff"))):
        if z and z[0] == "Series ID":
            spalte = z.index(code)
        elif spalte and len(z) > spalte and z[0] and z[spalte].strip():
            tag = pd.to_datetime(z[0].strip(), format="%d/%m/%Y" if "/" in z[0] else "%d-%b-%Y", errors="coerce")
            if not pd.isna(tag):
                werte[tag] = float(z[spalte])
    return pd.Series(werte, dtype=float).sort_index()


RBA_QUELLE = {}   # Code -> "direkt" oder "DBnomics"


def rba(tabelle, code):
    """Auf dem GitHub-Server direkt bei der RBA, sonst (oder wenn das scheitert) ueber DBnomics."""
    if os.environ.get("GITHUB_ACTIONS"):
        try:
            s = rba_lesen(holen("https://www.rba.gov.au/statistics/tables/csv/%s-data.csv" % tabelle.lower(), 2), code)
            if len(s) > 20:
                RBA_QUELLE[code] = "direkt"
                return s
            print("RBA direkt: zu wenige Werte fuer", code)
        except Exception as e:
            print("RBA direkt nicht lesbar:", code, type(e).__name__, e)
    RBA_QUELLE[code] = "DBnomics"
    return dbn(tabelle, code)


def oecd(mass):
    t = pd.read_csv(io.StringIO(holen(
        "https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_CLI,/AUS.M.%s...AA...H"
        "?startPeriod=2010-01&dimensionAtObservation=AllDimensions&format=csvfile" % mass)))
    return voll(pd.Series(t["OBS_VALUE"].values, index=[pd.Period(x, "M") for x in t["TIME_PERIOD"]]), "M")


def aigroup(name):
    t = pd.read_csv(os.path.join(PLAN, "AUD_AiGroup_%s.csv" % name), sep=";", comment="#")
    return voll(pd.Series(t.iloc[:, 1].astype(float).values, index=[pd.Period(x, "M") for x in t["monat"]]), "M")


def nach(tage_nach_periodenende):
    return lambda p: I.bd(p.end_time.normalize() + pd.Timedelta(days=tage_nach_periodenende))


# Naeherungen der Veroeffentlichungstermine (Tage nach Monats- bzw. Quartalsende)
I.REL.update({"au_cpi": nach(27), "au_ppi": nach(31), "au_lfs": nach(18), "au_vac": nach(31), "au_gdp": nach(63),
              "au_erw": nach(-10), "au_oecd": nach(10), "aig": nach(4), "cli": nach(10), "au_nab": nach(9),
              "au_xero": lambda p: I.bd(p.asfreq("Q").end_time.normalize() + pd.Timedelta(days=29))})


def daten():
    j = js_daten(AUS_JS)
    inf, arb = j["inflation"]["reihen"], j["arbeitsmarkt"]["reihen"]
    d = {"_server": j["_stand"]}
    d["leit"] = rba("F1", "FIRMMCRTD")
    d["y2"] = rba("F2", "FCMYGBAG2D")
    d["y10"] = rba("F2", "FCMYGBAG10D")
    d["real"] = rba("F2", "FCMYGBAGID")
    d["be"] = (d["y10"] - d["real"]).dropna()
    d["fx"] = I.yahoo("AUDUSD=X", "10y")
    # Sitzungen: 'd' ist der Tag, ab dem der Satz gilt; Ankuendigung einen Arbeitstag davor
    d["entscheide"] = sorted(((pd.Timestamp(e["d"]) - pd.offsets.BDay(1)).date(), int(round(e["aend"] * 100)))
                             for e in j["zb"]["cashseite"])
    d["cpi"] = reihe(inf["cpi"]["r"], "M")
    d["core"] = reihe(inf["ohne"]["r"], "M")
    d["ppi"] = reihe(inf["ppi"]["r"], "Q")
    d["erw1"] = reihe(inf["erw_haush"]["r"], "Q")
    d["erw5"] = reihe(inf["erw_markt2"]["r"], "Q")                 # Marktoekonomen, 2 Jahre (Platz der 5-Jahres-Erwartung)
    d["besch"] = reihe(arb["besch"]["r"], "M")
    d["alq"] = reihe(arb["alq"]["r"], "M")
    d["stellen"] = reihe(arb["stellen"]["r"], "Q")
    g = rba("H1", "GGDPCVGDP")
    g.index = g.index.to_period("Q")
    d["gdp"] = voll(((g / g.shift(1)) ** 4 - 1) * 100, "Q")          # annualisiert wie beim USA-BIP
    d["verbraucher"], d["firmenstimmung"], d["cli"] = oecd("CCICP"), oecd("BCICP"), oecd("LI")
    d["aig_preis"], d["aig_besch"], d["neuauftr"] = (aigroup("Einkaufspreise"), aigroup("Beschaeftigung"),
                                                     aigroup("Neuauftraege"))
    lage = rba("H3", "GICNBC")
    lage.index = lage.index.to_period("M")
    d["nab_lage"] = voll(lage, "M")
    xero = pd.read_csv(os.path.join(PLAN, "AUD_Xero_Umsatz.csv"), sep=";", comment="#")
    d["xero_umsatz"] = voll(pd.Series(xero["umsatz_yoy"].astype(float).values, index=[pd.Period(x, "M") for x in xero["monat"]]), "M")
    d["eisenerz"], d["gold"] = I.yahoo("TIO=F", "5y"), I.yahoo("GC=F", "5y")
    return d


# ---------- Bausteine ----------
def gleitend_kurz(s):
    """CPI monatlich: 50 + 65 x clip(Veraenderung / 2 Std), Std aus der kurzen eigenen Reihe (ab 12 Werten)."""
    teile = {}
    for n in I.ZEIT:
        c = s - s.shift(n)
        teile[n] = 50 + 65 * I.clip(c / (2 * c.rolling(60, min_periods=12).std()))
    return I.gewichtet(teile, I.ZEIT)


# Quartalsreihen: Vergleich mit vor 1 und 2 Quartalen (= 3 und 6 Monate, Gewichte 40 / 32,5). Von Claude gesetzt.
ZEIT_Q2 = {1: 0.40, 2: 0.325}


def gleitend_q(s):
    teile = {}
    for n in ZEIT_Q2:
        c = s - s.shift(n)
        teile[n] = 50 + 65 * I.clip(c / (2 * c.rolling(20, min_periods=8).std()))
    return I.gewichtet(teile, ZEIT_Q2)


def stufen_q(s):
    teile = {}
    for n in ZEIT_Q2:
        c = s - s.shift(n)
        teile[n] = A.stufen(c, W.stdq(c, (n,)))
    return I.gewichtet(teile, ZEIT_Q2)


def monatsumfrage(s):
    """40 % Niveau (Abstand zum 12-Monats-Mittel), 60 % Veraenderung 1/3/6 Monate (wie CFIB beim CAD)."""
    return 0.4 * A.niveau_mittel(s) + 0.6 * A.trend(s)


def erwartung_1j(s):
    teile = []
    for n in (1, 2):
        c = (s - s.shift(n)).round(4)
        teile.append(pd.Series(np.select([c > 0, c < 0], [100, 0], 50), index=c.index, dtype=float).where(c.notna()))
    return (teile[0] + teile[1]) / 2


def erwartung_5j(s):
    """Wie CAD: 50 + 65 x clip(Veraenderung / 2 Std), Std 5 Jahre, gegen 1 und 2 Quartale."""
    teile = []
    for n in (1, 2):
        c = (s - s.shift(n)).round(4)
        teile.append(50 + 65 * I.clip(c / (2 * c.rolling(20, min_periods=8).std())))
    return (teile[0] + teile[1]) / 2


def niveau_std(s, mitte):
    m = s.copy()
    m[[A.gesperrt(x) for x in s.index]] = np.nan
    return A.stufen(s - mitte, m.rolling(60, min_periods=A.MIN_N).std())


def preis_tage(s, marken, idx):
    """Wie Oel: 50 + 65 x clip(Veraenderung in % / Marke), 8/14/30 Tage."""
    teile = {n: I.auf_tage(50 + 65 * I.clip(I.tag_aenderung(s, pd.Timedelta(days=n), prozent=True) / m), idx)
             for n, m in marken.items()}
    return I.gewichtet(teile, I.ZEIT_BRENT)


def bereiche(d, idx, brent, gscpi):
    tag = lambda s, rel: I.tag_reihe(s, rel, idx)
    p = pd.DataFrame(index=idx)

    # Zinsen
    u.ENTSCHEIDE = d["entscheide"]
    paar = pd.concat({"a": np.exp(-8 * d["y10"] / 100) * 100, "f": d["fx"]}, axis=1, sort=True).dropna()
    zeilen = []
    for t in idx:
        y2 = d["y2"][:t].iloc[-1]
        zeilen.append(dict(n12=u.leitzins_richtung(t.date()), n13=u.richtung(d["y2"][:t], t),
                           n14=u.abstand_punkte(y2 - d["leit"][:t].iloc[-1]), n18=u.richtung(d["real"][:t], t),
                           n19=u.richtung(d["be"][:t], t), n24=u.zb_dxy(paar["a"][:t], paar["f"][:t], t)))
    p = p.join(pd.DataFrame(zeilen, index=idx))

    # Inflation
    p["cpi"] = tag(gleitend_kurz(d["cpi"]), "au_cpi")
    p["core"] = tag(gleitend_kurz(d["core"]), "au_cpi")
    p["ppi"] = tag(gleitend_q(d["ppi"]), "au_ppi")
    p["aig_preis"] = tag(I.ism_score(d["aig_preis"], (60, 50, 39)), "aig")
    p["erw1"] = tag(erwartung_1j(d["erw1"]), "au_erw")
    p["erw5"] = tag(erwartung_5j(d["erw5"]), "au_erw")
    p["gscpi"], p["brent"] = gscpi, brent

    # Arbeitsmarkt
    p["aig_besch"] = tag(A.ism(d["aig_besch"], (4, -4, -13)), "aig")
    emp_q = d["besch"].groupby(d["besch"].index.asfreq("Q")).mean()
    quote = 100 * d["stellen"] / (d["stellen"] + emp_q.reindex(d["stellen"].index))     # Stellenquote
    p["paar_a"] = tag(stufen_q(quote), "au_vac")
    nfp, ur = d["besch"].diff(), d["alq"]
    p["beschaeftigung"] = tag(0.4 * A.niveau_mittel(nfp) + 0.6 * A.trend(nfp), "au_lfs")
    p["alq"] = tag(0.4 * (100 - A.niveau_mittel(ur)) + 0.6 * (100 - A.trend(ur)), "au_lfs")

    # Wachstum
    g = d["gdp"]
    p["gdp"] = tag(0.4 * W.niveauq(g, g) + 0.6 * W.trendq(g), "au_gdp")
    p["neuauftr"] = tag(monatsumfrage(d["neuauftr"]), "aig")           # Veraenderung in Punkten
    p["aktivitaet"] = tag(A.ism(d["nab_lage"], (9, 5, -2)), "au_nab")    # NAB-Geschaeftslage, Schwellen aus dem eigenen Verlauf
    p["verbraucher"] = tag(monatsumfrage(d["verbraucher"]), "au_oecd")
    p["firmenstimmung"] = tag(monatsumfrage(d["firmenstimmung"]), "au_oecd")
    p["kleine_firmen"] = tag(monatsumfrage(d["xero_umsatz"]), "au_xero")   # Platz CFIB, gleiche Regel
    p["cli"] = tag(0.4 * niveau_std(d["cli"], 100) + 0.6 * A.trend(d["cli"]), "cli")
    for k, marken in MARKEN.items():
        p[k] = preis_tage(d[k], marken, idx)
    return p


def zusammen(p, anteile):
    """Gewichtetes Mittel je Bereich; fehlt ein Wert, wird der Rest hochgerechnet."""
    s, abdeckung = pd.DataFrame(index=p.index), {}
    for b, teile in anteile.items():
        g = pd.Series({k: v for k, v in teile.items() if k in p})
        werte = p[list(g.index)]
        da = werte.notna().mul(g, axis=1).sum(axis=1)
        s[b] = werte.fillna(0).mul(g, axis=1).sum(axis=1) / da
        abdeckung[b] = da / sum(teile.values()) * 100
    s["gesamt"] = sum(BEREICHE[b] * s[b] for b in BEREICHE) / 100
    return s, pd.DataFrame(abdeckung)


def korrelation(diff, fx):
    m = pd.DataFrame({"d": diff, "fx": fx}).resample("ME").last().dropna()
    aus = {"Niveau": m["d"].corr(m["fx"])}
    for n in (1, 3):
        dd, dk = m["d"].diff(n), m["fx"].pct_change(n)
        aus["%dM gleichzeitig" % n] = dd.corr(dk)
        aus["%dM Score 1 Monat vorher" % n] = dd.shift(1).corr(dk)
    return pd.Series(aus).round(2), len(m)


def main():
    j = js_daten(USD_SCORE)
    us = pd.DataFrame(j["reihen"], index=pd.to_datetime(j["tage"]))[["zins", "infl", "arbeit", "wachstum", "kombi4"]]
    us = us.astype(float).dropna()
    idx = us.index
    d = daten()
    web, _ = I.webquellen()
    brent = preis_tage(u.yahoo("BZ=F", "5y"), I.MARKE_BRENT, idx)
    gscpi = I.tag_reihe(I.gscpi_score(I.monatsreihe(web["GSCPI"]["punkte"])), "gscpi", idx)
    p = bereiche(d, idx, brent, gscpi)
    sc, abdeckung = zusammen(p, ANTEILE)

    print("Server-Stand aus.js:", d["_server"], "| USD-Score erzeugt:", j["erzeugt"])
    print("\nDatenstand:")
    for k, v in d.items():
        if k not in ("_server", "entscheide"):
            v = v.dropna()
            print("  %-15s %s  %s  (n=%d)" % (k, str(v.index[-1])[:10], round(float(v.iloc[-1]), 3), len(v)))
    print("  letzte Sitzungen", [(str(a), b) for a, b in d["entscheide"][-4:]])

    print("\nKennzahlen am", idx[-1].date(), "(Punkte, Anteil am Bereich in %)")
    for b, anteile in ANTEILE.items():
        print(" ", b, {k: (round(float(p[k].iloc[-1]), 1), round(w, 1)) for k, w in anteile.items() if k in p},
              "| Summe Plan", round(sum(anteile.values()), 2))
        print("      nicht gerechnet:", {k: round(w, 1) for k, w in anteile.items() if k not in p})
    print("Abdeckung am letzten Tag je Bereich in %:", abdeckung.iloc[-1].round(0).to_dict())
    print("Abdeckung Gesamtscore: %.0f %%" % (sum(BEREICHE[b] * abdeckung[b].iloc[-1] for b in BEREICHE) / 100))
    print("Erste Tage mit Wert:", {k: str(p[k].first_valid_index().date()) for k in p
                                   if p[k].first_valid_index() is not None and p[k].first_valid_index() > idx[0]})

    usb = us.rename(columns={"kombi4": "gesamt"})
    tab = pd.DataFrame({"Australien": sc.iloc[-1], "USA": usb.iloc[-1][sc.columns]}).round(1)
    tab["Abstand"] = (tab["Australien"] - tab["USA"]).round(1)
    print("\nBereiche am %s\n" % idx[-1].date(), tab.to_string())
    diff = sc["gesamt"] - usb["gesamt"]
    fx = d["fx"].reindex(idx.union(d["fx"].index)).ffill().reindex(idx)
    print("Zeitraum", idx[0].date(), "bis", idx[-1].date())
    for t in (30, 91, 182, 365):
        ende = idx[-1] - pd.Timedelta(days=t)
        if len(sc["gesamt"][:ende]):
            print("Vor %3d Tagen: Australien %.1f, USA %.1f, Abstand %.1f, AUDUSD %.4f"
                  % (t, sc["gesamt"][:ende].iloc[-1], usb["gesamt"][:ende].iloc[-1], diff[:ende].iloc[-1], fx[:ende].iloc[-1]))
    k, n = korrelation(diff, fx)
    print("\nZusammenhang Abstand mit AUDUSD (%d Monatswerte)\n" % n, k.to_string())

    pd.concat({"AU": sc, "US": usb[sc.columns]}, axis=1).assign(AUDUSD=fx).round(4).to_csv(
        os.path.join(HIER, "Pilot_Australien_Verlauf.csv"), sep=";", decimal=",")
    p.round(2).to_csv(os.path.join(HIER, "Pilot_Australien_Kennzahlen.csv"), sep=";", decimal=",")
    fig, (a1, a2, a3) = plt.subplots(3, 1, figsize=(11, 9), dpi=130, sharex=True, height_ratios=(3, 2, 2))
    a1.plot(idx, sc["gesamt"], color="#B23A48", label="Australien")
    a1.plot(idx, usb["gesamt"], color="#1F4E79", label="USA")
    a1.axhline(50, color="#999", lw=.8, ls=":")
    a1.legend(frameon=False)
    a1.set_title("Testlauf: Makro-Score Australien und USA (50 = neutral)", loc="left")
    a2.plot(idx, diff, color="#7B2D8E")
    a2.axhline(0, color="#999", lw=.8, ls=":")
    a2.set_title("Abstand Australien minus USA in Punkten", loc="left")
    a3.plot(idx, fx, color="#D9730D")
    a3.set_title("Wechselkurs AUDUSD (US-Dollar je australischem Dollar)", loc="left")
    for a in (a1, a2, a3):
        a.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    fig.savefig(os.path.join(HIER, "Pilot_Australien_Verlauf.png"))


if __name__ == "__main__":
    main()

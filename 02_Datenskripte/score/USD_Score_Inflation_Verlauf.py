# -*- coding: utf-8 -*-
"""Inflations-Score taeglich fuer 2 Jahre, im Vergleich zu Zins-Score und DXY, als PDF.

Aufruf: python -X utf8 USD_Score_Inflation_Verlauf.py
Regeln: 05_USD_Score.md, Abschnitt 3g (Inflations-Score, Felix 2026-12-14 und 2026-12-15).
Zins-Score: gleiche 2-Jahres-Rechnung wie USD_Score_Zins_DXY_2Jahre.py (ohne FedWatch).
Quellen: FRED (ohne Schluessel, CSV), Yahoo Finance (inoffiziell), ISM/GSCPI aus dem Makro-Dashboard
(webquellen.js live, sonst lokale Kopie).
"""
import datetime as dt
import io
import json
import math
import os
import sys

import numpy as np
import pandas as pd

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import USD_Score_Zins_Verlauf as u          # noqa: E402
import USD_Score_Zins_DXY_2Jahre as z2      # noqa: E402

import matplotlib                           # noqa: E402
matplotlib.use("Agg")
import matplotlib.dates as mdates           # noqa: E402
import matplotlib.pyplot as plt             # noqa: E402
from reportlab.lib import colors            # noqa: E402
from reportlab.lib.pagesizes import A4, landscape  # noqa: E402
from reportlab.lib.styles import ParagraphStyle    # noqa: E402
from reportlab.lib.units import mm          # noqa: E402
from reportlab.pdfbase import pdfmetrics    # noqa: E402
from reportlab.pdfbase.ttfonts import TTFont  # noqa: E402
from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle  # noqa: E402

HEUTE = pd.Timestamp(dt.date.today())
START = HEUTE - pd.DateOffset(years=2)
ZIEL = os.path.join(HIER, "USD_Score_Inflation_Zins_DXY_2Jahre.pdf")
LOKAL = os.path.join(HIER, "..", "05_Dashboard", "01_Website", "daten", "webquellen.js")
LIVE = "https://felixxpb.github.io/Makro-Dashboard/daten/webquellen.js"

ZEIT = {1: 0.275, 3: 0.40, 6: 0.325}          # Zeitgewichte Monate
ZEIT_BE = {1: 0.275, 2: 0.40, 3: 0.325}       # Breakeven 5J: 1/2/3 Monate
ZEIT_BRENT = {8: 8 / 52, 14: 14 / 52, 30: 30 / 52}   # Tage, proportional
MARKE_BRENT = {8: 10 * math.sqrt(8 / 30), 14: 10 * math.sqrt(14 / 30), 30: 10.0}
# Anteile am Inflations-Score (%)
BLOECKE = {"b1": 24, "b2": 17, "b3": 15, "b4": 17, "b5": 7, "b6": 20}
NAMEN = {"b1": "Verbraucherpreise", "b2": "PPI", "b3": "ISM Prices", "b4": "Erwartungen", "b5": "GSCPI", "b6": "Brent"}


def clip(x, lo=-1.0, hi=1.0):
    return np.minimum(hi, np.maximum(lo, x))


# ---------- Daten ----------
def fred(reihe):
    return z2.fred_lang(reihe)


def yahoo(symbol, spanne):
    return u.yahoo(symbol, spanne)


def webquellen():
    try:
        s = u.holen(LIVE)
        quelle = "live"
    except Exception:
        s = open(LOKAL, encoding="utf-8").read()
        quelle = "lokale Kopie"
    return json.loads(s[s.index("=") + 1:].strip().rstrip(";"))["reihen"], quelle


def monatsreihe(punkte):
    s = pd.Series({pd.Period(p["d"][:7], "M"): p["v"] for p in punkte}).sort_index()
    return s.reindex(pd.period_range(s.index[0], s.index[-1], freq="M"))


def fred_monat(reihe):
    s = fred(reihe)
    s.index = s.index.to_period("M")
    s = s.groupby(level=0).last()
    return s.reindex(pd.period_range(s.index[0], s.index[-1], freq="M"))


def jahresrate(idx):
    return (idx / idx.shift(12) - 1) * 100


# ---------- Veroeffentlichungstermine (Naeherung) ----------
def bd(ts, n=0):
    return ts + pd.offsets.BDay(0) + pd.offsets.BDay(n) if n else ts + pd.offsets.BDay(0)


REL = {
    "cpi": lambda p: bd((p + 1).start_time + pd.Timedelta(days=11)),
    "ppi": lambda p: bd((p + 1).start_time + pd.Timedelta(days=13)),
    "ism_m": lambda p: bd((p + 1).start_time),
    "ism_s": lambda p: bd((p + 1).start_time, 2),
    "gscpi": lambda p: bd((p + 1).start_time, 3),
    "mich": lambda p: p.end_time.normalize(),
}


def tag_reihe(monat, rel, idx):
    """Monatswerte (Index Periode) ab ihrem Veroeffentlichungstag auf Tage ausdehnen."""
    r = pd.Series(monat.values, index=[REL[rel](p) for p in monat.index]).dropna()
    r = r[~r.index.duplicated(keep="last")].sort_index()
    return r.reindex(idx.union(r.index)).ffill().reindex(idx)


# ---------- Bewertung ----------
def gewichtet(teile, gew):
    """teile: {n: Series}; fehlende Fenster werden aus den Gewichten herausgenommen."""
    summe = sum(teile[n].fillna(0) * g for n, g in gew.items())
    sg = sum(teile[n].notna().astype(float) * g for n, g in gew.items())
    return (summe / sg).where(sg > 0)


def aenderungen(monat, n):
    return monat - monat.shift(n)


def std5(c):
    return c.rolling(60, min_periods=24).std()


def gleitend_monat(monat, gew=ZEIT):
    """Gleitende Bewertung: 50 + 65 x clip(Veraenderung / 2 Std)."""
    teile = {}
    for n in gew:
        c = aenderungen(monat, n)
        teile[n] = 50 + 65 * clip(c / (2 * std5(c)))
    return gewichtet(teile, gew)


def trend_stufen(c, sd):
    a = c / sd
    p = pd.Series(np.select([a >= 1, a >= 0.5, a > -0.5, a > -1], [100, 75, 50, 25], 0), index=c.index, dtype=float)
    return p.where(c.notna() & sd.notna())


def ism_score(monat, grenzen):
    hoch, mitte, tief = grenzen
    niveau = pd.Series(np.select([monat >= hoch, monat >= mitte, monat >= tief], [100, 67, 33], 0),
                       index=monat.index, dtype=float).where(monat.notna())
    teile = {n: trend_stufen(aenderungen(monat, n), std5(aenderungen(monat, n))) for n in ZEIT}
    return 0.5 * niveau + 0.5 * gewichtet(teile, ZEIT)


def gscpi_score(monat):
    niveau = pd.Series(np.select([monat > 0, monat < 0], [100, 0], 50), index=monat.index, dtype=float).where(monat.notna())
    teile = {n: trend_stufen(aenderungen(monat, n), std5(aenderungen(monat, n))) for n in ZEIT}
    return 0.4 * niveau + 0.6 * gewichtet(teile, ZEIT)


def michigan_score(monat):
    teile = {}
    for n in ZEIT:
        c = aenderungen(monat, n).round(4)
        teile[n] = pd.Series(np.select([c > 0, c < 0], [100, 0], 50), index=c.index, dtype=float).where(c.notna())
    return sum(teile[n] for n in ZEIT) / 3


def verschiebung(v, versatz):
    """Wert vor 'versatz' (DateOffset/Timedelta) je Tag (letzter Stand an oder vor dem Tag)."""
    ziel = v.index - versatz
    pos = v.index.searchsorted(ziel, side="right") - 1
    w = np.where(pos >= 0, v.values[np.clip(pos, 0, None)], np.nan)
    return pd.Series(w, index=v.index)


def tag_aenderung(v, versatz, prozent=False):
    alt = verschiebung(v, versatz)
    return (v / alt - 1) * 100 if prozent else v - alt


def std_tag(c):
    return c.rolling("1826D", min_periods=250).std()


def auf_tage(s, idx):
    return s.reindex(idx.union(s.index)).ffill().reindex(idx)


# ---------- Hauptrechnung ----------
def inflation(idx):
    web, web_quelle = webquellen()
    cpi = jahresrate(fred_monat("CPIAUCSL"))
    core = jahresrate(fred_monat("CPILFESL"))
    ppi = jahresrate(fred_monat("PPIFIS"))
    cppi = jahresrate(fred_monat("PPIFES"))
    mich = fred_monat("MICH")
    ism_m = monatsreihe(web["ISM_MFG_PRICE"]["punkte"])
    ism_s = monatsreihe(web["ISM_SVC_PRICE"]["punkte"])
    gs = monatsreihe(web["GSCPI"]["punkte"])

    d = pd.DataFrame(index=idx)
    d["cpi"] = tag_reihe(gleitend_monat(cpi), "cpi", idx)
    d["core"] = tag_reihe(gleitend_monat(core), "cpi", idx)
    d["ppi"] = tag_reihe(gleitend_monat(ppi), "ppi", idx)
    d["cppi"] = tag_reihe(gleitend_monat(cppi), "ppi", idx)
    d["ism_m"] = tag_reihe(ism_score(ism_m, (52, 48, 47)), "ism_m", idx)
    d["ism_s"] = tag_reihe(ism_score(ism_s, (54.5, 50.5, 49.5)), "ism_s", idx)
    d["mich"] = tag_reihe(michigan_score(mich), "mich", idx)
    d["gscpi"] = tag_reihe(gscpi_score(gs), "gscpi", idx)

    # Breakeven 5J (1/2/3 Monate), impliziter CPI-Effekt an der CPI-Std
    be = fred("T5YIE").dropna()
    teile = {}
    for n in ZEIT_BE:
        c = tag_aenderung(be, pd.DateOffset(months=n))
        sd_cpi = tag_reihe(std5(aenderungen(cpi, n)), "cpi", idx)
        eff = (auf_tage(c, idx) * 2.4)
        teile[n] = 50 + 65 * clip(eff / (2 * sd_cpi))
    d["be"] = gewichtet(teile, ZEIT_BE)
    # 5y5y (1/3/6 Monate), gleitend an eigener Std
    ff = fred("T5YIFR").dropna()
    teile = {}
    for n in ZEIT:
        c = tag_aenderung(ff, pd.DateOffset(months=n))
        teile[n] = auf_tage(50 + 65 * clip(c / (2 * std_tag(c))), idx)
    d["ff"] = gewichtet(teile, ZEIT)
    # Brent (Yahoo BZ=F), Veraenderung in % gegen Marke
    br = yahoo("BZ=F", "5y")
    teile = {}
    for n, mark in MARKE_BRENT.items():
        c = tag_aenderung(br, pd.Timedelta(days=n), prozent=True)
        teile[n] = auf_tage(50 + 65 * clip(c / mark), idx)
    d["brent"] = gewichtet(teile, ZEIT_BRENT)
    d["brent_kurs"] = auf_tage(br, idx)

    d["b1"] = (10.92 * d["cpi"] + 13.08 * d["core"]) / 24
    d["b2"] = (7.735 * d["ppi"] + 9.265 * d["cppi"]) / 17
    d["b3"] = (5.25 * d["ism_m"] + 9.75 * d["ism_s"]) / 15
    d["b4"] = (8 * d["be"] + 6 * d["ff"] + 3 * d["mich"]) / 17
    d["b5"] = d["gscpi"]
    d["b6"] = d["brent"]
    d["infl"] = sum(BLOECKE[k] * d[k] for k in BLOECKE) / 100
    return d, web_quelle


def rechnen():
    z2.START = START
    z2.ENDE = HEUTE
    alle, tp_stand = z2.rechnen()
    zins = pd.Series({z["tag"]: z["score"] for z in alle})
    dxy = yahoo("DX-Y.NYB", "5y")
    idx = dxy[(dxy.index >= START) & (dxy.index <= HEUTE)].index
    d, web_quelle = inflation(idx)
    d["dxy"] = dxy.reindex(idx)
    d["zins"] = zins.reindex(idx)
    d["kombi"] = (38 * d["zins"] + 22.2 * d["infl"]) / 60.2
    return d, tp_stand, web_quelle


# ---------- Ausgabe ----------
def zahl(x, n=1):
    return "–" if pd.isna(x) else ("%.*f" % (n, x)).replace(".", ",")


def diagramm(d, spalten, titel_links):
    fig, ax = plt.subplots(figsize=(11.6, 5.4), dpi=200)
    rechts = ax.twinx()
    orange = "#D9730D"
    farben = {"zins": "#1F4E79", "infl": "#2E8B57", "kombi": "#7B2D8E"}
    namen = {"zins": "Zins-Score (links)", "infl": "Inflations-Score (links)", "kombi": "Zins + Inflation zusammen (links)"}
    for k in spalten:
        s = d[k].dropna()
        ax.plot(s.index, s.values, color=farben[k], lw=2.0 if k != "zins" else 1.7, label=namen[k])
    rechts.plot(d.index, d["dxy"], color=orange, lw=1.5, label="DXY Schlusskurs (rechts)")
    ax.axhline(50, color="#888888", lw=0.8, ls=":")
    ax.set_ylabel(titel_links)
    rechts.set_ylabel("DXY", color=orange)
    ax.xaxis.set_major_locator(mdates.MonthLocator(interval=2))
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%m.%Y"))
    ax.grid(axis="y", alpha=0.25)
    linien = ax.get_lines()[:len(spalten)] + rechts.get_lines()
    ax.legend(linien, [x.get_label() for x in linien], loc="upper center", bbox_to_anchor=(0.5, -0.07),
              ncol=len(linien), frameon=False, fontsize=9)
    fig.tight_layout()
    puffer = io.BytesIO()
    fig.savefig(puffer, format="png")
    plt.close(fig)
    puffer.seek(0)
    return puffer


def korrelation(d, k):
    x = d[[k, "dxy"]].dropna()
    niveau = x[k].corr(x["dxy"])
    w = x.iloc[::5]
    aend = w[k].diff().corr(w["dxy"].pct_change() * 100)
    return niveau, aend


def pdf(d, tp_stand, web_quelle):
    pdfmetrics.registerFont(TTFont("A", "C:/Windows/Fonts/arial.ttf"))
    pdfmetrics.registerFont(TTFont("AB", "C:/Windows/Fonts/arialbd.ttf"))
    pdfmetrics.registerFontFamily("A", normal="A", bold="AB", italic="A", boldItalic="AB")
    blau, hell, linie = colors.HexColor("#1F4E79"), colors.HexColor("#E8EEF5"), colors.HexColor("#C4CAD1")
    h1 = ParagraphStyle("H1", fontName="AB", fontSize=16, leading=20, textColor=blau, spaceAfter=4)
    h2 = ParagraphStyle("H2", fontName="AB", fontSize=11, leading=14, textColor=blau, spaceBefore=8, spaceAfter=4)
    t = ParagraphStyle("T", fontName="A", fontSize=8.8, leading=12, spaceAfter=4)
    seite = landscape(A4)
    breite = seite[0] - 24 * mm
    grund = [("FONTNAME", (0, 0), (-1, -1), "A"), ("FONTSIZE", (0, 0), (-1, -1), 8.4), ("GRID", (0, 0), (-1, -1), 0.4, linie),
             ("BACKGROUND", (0, 0), (-1, 0), blau), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
             ("FONTNAME", (0, 0), (-1, 0), "AB"), ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
             ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]
    tag = lambda ts: ts.strftime("%d.%m.%Y")
    ende = d.index[-1]
    letzte = d.iloc[-1]
    gz = d["zins"].dropna()
    kom = d["kombi"].dropna()

    # Korrelationen
    kor = [["Reihe", "Niveau gegen DXY", "Wochenänderung gegen DXY-Änderung"]]
    for k, n in (("zins", "Zins-Score"), ("infl", "Inflations-Score"), ("kombi", "Zins + Inflation")):
        a, b = korrelation(d, k)
        kor.append([n, zahl(a, 2), zahl(b, 2)])
    kortab = Table(kor, colWidths=[breite * x for x in (0.3, 0.3, 0.4)])
    kortab.setStyle(TableStyle(grund))

    # Zerlegung letzter Tag
    teile = [("Verbraucherpreise (24 %)", [("CPI", "cpi", 45.5), ("Core CPI", "core", 54.5)], "b1"),
             ("PPI (17 %)", [("PPI", "ppi", 45.5), ("Core PPI", "cppi", 54.5)], "b2"),
             ("ISM Prices (15 %)", [("Manufacturing", "ism_m", 35), ("Services", "ism_s", 65)], "b3"),
             ("Erwartungen (17 %)", [("Breakeven 5J", "be", 47.1), ("5y5y", "ff", 35.3), ("Michigan", "mich", 17.6)], "b4"),
             ("GSCPI (7 %)", [("GSCPI", "gscpi", 100)], "b5"),
             ("Brent (20 %)", [("Brent (Yahoo)", "brent", 100)], "b6")]
    zer = [["Block / Parameter", "Anteil im Block", "Punkte"]]
    stil = grund + []
    for name, ps, b in teile:
        i = len(zer)
        zer.append([name, "", zahl(letzte[b])])
        stil += [("BACKGROUND", (0, i), (-1, i), hell), ("FONTNAME", (0, i), (-1, i), "AB")]
        if len(ps) > 1 or ps[0][1] != b:
            for pn, k, a in ps:
                zer.append(["   " + pn, f"{a:g} %".replace(".", ","), zahl(letzte[k])])
    zer.append(["Inflations-Score", "100 %", zahl(letzte["infl"])])
    stil += [("FONTNAME", (0, len(zer) - 1), (-1, len(zer) - 1), "AB")]
    zertab = Table(zer, colWidths=[breite * x for x in (0.5, 0.25, 0.25)])
    zertab.setStyle(TableStyle(stil))

    # letzte Tage
    kopf = ["Datum", "Infl.", "Zins", "Kombi", "DXY", "B1", "B2", "B3", "B4", "B5", "B6", "Brent $"]
    daten = [kopf]
    for ts, r in d.iloc[::-1].head(15).iterrows():
        daten.append([tag(ts), zahl(r["infl"]), zahl(r["zins"]), zahl(r["kombi"]), zahl(r["dxy"], 2)] +
                     [zahl(r[b]) for b in ("b1", "b2", "b3", "b4", "b5", "b6")] + [zahl(r["brent_kurs"], 2)])
    lt = Table(daten, colWidths=[breite * 0.1] + [breite * 0.9 / 11] * 11, repeatRows=1)
    lt.setStyle(TableStyle(grund + [("FONTNAME", (1, 1), (1, -1), "AB"), ("BACKGROUND", (1, 1), (1, -1), hell)]))

    story = [
        Paragraph("Inflations-Score, Zins-Score und DXY, 2 Jahre", h1),
        Paragraph(f"{tag(d.index[0])} bis {tag(ende)} · {len(d)} Handelstage · Skala 50 = neutral, höher = USD-stärkend. "
                  f"Inflations-Score zuletzt <b>{zahl(letzte['infl'])}</b> ({tag(ende)}), Zins-Score zuletzt "
                  f"<b>{zahl(gz.iloc[-1])}</b> ({tag(gz.index[-1])}). Datensammlung, keine Handelsempfehlung.", t),
        Image(diagramm(d, ["zins", "infl"], "Score (50 = neutral)"), width=breite, height=breite * 5.4 / 11.6),
        PageBreak(),
        Paragraph("Zins und Inflation zusammen gegen DXY, 2 Jahre", h1),
        Paragraph("Gewichtung beider Bereiche nach den Grundgewichten des USD-Scores: Zinsen 38 %, Inflation 22,2 % "
                  "(zusammen 60,2 %), das sind 63,1 % Zins und 36,9 % Inflation. Der Verlauf läuft bis "
                  f"{tag(kom.index[-1])}, dem letzten Tag mit Zins-Score. Zuletzt: <b>{zahl(kom.iloc[-1])}</b>.", t),
        Image(diagramm(d, ["kombi"], "Zins + Inflation (50 = neutral)"), width=breite, height=breite * 5.4 / 11.6),
        PageBreak(),
        Paragraph("Zusammenhang mit dem DXY (nur beschreibend)", h2),
        kortab, Spacer(1, 4),
        Paragraph("Wochenänderung: jeder fünfte Handelstag, Score-Änderung in Punkten gegen DXY-Änderung in % derselben Woche. "
                  "Werte unter ±0,2 sind bei rund 100 Wochen nicht von Zufall zu unterscheiden. Der DXY steckt über Nr. 24 "
                  "selbst im Zins-Score. Zwei Jahre sind eine dünne Grundlage, nichts davon ist ein Test auf Prognosekraft.", t),
        Paragraph(f"Inflations-Score nach Blöcken, {tag(ende)}", h2), zertab,
        PageBreak(),
        Paragraph("Letzte 15 Tage", h2), lt, Spacer(1, 4),
        Paragraph("B1 bis B6 = Blockwerte: Verbraucherpreise, PPI, ISM Prices, Erwartungen, GSCPI, Brent.", t),
        Paragraph("Hinweise zur Berechnung", h2),
        Paragraph("Veröffentlichungstermine sind genähert (CPI am 12., PPI am 14. des Folgemonats, ISM Manufacturing am 1. und "
                  "Services am 3. Werktag, GSCPI am 4. Werktag, Michigan zum Monatsende); jeder Tag nutzt nur Werte, die an diesem Tag "
                  "bekannt gewesen wären. Der Oktober 2025 fehlt beim CPI (Shutdown), betroffene Fenster werden aus der Gewichtung "
                  "herausgenommen. Die Std der Veränderungen läuft rollierend über 5 Jahre (ab 24 Beobachtungen). Bei ISM Prices "
                  "liegt die Historie nur ab Januar 2021 vor, die Std am Anfang beruht daher auf weniger als 5 Jahren. "
                  "Breakeven 5J: Veränderung × 2,4 als impliziter CPI-Effekt, gemessen an der CPI-Std im gleichen Fenster. "
                  "Brent: Yahoo BZ=F (Front-Month-Future), Marken 5,2 / 6,8 / 10 % für 8 / 14 / 30 Tage. ISM-Niveaustufen "
                  "stammen aus dem Wachstums-Framework und lösen beim Prices-Index fast immer die oberste Stufe aus.", t),
        Paragraph("Zins-Score: gleiche Rechnung wie im 2-Jahres-Zins-PDF, ohne FedWatch (Futures für 2 Jahre nicht abrufbar, "
                  f"Gruppe B je zur Hälfte aus Nr. 13 und 14). Term Premium nur bis {tp_stand.strftime('%d.%m.%Y')}. "
                  f"ISM- und GSCPI-Daten: {web_quelle} aus dem Makro-Dashboard. Keine Regel ist gegen Kursverläufe getestet.", t),
        Paragraph("Quellen: FRED (CPIAUCSL, CPILFESL, PPIFIS, PPIFES, MICH, T5YIE, T5YIFR sowie die Zins-Reihen), Yahoo Finance "
                  "(BZ=F, DX-Y.NYB, inoffiziell), Makro-Dashboard (ISM Prices, GSCPI).", t),
    ]
    SimpleDocTemplate(ZIEL, pagesize=seite, leftMargin=12 * mm, rightMargin=12 * mm, topMargin=12 * mm,
                      bottomMargin=12 * mm, title="Inflations-Score gegen Zins-Score und DXY", author="Trading Brain").build(story)


if __name__ == "__main__":
    d, tp_stand, web_quelle = rechnen()
    pdf(d, tp_stand, web_quelle)
    pd.set_option("display.width", 220)
    print(web_quelle, len(d), d.index[0].date(), d.index[-1].date())
    print(d[["infl", "zins", "kombi", "dxy"]].describe().round(1))
    print(d.iloc[-1][["cpi", "core", "ppi", "cppi", "ism_m", "ism_s", "be", "ff", "mich", "gscpi", "brent", "b1", "b2", "b3", "b4", "b5", "b6", "infl", "zins", "kombi", "dxy", "brent_kurs"]].round(1))
    print(d[["infl", "zins", "kombi"]].iloc[::40].round(1))
    print("NaN je Spalte:", d[["cpi", "core", "ppi", "cppi", "ism_m", "ism_s", "be", "ff", "mich", "gscpi", "brent", "infl"]].isna().sum().to_dict())

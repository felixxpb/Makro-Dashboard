# -*- coding: utf-8 -*-
"""Wachstums-Score taeglich fuer 2 Jahre, mit Zins-, Inflations-, Arbeitsmarkt-Score und DXY, als PDF.

Aufruf: python -X utf8 USD_Score_Wachstum_Verlauf.py
Regeln: 05_USD_Score.md, Abschnitt 3i (Felix, 2026-12-16/17).
Zins-/Inflations-/Arbeitsmarkt-Score und Datenabruf: aus USD_Score_Arbeitsmarkt_Verlauf.py (A) und
USD_Score_Inflation_Verlauf.py (I).
"""
import io
import os
import sys
import urllib.request

import numpy as np
import pandas as pd

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import USD_Score_Arbeitsmarkt_Verlauf as A      # noqa: E402
import USD_Score_Inflation_Verlauf as I         # noqa: E402

import matplotlib.dates as mdates               # noqa: E402
import matplotlib.pyplot as plt                 # noqa: E402
from reportlab.lib import colors                # noqa: E402
from reportlab.lib.pagesizes import A4, landscape  # noqa: E402
from reportlab.lib.styles import ParagraphStyle    # noqa: E402
from reportlab.lib.units import mm              # noqa: E402
from reportlab.pdfbase import pdfmetrics        # noqa: E402
from reportlab.pdfbase.ttfonts import TTFont    # noqa: E402
from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle  # noqa: E402

ZIEL = os.path.join(HIER, "USD_Score_Wachstum_Zins_Inflation_Arbeit_DXY_2Jahre.pdf")
ZEIT = I.ZEIT                                    # 1/3/6 Monate 27,5 / 40 / 32,5
ZEITQ = {1: 0.40, 2: 0.35, 4: 0.25}              # GDP: 1/2/4 Quartale
MIN_Q = 8                                        # Mindestzahl Quartale fuer die Std (Annahme)

# Veroeffentlichungstermine (Naeherung)
I.REL.update({
    "gdp": lambda q: I.bd(q.end_time.normalize() + pd.Timedelta(days=30)),
    "gdpnow": lambda q: q.start_time,                         # Felix: GDPNow = Schaetzung fuer heute
    "cb": lambda p: I.bd(p.end_time.normalize()),
    "nfib": lambda p: I.bd((p + 1).start_time + pd.Timedelta(days=9)),
    "dg": lambda p: I.bd((p + 1).start_time + pd.Timedelta(days=25)),
    "oecd": lambda p: I.bd((p + 1).start_time + pd.Timedelta(days=10)),
})
tage = A.tage


# ---------- Hilfen ----------
def quartale(reihe):
    s = I.fred(reihe).dropna()
    s.index = s.index.to_period("Q")
    s = s.groupby(level=0).last()
    return s.reindex(pd.period_range(s.index[0], s.index[-1], freq="Q"))


def stdq(c, shifts):
    """Std ueber 5 Jahre (20 Quartale); Werte mit 2020/21 am Anfang oder Ende zaehlen nicht."""
    m = c.copy()
    m[[A.gesperrt(p) or any(A.gesperrt(p - k) for k in shifts) for p in c.index]] = np.nan
    return m.rolling(20, min_periods=MIN_Q).std()


def trendq(reihe):
    teile = {}
    for k in ZEITQ:
        c = reihe - reihe.shift(k)
        teile[k] = A.stufen(c, stdq(c, (k,)))
    return I.gewichtet(teile, ZEITQ)


def niveauq(wert, echt):
    """Abstand des Werts zum Mittel der 4 letzten echten GDP-Quartale, Std-Stufen."""
    mittel = sum(echt.shift(k) for k in range(1, 5)) / 4
    dev = wert - mittel
    return A.stufen(dev, stdq(dev, (1, 2, 3, 4)))


def ism_niveau(m, hoch, mitte, t3, t6):
    n = pd.Series(np.where(m > hoch, 100.0, np.where(m >= mitte, 50.0, 25.0)), index=m.index).where(m.notna())
    schwach = ((m < t3).rolling(3).sum() == 3) | ((m < t6).rolling(6).sum() == 6)
    return n.where(~schwach, 0.0)


def stufen_niveau(m, grenzen, punkte):
    """grenzen absteigend, punkte eine Stelle laenger."""
    bed = [m >= g for g in grenzen]
    return pd.Series(np.select(bed, punkte[:-1], punkte[-1]), index=m.index, dtype=float).where(m.notna())


def umich():
    req = urllib.request.Request("https://www.sca.isr.umich.edu/files/tbmiccice.csv", headers={"User-Agent": "Mozilla/5.0"})
    t = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "ignore")
    d = pd.read_csv(io.StringIO(t))
    d = d[d["YYYY"] >= 2019].copy()
    d["p"] = [pd.Period(f"{int(y)}-{pd.to_datetime(mo, format='%B').month:02d}", "M") for y, mo in zip(d["YYYY"], d["Month"])]
    s = d.dropna(subset=["ICE"]).set_index("p")["ICE"].astype(float)
    return s.reindex(pd.period_range(s.index[0], s.index[-1], freq="M"))


def oecd_cli():
    url = ("https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_CLI,/USA.M.LI...AA...H"
           "?startPeriod=2019-01&dimensionAtObservation=AllDimensions&format=csvfile")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    t = urllib.request.urlopen(req, timeout=90).read().decode("utf-8", "ignore")
    d = pd.read_csv(io.StringIO(t))
    s = pd.Series(d["OBS_VALUE"].values, index=[pd.Period(x, "M") for x in d["TIME_PERIOD"]]).sort_index()
    return s.reindex(pd.period_range(s.index[0], s.index[-1], freq="M"))


def ism_wachstum(monat, grenzen):
    return 0.5 * ism_niveau(monat, *grenzen) + 0.5 * A.trend(monat)


# ---------- Parameter ----------
def wachstum(idx):
    web, web_quelle = I.webquellen()
    d = pd.DataFrame(index=idx)

    # A: GDP und GDPNow (Real GDP 40, GDPNow 60), Niveau 40 / Trend 60
    g = quartale("A191RL1Q225SBEA")
    n = quartale("GDPNOW").reindex(g.index.union(quartale("GDPNOW").index))
    n = n.reindex(pd.period_range(g.index[0], n.index[-1], freq="Q"))
    g = g.reindex(n.index)
    real_punkte = 0.4 * niveauq(g, g) + 0.6 * trendq(g)
    # GDPNow immer gegen die ECHTEN GDP-Werte (Felix)
    teile = {}
    for k in ZEITQ:
        c = n - g.shift(k)
        teile[k] = A.stufen(c, stdq(c, (k,)))
    now_punkte = 0.4 * niveauq(n, g) + 0.6 * I.gewichtet(teile, ZEITQ)
    d["gdp"] = tage(real_punkte, "gdp", idx)
    d["gdpnow"] = tage(now_punkte, "gdpnow", idx)
    d["gA"] = 0.4 * d["gdp"] + 0.6 * d["gdpnow"]

    # B: ISM (3 Werte, Nr. 16 sammelt sich erst), je 1/3
    mfg = (52, 48, 47, 48)
    svc = (54.5, 50.5, 49.5, 50.5)
    d["no"] = tage(ism_wachstum(I.monatsreihe(web["ISM_MFG_NO"]["punkte"]), mfg), "ism_m", idx)
    d["bl"] = tage(ism_wachstum(I.monatsreihe(web["ISM_MFG_BACKLOG"]["punkte"]), mfg), "ism_m", idx)
    d["ba"] = tage(ism_wachstum(I.monatsreihe(web["ISM_SVC_BUSACT"]["punkte"]), svc), "ism_s", idx)
    d["gB"] = (d["no"] + d["bl"] + d["ba"]) / 3

    # C: harte Auftraege (je 50)
    dg = I.fred_monat("DGORDER")
    pct = {k: (dg / dg.shift(k) - 1) * 100 for k in ZEIT}
    d["dg"] = tage(I.gewichtet({k: A.stufen(c, A.std_ohne(c, k)) for k, c in pct.items()}, ZEIT), "dg", idx)
    ver = I.fred_monat("DGORDER") / I.fred_monat("AMDMVS")
    sd = ver.copy()
    sd[[A.gesperrt(p) for p in ver.index]] = np.nan
    sd = sd.rolling(60, min_periods=A.MIN_N).std()
    d["ratio"] = tage(0.4 * A.stufen(ver - 1, sd) + 0.6 * A.trend(ver), "dg", idx)
    d["gC"] = 0.5 * d["dg"] + 0.5 * d["ratio"]

    # D: Stimmung (CB 40, Michigan 15, NFIB 45), Niveau 40 / Trend 60
    cb = I.monatsreihe(web["CB_CCI"]["punkte"])
    nf = I.monatsreihe(web["NFIB"]["punkte"])
    mi = umich()
    d["cb"] = tage(0.4 * stufen_niveau(cb, [100.0001, 80, 65], [100, 67, 33, 0]) + 0.6 * A.trend(cb), "cb", idx)
    d["mich"] = tage(0.4 * stufen_niveau(mi, [100, 80, 60], [100, 67, 33, 0]) + 0.6 * A.trend(mi), "mich", idx)
    d["nfib"] = tage(0.4 * stufen_niveau(nf, [105, 100, 95, 90], [100, 75, 50, 25, 0]) + 0.6 * A.trend(nf), "nfib", idx)
    d["gD"] = 0.40 * d["cb"] + 0.15 * d["mich"] + 0.45 * d["nfib"]

    # E: OECD Leading Indicator (Schwelle 100 = 50 Punkte, Std der Reihe), Niveau 40 / Trend 60
    cli = oecd_cli()
    sdc = cli.copy()
    sdc[[A.gesperrt(p) for p in cli.index]] = np.nan
    sdc = sdc.rolling(60, min_periods=A.MIN_N).std()
    d["gE"] = tage(0.4 * A.stufen(cli - 100, sdc) + 0.6 * A.trend(cli), "oecd", idx)

    d["wachstum"] = 0.30 * d["gA"] + 0.275 * d["gB"] + 0.10 * d["gC"] + 0.225 * d["gD"] + 0.10 * d["gE"]
    stand = {"Michigan": mi.index[-1], "OECD CLI": cli.index[-1], "Durable Goods": dg.dropna().index[-1],
             "Real GDP": g.dropna().index[-1], "GDPNow": n.dropna().index[-1]}
    return d, web_quelle, stand


def rechnen():
    basis, tp_stand, web_quelle = A.rechnen()
    w, _, stand = wachstum(basis.index)
    d = pd.concat([basis, w], axis=1)
    d["kombi4"] = (38 * d["zins"] + 22.2 * d["infl"] + 22.2 * d["arbeit"] + 17.6 * d["wachstum"]) / 100
    return d, tp_stand, web_quelle, stand


# ---------- Ausgabe ----------
zahl = I.zahl
FARBEN = {"wachstum": "#C77D0A", "arbeit": "#B23A48", "zins": "#1F4E79", "infl": "#2E8B57", "kombi4": "#7B2D8E"}
NAMEN = {"wachstum": "Wachstums-Score (links)", "arbeit": "Arbeitsmarkt-Score (links)", "zins": "Zins-Score (links)",
         "infl": "Inflations-Score (links)", "kombi4": "Alle vier Bereiche (links)"}


def diagramm(d, spalten, titel):
    fig, ax = plt.subplots(figsize=(11.6, 5.4), dpi=200)
    rechts = ax.twinx()
    orange = "#D9730D"
    for k in spalten:
        s = d[k].dropna()
        haupt = k in ("wachstum", "kombi4")
        ax.plot(s.index, s.values, color=FARBEN[k], lw=2.1 if haupt else 1.2, alpha=1 if haupt else 0.75, label=NAMEN[k])
    rechts.plot(d.index, d["dxy"], color=orange, lw=1.5, label="DXY Schlusskurs (rechts)")
    ax.axhline(50, color="#888888", lw=0.8, ls=":")
    ax.set_ylabel(titel)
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


def pdf(d, tp_stand, web_quelle, stand):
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
             ("TOPPADDING", (0, 0), (-1, -1), 1.6), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.6)]
    tag = lambda ts: ts.strftime("%d.%m.%Y")
    ende = d.index[-1]
    letzte = d.iloc[-1]
    gz = d["zins"].dropna()
    kom = d["kombi4"].dropna()

    kor = [["Reihe", "Niveau gegen DXY", "Wochenänderung gegen DXY-Änderung"]]
    for k, n in (("wachstum", "Wachstums-Score"), ("arbeit", "Arbeitsmarkt-Score"), ("zins", "Zins-Score"),
                 ("infl", "Inflations-Score"), ("kombi4", "Alle vier zusammen")):
        a, b = I.korrelation(d, k)
        kor.append([n, zahl(a, 2), zahl(b, 2)])
    kortab = Table(kor, colWidths=[breite * x for x in (0.3, 0.3, 0.4)])
    kortab.setStyle(TableStyle(grund))

    bloecke = [("A · GDP (30 %)", "gA", [("Real GDP", "gdp", "40 %"), ("GDPNow", "gdpnow", "60 %")]),
               ("B · ISM-Umfragen (27,5 %)", "gB", [("Mfg New Orders", "no", "je ein Drittel"),
                                                  ("Mfg Backlog", "bl", "je ein Drittel"),
                                                  ("Services Business Activity", "ba", "je ein Drittel")]),
               ("C · harte Auftragslage (10 %)", "gC", [("Durable Goods Orders", "dg", "50 %"),
                                                       ("Order-to-Shipment Ratio", "ratio", "50 %")]),
               ("D · Stimmung (22,5 %)", "gD", [("Consumer Confidence", "cb", "40 %"), ("Michigan Expectations", "mich", "15 %"),
                                               ("NFIB", "nfib", "45 %")]),
               ("E · OECD Leading Indicator (10 %)", "gE", [])]
    zer = [["Gruppe / Parameter", "Anteil in der Gruppe", "Punkte"]]
    stil = list(grund)
    for name, g, ps in bloecke:
        i = len(zer)
        zer.append([name, "", zahl(letzte[g])])
        stil += [("BACKGROUND", (0, i), (-1, i), hell), ("FONTNAME", (0, i), (-1, i), "AB")]
        zer += [["   " + pn, a, zahl(letzte[k])] for pn, k, a in ps]
    zer.append(["Wachstums-Score", "100 %", zahl(letzte["wachstum"])])
    stil += [("FONTNAME", (0, len(zer) - 1), (-1, len(zer) - 1), "AB")]
    zertab = Table(zer, colWidths=[breite * x for x in (0.5, 0.25, 0.25)])
    zertab.setStyle(TableStyle(stil))

    kopf = ["Datum", "Wachstum", "Arbeit", "Zins", "Infl.", "Kombi", "DXY", "GDP", "ISM", "Aufträge", "Stimmung"]
    daten = [kopf]
    for ts, r in d.iloc[::-1].head(15).iterrows():
        daten.append([tag(ts), zahl(r["wachstum"]), zahl(r["arbeit"]), zahl(r["zins"]), zahl(r["infl"]), zahl(r["kombi4"]),
                      zahl(r["dxy"], 2), zahl(r["gA"]), zahl(r["gB"]), zahl(r["gC"]), zahl(r["gD"])])
    lt = Table(daten, colWidths=[breite * 0.11] + [breite * 0.89 / 10] * 10, repeatRows=1)
    lt.setStyle(TableStyle(grund + [("FONTNAME", (1, 1), (1, -1), "AB"), ("BACKGROUND", (1, 1), (1, -1), hell)]))

    hoehe = breite * 5.4 / 11.6
    story = [
        Paragraph("Wachstums-Score, Arbeitsmarkt-, Zins-, Inflations-Score und DXY, 2 Jahre", h1),
        Paragraph(f"{tag(d.index[0])} bis {tag(ende)} · {len(d)} Handelstage · Skala 50 = neutral, höher = USD-stärkend. "
                  f"Wachstums-Score zuletzt <b>{zahl(letzte['wachstum'])}</b> ({tag(ende)}), Arbeitsmarkt-Score "
                  f"<b>{zahl(letzte['arbeit'])}</b>, Zins-Score <b>{zahl(gz.iloc[-1])}</b> ({tag(gz.index[-1])}), "
                  f"Inflations-Score <b>{zahl(letzte['infl'])}</b>. Datensammlung, keine Handelsempfehlung.", t),
        Image(diagramm(d, ["wachstum", "arbeit", "zins", "infl"], "Score (50 = neutral)"), width=breite, height=hoehe),
        PageBreak(),
        Paragraph("Alle vier Bereiche zusammen gegen DXY, 2 Jahre", h1),
        Paragraph("Gewichtung nach den Grundgewichten des USD-Scores: Zinsen 38 %, Inflation 22,2 %, Arbeitsmarkt 22,2 %, "
                  "Wachstum 17,6 %. Der Verlauf läuft bis "
                  f"{tag(kom.index[-1])}, dem letzten Tag mit Zins-Score. Zuletzt: <b>{zahl(kom.iloc[-1])}</b>.", t),
        Image(diagramm(d, ["kombi4"], "Alle vier Bereiche (50 = neutral)"), width=breite, height=hoehe),
        PageBreak(),
        Paragraph("Zusammenhang mit dem DXY (nur beschreibend)", h2),
        kortab, Spacer(1, 4),
        Paragraph("Wochenänderung: jeder fünfte Handelstag, Score-Änderung in Punkten gegen DXY-Änderung in % derselben Woche. "
                  "Werte unter ±0,2 sind bei rund 100 Wochen nicht von Zufall zu unterscheiden. Zwei Jahre sind eine dünne "
                  "Grundlage, nichts davon ist ein Test auf Prognosekraft.", t),
        Paragraph(f"Wachstums-Score nach Gruppen, {tag(ende)}", h2), zertab,
        PageBreak(),
        Paragraph("Letzte 15 Tage", h2), lt, Spacer(1, 4),
        Paragraph("Hinweise zur Berechnung", h2),
        Paragraph("Veröffentlichungstermine sind genähert (GDP 30 Tage nach Quartalsende, Durable Goods am 26. des Folgemonats, "
                  "ISM am 1. und 3. Werktag, Consumer Confidence am Monatsende, NFIB am 10. des Folgemonats, Michigan am "
                  "Monatsende, OECD-Index am 10. des Folgemonats). Die Werte sind der heutige, revidierte Datenstand, "
                  "nicht der damals veröffentlichte. Der OECD-Index wird laut Datenquellen-Notizen stark revidiert.", t),
        Paragraph("<b>GDPNow:</b> Es gibt keine tagesgenaue Zeitreihe der Schätzungen. Je Quartal wird der letzte Stand genommen "
                  "und ab Quartalsbeginn angewendet. Der Verlauf zeigt damit innerhalb eines Quartals den späteren Endwert, "
                  "nicht die damalige Schätzung. GDPNow wird immer gegen die echten GDP-Werte gemessen (Felix).", t),
        Paragraph("<b>Services New Orders (Nr. 16)</b> fehlen, ihre Historie wird erst gesammelt (Entscheidung Felix). "
                  "Gruppe B besteht bis dahin aus drei Werten zu je einem Drittel.", t),
        Paragraph("Std der Veränderungen rollierend über 5 Jahre, 2020 und 2021 ausgenommen. Monatsreihen mindestens 18, "
                  f"Quartalsreihen (GDP) mindestens {MIN_Q} Beobachtungen (meine Annahme). Am Anfang des Verlaufs ist die "
                  "Vergleichsbasis dadurch nur rund 2 Jahre lang. ISM, Consumer Confidence und NFIB liegen ab Januar 2021 "
                  "vor. Datenstand der Reihen: "
                  + ", ".join(f"{k} bis {v}" for k, v in stand.items()) + ".", t),
        Paragraph(f"Zins- und Inflations-Score wie im Inflations-PDF, Term Premium nur bis {tp_stand.strftime('%d.%m.%Y')}. "
                  f"ISM-, CB- und NFIB-Daten: {web_quelle} aus dem Makro-Dashboard. Keine Regel ist gegen Kursverläufe getestet.", t),
        Paragraph("Quellen: FRED (A191RL1Q225SBEA, GDPNOW, DGORDER, AMDMVS und die Reihen der anderen Bereiche), "
                  "Makro-Dashboard (ISM, Consumer Confidence, NFIB), Universität Michigan (tbmiccice.csv), OECD (CLI USA), "
                  "Yahoo Finance (DX-Y.NYB, inoffiziell).", t),
    ]
    SimpleDocTemplate(ZIEL, pagesize=seite, leftMargin=12 * mm, rightMargin=12 * mm, topMargin=12 * mm,
                      bottomMargin=12 * mm, title="Wachstums-Score gegen DXY", author="Trading Brain").build(story)


PARAM = ["gdp", "gdpnow", "gA", "no", "bl", "ba", "gB", "dg", "ratio", "gC", "cb", "mich", "nfib", "gD", "gE", "wachstum"]

if __name__ == "__main__":
    d, tp_stand, web_quelle, stand = rechnen()
    pdf(d, tp_stand, web_quelle, stand)
    pd.set_option("display.width", 220)
    print(web_quelle, len(d), d.index[0].date(), d.index[-1].date())
    print("Stand der Reihen:", {k: str(v) for k, v in stand.items()})
    print("letzter Tag:", d.iloc[-1][PARAM].round(1).to_dict())
    print(d[["wachstum", "gA", "gB", "gC", "gD", "gE", "arbeit", "kombi4"]].describe().round(1))
    print(d[["wachstum", "gA", "gB", "gC", "gD", "gE"]].iloc[::40].round(1))
    print("NaN je Spalte:", d[PARAM].isna().sum().to_dict())

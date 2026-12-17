# -*- coding: utf-8 -*-
"""Arbeitsmarkt-Score taeglich fuer 2 Jahre, mit Zins-Score, Inflations-Score und DXY, als PDF.

Aufruf: python -X utf8 USD_Score_Arbeitsmarkt_Verlauf.py
Regeln: 05_USD_Score.md, Abschnitt 3h (Felix, 2026-12-16).
Zins- und Inflations-Score sowie Datenabruf: aus USD_Score_Inflation_Verlauf.py.
"""
import os
import sys

import numpy as np
import pandas as pd

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import USD_Score_Inflation_Verlauf as I     # noqa: E402

import io                                   # noqa: E402
import matplotlib.dates as mdates           # noqa: E402
import matplotlib.pyplot as plt             # noqa: E402
from reportlab.lib import colors            # noqa: E402
from reportlab.lib.pagesizes import A4, landscape  # noqa: E402
from reportlab.lib.styles import ParagraphStyle    # noqa: E402
from reportlab.lib.units import mm          # noqa: E402
from reportlab.pdfbase import pdfmetrics    # noqa: E402
from reportlab.pdfbase.ttfonts import TTFont  # noqa: E402
from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle  # noqa: E402

ZIEL = os.path.join(HIER, "USD_Score_Arbeitsmarkt_Zins_Inflation_DXY_2Jahre.pdf")
ZEIT = I.ZEIT                                # 1/3/6 Monate 27,5 / 40 / 32,5
MIN_N = 18                                   # Mindestzahl Beobachtungen fuer die Std (Annahme)
NACHTRAG_CHALLENGER = {"2026-09": 43281, "2026-10": 43994}   # fehlen im Dashboard, Presseberichte
AUSSCHLUSS = True                            # 2020/21 nicht in der Std (Felix)

# Punktetabelle der Richtungen: (Zeilenreihe, Spaltenreihe), 1 = steigt, 0 = unveraendert, -1 = faellt
TABELLE = {(1, 1): 100, (1, 0): 75, (1, -1): 25,
           (0, 1): 75, (0, 0): 50, (0, -1): 25,
           (-1, 1): 75, (-1, 0): 25, (-1, -1): 0}

REL = {
    "job": lambda p: I.bd((p + 1).start_time + pd.offsets.Week(weekday=4) * 0),   # 1. Freitag Folgemonat
    "jolts": lambda p: I.bd((p + 2).start_time),
    "chal": lambda p: I.bd((p + 1).start_time + pd.Timedelta(days=3)),
    "eci": lambda q: I.bd(q.end_time.normalize() + pd.Timedelta(days=30)),
}
REL["job"] = lambda p: (p + 1).start_time + pd.Timedelta(days=(4 - (p + 1).start_time.dayofweek) % 7)
I.REL.update(REL)


def tage(s, rel, idx):
    return I.tag_reihe(s, rel, idx)


# ---------- Std ohne 2020/21 ----------
def gesperrt(periode):
    return periode.year in (2020, 2021)


def std_ohne(c, n):
    """Std rollierend 5 Jahre; Aenderungen, deren Anfang oder Ende in 2020/21 liegt, zaehlen nicht."""
    m = c.copy()
    if AUSSCHLUSS:
        m[[gesperrt(p) or gesperrt(p - n) for p in c.index]] = np.nan
    return m.rolling(60, min_periods=MIN_N).std()


def std_niveau(dev):
    """Std der Abweichung vom 12-Monats-Mittel; gesperrt, wenn das Fenster 2020/21 beruehrt."""
    m = dev.copy()
    if AUSSCHLUSS:
        m[[2020 <= p.year <= 2022 for p in dev.index]] = np.nan
    return m.rolling(60, min_periods=MIN_N).std()


def stufen(c, sd):
    """ab +1 Std 100, +0,5..+1 75, dazwischen 50, -1..-0,5 25, ab -1 0."""
    return I.trend_stufen(c.round(6), sd)


def trend(monat):
    teile = {}
    for n in ZEIT:
        c = monat - monat.shift(n)
        teile[n] = stufen(c, std_ohne(c, n))
    return I.gewichtet(teile, ZEIT)


def niveau_mittel(monat):
    dev = monat - monat.shift(1).rolling(12, min_periods=11).mean()
    return stufen(dev, std_niveau(dev))


# ---------- Parameter ----------
def ism(monat, grenzen):
    hoch, mitte, tief = grenzen
    niveau = pd.Series(np.select([monat >= hoch, monat >= mitte, monat >= tief], [100, 67, 33], 0),
                       index=monat.index, dtype=float).where(monat.notna())
    return 0.5 * niveau + 0.5 * trend(monat)


def richtung(monat, n, stellen=1):
    c = (monat - monat.shift(n)).round(stellen)
    return np.sign(c)


def tabelle_tage(zeile, spalte, n_z, n_s, rel_z, rel_s, idx):
    """Punkte je Tag aus dem zuletzt bekannten Richtungspaar."""
    a = tage(richtung(zeile, n_z), rel_z, idx)
    b = tage(richtung(spalte, n_s), rel_s, idx)
    return pd.Series([np.nan if pd.isna(x) or pd.isna(y) else TABELLE[(int(x), int(y))] for x, y in zip(a, b)],
                     index=idx, dtype=float)


def jolts_kombi(zeile, spalte, idx):
    """A und B: Richtungen 60 %, Veraenderung des Abstands 40 % (wachsend = weniger Punkte)."""
    richt = {n: tabelle_tage(zeile, spalte, n, n, "jolts", "jolts", idx) for n in ZEIT}
    abst = 100 - trend(zeile - spalte)
    return 0.6 * I.gewichtet(richt, ZEIT) + 0.4 * tage(abst, "jolts", idx)


def arbeitsmarkt(idx):
    web, web_quelle = I.webquellen()
    d = pd.DataFrame(index=idx)
    # Gruppe 1: vorlaufend
    d["ism_m"] = tage(ism(I.monatsreihe(web["ISM_MFG_EMP"]["punkte"]), (52, 48, 47)), "ism_m", idx)
    d["ism_s"] = tage(ism(I.monatsreihe(web["ISM_SVC_EMP"]["punkte"]), (54.5, 50.5, 49.5)), "ism_s", idx)
    ch = I.monatsreihe(web["CHALLENGER"]["punkte"])
    ch = ch.reindex(pd.period_range(ch.index[0], max(ch.index[-1], pd.Period("2026-10", "M")), freq="M"))
    for k, v in NACHTRAG_CHALLENGER.items():
        if pd.isna(ch.get(pd.Period(k, "M"))):
            ch[pd.Period(k, "M")] = v
    d["chal"] = tage(0.4 * (100 - niveau_mittel(ch)) + 0.6 * (100 - trend(ch)), "chal", idx)
    cl = I.fred("ICSA").dropna()
    p = ((cl.rolling(4).mean() / cl.rolling(4).mean().shift(8) - 1) * 100).dropna()
    m = p.copy()
    if AUSSCHLUSS:
        m[(m.index >= "2020-01-01") & (m.index < "2022-03-19")] = np.nan   # 11 Wochen Vorlauf der Rechnung
    sd = m.rolling("1826D", min_periods=52).std()
    punkte = 100 - stufen(p, sd)
    punkte.index = punkte.index + pd.Timedelta(days=5)                     # Donnerstag nach Wochenende
    d["claims"] = I.auf_tage(punkte.dropna(), idx)
    d["g1"] = (14 * d["ism_m"] + 26 * d["ism_s"] + 37.5 * d["chal"] + 22.5 * d["claims"]) / 100

    # Gruppe 2: Angebot und Nachfrage
    off, ein = I.fred_monat("JTSJOR"), I.fred_monat("JTSHIR")
    sep, quits = I.fred_monat("JTSTSR"), I.fred_monat("JTSQUR")
    d["ka"] = jolts_kombi(off, ein, idx)
    d["kb"] = jolts_kombi(sep, quits, idx)
    ahe = I.jahresrate(I.fred_monat("CES0500000003"))
    eci = I.fred("ECIALLCIV").dropna()
    eci.index = eci.index.to_period("Q")
    eci = eci.reindex(pd.period_range(eci.index[0], eci.index[-1], freq="Q"))
    eci = (eci / eci.shift(4) - 1) * 100
    d["c_ahe"] = I.gewichtet({n: tabelle_tage(quits, ahe, n, n, "jolts", "job", idx) for n in ZEIT}, ZEIT)
    d["c_eci"] = I.gewichtet({n: tabelle_tage(quits, eci, n, n // 3, "jolts", "eci", idx) for n in (3, 6)},
                             {3: 0.40, 6: 0.325})
    d["kc"] = 0.5 * d["c_ahe"] + 0.5 * d["c_eci"]
    d["g2"] = (d["ka"] + d["kb"] + d["kc"]) / 3

    # Gruppe 3: Beschaeftigungszahlen
    nfp = I.fred_monat("PAYEMS").diff()
    ur = I.fred_monat("UNRATE")
    d["nfp"] = tage(0.4 * niveau_mittel(nfp) + 0.6 * trend(nfp), "job", idx)
    d["urate"] = tage(0.4 * (100 - niveau_mittel(ur)) + 0.6 * (100 - trend(ur)), "job", idx)
    d["g3"] = 0.5 * d["nfp"] + 0.5 * d["urate"]
    d["arbeit"] = 0.37 * d["g1"] + 0.30 * d["g2"] + 0.33 * d["g3"]
    return d, web_quelle


def rechnen():
    basis, tp_stand, web_quelle = I.rechnen()
    am, _ = arbeitsmarkt(basis.index)
    d = pd.concat([basis[["zins", "infl", "dxy"]], am], axis=1)
    d["kombi3"] = (38 * d["zins"] + 22.2 * d["infl"] + 22.2 * d["arbeit"]) / 82.4
    return d, tp_stand, web_quelle


# ---------- Ausgabe ----------
zahl = I.zahl
FARBEN = {"arbeit": "#B23A48", "zins": "#1F4E79", "infl": "#2E8B57", "kombi3": "#7B2D8E"}
NAMEN = {"arbeit": "Arbeitsmarkt-Score (links)", "zins": "Zins-Score (links)", "infl": "Inflations-Score (links)",
         "kombi3": "Zins + Inflation + Arbeitsmarkt (links)"}


def diagramm(d, spalten, titel):
    fig, ax = plt.subplots(figsize=(11.6, 5.4), dpi=200)
    rechts = ax.twinx()
    orange = "#D9730D"
    for k in spalten:
        s = d[k].dropna()
        haupt = k in ("arbeit", "kombi3")
        ax.plot(s.index, s.values, color=FARBEN[k], lw=2.1 if haupt else 1.2, alpha=1 if haupt else 0.75,
                label=NAMEN[k])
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
             ("TOPPADDING", (0, 0), (-1, -1), 1.6), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.6)]
    tag = lambda ts: ts.strftime("%d.%m.%Y")
    ende = d.index[-1]
    letzte = d.iloc[-1]
    gz = d["zins"].dropna()
    kom = d["kombi3"].dropna()

    kor = [["Reihe", "Niveau gegen DXY", "Wochenänderung gegen DXY-Änderung"]]
    for k, n in (("arbeit", "Arbeitsmarkt-Score"), ("zins", "Zins-Score"), ("infl", "Inflations-Score"),
                 ("kombi3", "Alle drei zusammen")):
        a, b = I.korrelation(d, k)
        kor.append([n, zahl(a, 2), zahl(b, 2)])
    kortab = Table(kor, colWidths=[breite * x for x in (0.3, 0.3, 0.4)])
    kortab.setStyle(TableStyle(grund))

    bloecke = [("Vorlaufend (37 %)", "g1", [("ISM Manufacturing Employment", "ism_m", "14 %"),
                                            ("ISM Services Employment", "ism_s", "26 %"),
                                            ("Challenger Job Cuts", "chal", "37,5 %"),
                                            ("Initial Claims", "claims", "22,5 %")]),
               ("Angebot und Nachfrage (30 %)", "g2", [("A: Job Openings und Hires", "ka", "33,3 %"),
                                                       ("B: Separations und Quits", "kb", "33,3 %"),
                                                       ("C: Quits und Löhne (AHE, ECI)", "kc", "33,3 %")]),
               ("Beschäftigungszahlen (33 %)", "g3", [("Nonfarm Payrolls", "nfp", "50 %"),
                                                      ("U-Rate", "urate", "50 %")])]
    zer = [["Gruppe / Parameter", "Anteil in der Gruppe", "Punkte"]]
    stil = list(grund)
    for name, g, ps in bloecke:
        i = len(zer)
        zer.append([name, "", zahl(letzte[g])])
        stil += [("BACKGROUND", (0, i), (-1, i), hell), ("FONTNAME", (0, i), (-1, i), "AB")]
        zer += [["   " + pn, a, zahl(letzte[k])] for pn, k, a in ps]
    zer.append(["Arbeitsmarkt-Score", "100 %", zahl(letzte["arbeit"])])
    stil += [("FONTNAME", (0, len(zer) - 1), (-1, len(zer) - 1), "AB")]
    zertab = Table(zer, colWidths=[breite * x for x in (0.5, 0.25, 0.25)])
    zertab.setStyle(TableStyle(stil))

    kopf = ["Datum", "Arbeit", "Zins", "Infl.", "Kombi", "DXY", "Vorlauf.", "Angebot", "Beschäft."]
    daten = [kopf]
    for ts, r in d.iloc[::-1].head(15).iterrows():
        daten.append([tag(ts), zahl(r["arbeit"]), zahl(r["zins"]), zahl(r["infl"]), zahl(r["kombi3"]), zahl(r["dxy"], 2),
                      zahl(r["g1"]), zahl(r["g2"]), zahl(r["g3"])])
    lt = Table(daten, colWidths=[breite * 0.12] + [breite * 0.88 / 8] * 8, repeatRows=1)
    lt.setStyle(TableStyle(grund + [("FONTNAME", (1, 1), (1, -1), "AB"), ("BACKGROUND", (1, 1), (1, -1), hell)]))

    hoehe = breite * 5.4 / 11.6
    story = [
        Paragraph("Arbeitsmarkt-Score, Zins-Score, Inflations-Score und DXY, 2 Jahre", h1),
        Paragraph(f"{tag(d.index[0])} bis {tag(ende)} · {len(d)} Handelstage · Skala 50 = neutral, höher = USD-stärkend. "
                  f"Arbeitsmarkt-Score zuletzt <b>{zahl(letzte['arbeit'])}</b> ({tag(ende)}), Zins-Score "
                  f"<b>{zahl(gz.iloc[-1])}</b> ({tag(gz.index[-1])}), Inflations-Score <b>{zahl(letzte['infl'])}</b>. "
                  "Datensammlung, keine Handelsempfehlung.", t),
        Image(diagramm(d, ["arbeit", "zins", "infl"], "Score (50 = neutral)"), width=breite, height=hoehe),
        PageBreak(),
        Paragraph("Zinsen, Inflation und Arbeitsmarkt zusammen gegen DXY, 2 Jahre", h1),
        Paragraph("Gewichtung nach den Grundgewichten des USD-Scores: Zinsen 38 %, Inflation 22,2 %, Arbeitsmarkt 22,2 % "
                  "(zusammen 82,4 %), das sind 46,1 / 26,9 / 26,9 %. Wachstum fehlt noch. Der Verlauf läuft bis "
                  f"{tag(kom.index[-1])}, dem letzten Tag mit Zins-Score. Zuletzt: <b>{zahl(kom.iloc[-1])}</b>.", t),
        Image(diagramm(d, ["kombi3"], "Alle drei Bereiche (50 = neutral)"), width=breite, height=hoehe),
        PageBreak(),
        Paragraph("Zusammenhang mit dem DXY (nur beschreibend)", h2),
        kortab, Spacer(1, 4),
        Paragraph("Wochenänderung: jeder fünfte Handelstag, Score-Änderung in Punkten gegen DXY-Änderung in % derselben Woche. "
                  "Werte unter ±0,2 sind bei rund 100 Wochen nicht von Zufall zu unterscheiden. Zwei Jahre sind eine dünne "
                  "Grundlage, nichts davon ist ein Test auf Prognosekraft.", t),
        Paragraph(f"Arbeitsmarkt-Score nach Gruppen, {tag(ende)}", h2), zertab,
        PageBreak(),
        Paragraph("Letzte 15 Tage", h2), lt, Spacer(1, 4),
        Paragraph("Hinweise zur Berechnung", h2),
        Paragraph("Veröffentlichungstermine sind genähert (Arbeitsmarktbericht am 1. Freitag des Folgemonats, JOLTS zu Beginn "
                  "des übernächsten Monats, Challenger am 4. Tag, ECI 30 Tage nach Quartalsende, Claims 5 Tage nach "
                  "Wochenende, ISM am 1. und 3. Werktag). Verspätete Veröffentlichungen durch den Shutdown 2025 sind nicht "
                  "nachgebildet. Die Werte sind der heutige, revidierte Datenstand, nicht der damals veröffentlichte.", t),
        Paragraph("Std der Veränderungen rollierend über 5 Jahre, 2020 und 2021 ausgenommen, mindestens 18 Beobachtungen. "
                  "Am Anfang des Verlaufs ist die Vergleichsbasis dadurch nur rund 2 Jahre lang. Die U-Rate für Oktober 2025 "
                  "fehlt (Shutdown), das 12-Monats-Mittel rechnet dort mit 11 Werten. ISM und Challenger liegen ab Januar 2021 "
                  "vor. Challenger September und Oktober 2026 stammen aus Presseberichten. Richtungen: unverändert, wenn die "
                  "Änderung auf eine Nachkommastelle gerundet null ist.", t),
        Paragraph(f"Zins- und Inflations-Score wie im Inflations-PDF, Term Premium nur bis {tp_stand.strftime('%d.%m.%Y')}. "
                  f"ISM- und Challenger-Daten: {web_quelle} aus dem Makro-Dashboard. Keine Regel ist gegen Kursverläufe getestet.", t),
        Paragraph("Quellen: FRED (PAYEMS, UNRATE, ICSA, JTSJOR, JTSHIR, JTSTSR, JTSQUR, CES0500000003, ECIALLCIV), "
                  "Makro-Dashboard (ISM Employment, Challenger), Yahoo Finance (DX-Y.NYB, inoffiziell).", t),
    ]
    SimpleDocTemplate(ZIEL, pagesize=seite, leftMargin=12 * mm, rightMargin=12 * mm, topMargin=12 * mm,
                      bottomMargin=12 * mm, title="Arbeitsmarkt-Score gegen DXY", author="Trading Brain").build(story)


PARAM = ["ism_m", "ism_s", "chal", "claims", "g1", "ka", "kb", "c_ahe", "c_eci", "kc", "g2", "nfp", "urate", "g3", "arbeit"]

if __name__ == "__main__":
    d, tp_stand, web_quelle = rechnen()
    pdf(d, tp_stand, web_quelle)
    pd.set_option("display.width", 220)
    print(web_quelle, len(d), d.index[0].date(), d.index[-1].date())
    print("MIT Ausschluss, letzter Tag:", d.iloc[-1][PARAM].round(1).to_dict())
    AUSSCHLUSS = False
    alt, _ = arbeitsmarkt(d.index)
    print("OHNE Ausschluss, letzter Tag:", alt.iloc[-1][PARAM].round(1).to_dict())
    print(d[["arbeit", "g1", "g2", "g3", "kombi3"]].describe().round(1))
    print(d[["arbeit", "g1", "g2", "g3"]].iloc[::40].round(1))
    print("NaN je Spalte:", d[PARAM].isna().sum().to_dict())

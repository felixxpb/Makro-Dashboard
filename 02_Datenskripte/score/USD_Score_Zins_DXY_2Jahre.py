# -*- coding: utf-8 -*-
"""Zins-Score gegen DXY, 2 Jahre, als PDF.

Aufruf: python USD_Score_Zins_DXY_2Jahre.py
Baut auf USD_Score_Zins_Verlauf.py auf (gleiche Regeln, Abschnitte 3e und 3f in 05_USD_Score.md).
Unterschied: FedWatch (Nr. 9) fehlt, weil die Futures fuer 2 Jahre nicht abrufbar sind. Gruppe B besteht
daher je zur Haelfte aus Nr. 13 und Nr. 14. Der Dot Plot (Nr. 3) wird je Sitzung mit den Werten des Tages gerechnet.
"""
import csv
import datetime as dt
import io
import os

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

import USD_Score_Zins_Verlauf as u

D = dt.date
ENDE = pd.Timestamp("2026-12-10")  # letzter Tag mit 2J-Rendite
START = pd.Timestamp("2024-12-10")
ZIEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "USD_Score_Zins_DXY_2Jahre.pdf")

# Dot Plot Median je Sitzung (FRED/ALFRED FEDTARMD, Stand der Veroeffentlichung)
SEPS = [(D(2024, 9, 18), {2024: 4.4, 2025: 3.4, 2026: 2.9, 2027: 2.9}),
        (D(2024, 12, 18), {2024: 4.4, 2025: 3.9, 2026: 3.4, 2027: 3.1}),
        (D(2025, 3, 19), {2025: 3.9, 2026: 3.4, 2027: 3.1}),
        (D(2025, 6, 18), {2025: 3.9, 2026: 3.6, 2027: 3.4}),
        (D(2025, 9, 17), {2025: 3.6, 2026: 3.4, 2027: 3.1, 2028: 3.1}),
        (D(2025, 12, 10), {2025: 3.6, 2026: 3.4, 2027: 3.1, 2028: 3.1}),
        (D(2026, 3, 18), {2026: 3.4, 2027: 3.1, 2028: 3.1}),
        (D(2026, 6, 17), {2026: 3.8, 2027: 3.6, 2028: 3.4}),
        (D(2026, 9, 16), {2026: 4.1, 2027: 4.1, 2028: 3.9, 2029: 3.6}),
        (D(2026, 12, 9), {2026: 4.1, 2027: 4.6, 2028: 4.1, 2029: 3.6})]


def seps_ergaenzen():
    """Haengt die neueste Dot-Plot-Projektion automatisch an SEPS an (FRED: FEDTARMD = Median je Jahr,
    FEDTARMDLR = Veroeffentlichungsdatum je Projektion). Nur die jeweils neueste Projektion ist ueber die
    aktuelle FRED-Reihe abrufbar, aeltere Zeilen stehen fest in SEPS. Bei Fehler bleibt SEPS unveraendert."""
    try:
        def lies(reihe):
            zeilen = list(csv.reader(io.StringIO(u.holen(
                f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={reihe}&cosd=2024-01-01"))))[1:]
            return {pd.Timestamp(d): float(v) for d, v in zeilen if v not in ("", ".")}
        datum = max(lies("FEDTARMDLR"))
        median = lies("FEDTARMD")
        neu = datum.date()
        if neu <= SEPS[-1][0]:
            return "keine neue Projektion"
        werte = {k.year: v for k, v in median.items() if k.year >= neu.year}
        if len(werte) < 3:
            return "Projektion unvollstaendig, nicht uebernommen"
        SEPS.append((neu, werte))
        return "neue Projektion %s: %s" % (neu, werte)
    except Exception as e:
        return "Abruf fehlgeschlagen (%s), feste Tabelle bleibt" % e


def dot_plot_neu(tag, mitte):
    sep, werte = [x for x in SEPS if x[0] <= tag][-1]
    y = sep.year
    if sep.month == 12 and tag.year == y:
        jahre, gew = [y, y + 1, y + 2], (0.40, 0.45, 0.15)
    elif sep.month == 12:
        jahre, gew = [y + 1, y + 2, y + 3], (0.65, 0.25, 0.10)
    else:
        jahre, gew = [y, y + 1, y + 2], (0.65, 0.25, 0.10)
    m = round(mitte, 1)
    summe = 0
    for j, g in zip(jahre, gew):
        diff = round(werte[j] - m, 2)
        p = 50 if diff == 0 else (100 if diff > 0 else 0)
        if abs(diff) >= 1.0:
            p = 115 if diff > 0 else -15
        summe += g * p
    return summe


def fred_lang(reihe):
    zeilen = list(csv.reader(io.StringIO(u.holen(
        f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={reihe}&cosd=2019-01-01"))))[1:]
    return pd.Series({pd.Timestamp(d): float(v) for d, v in zeilen if v not in ("", ".")}).sort_index()


def umstellen():
    print("Dot Plot:", seps_ergaenzen())
    u.START_DIAGRAMM = START
    u.OHNE_FEDWATCH_VOR = pd.Timestamp("2100-01-01")  # nie FedWatch
    u.fedwatch = lambda tag, start, zq: (0.0, True)
    u.dot_plot = dot_plot_neu
    u.fred = fred_lang
    orig = u.yahoo
    u.yahoo = lambda symbol, spanne="7y": orig(symbol, "10y" if spanne == "7y" else spanne)
    if (D(2026, 12, 9), 25) not in u.ENTSCHEIDE:
        u.ENTSCHEIDE.append((D(2026, 12, 9), 25))


def rechnen():
    umstellen()
    alle, tp_stand = u.rechnen()
    alle = [z for z in alle if START <= z["tag"] <= ENDE]
    for z in alle:
        c_ohne24 = (0.375 * z["n18"] + 0.275 * z["n19"] + 0.15 * z["n23"]) / 0.80
        z["score_ohne24"] = u.GA * z["a"] + u.GB * z["b"] + u.GC * c_ohne24
    return alle, tp_stand


def statistik(alle):
    df = pd.DataFrame({"score": [z["score"] for z in alle], "ohne24": [z["score_ohne24"] for z in alle],
                       "dxy": [z["dxy"] for z in alle]}, index=[z["tag"] for z in alle])
    ergebnis = {"niveau": df[["score", "ohne24"]].corrwith(df["dxy"]).to_dict()}
    zeilen = []
    for k in (0, 1, 2, 4):  # Verschiebung in Wochen
        r = {"k": k}
        for name in ("score", "ohne24"):
            vor, nach = [], []
            for o in range(5):  # 5 Startpunkte, damit keine Woche ueberlappt und nichts zufaellig bleibt
                sc, dx = df[name].iloc[o::5], df["dxy"].iloc[o::5]
                ds, dd = sc.diff(), dx.pct_change() * 100
                vor.append(ds.corr(dd.shift(-k)))   # Score vorn: Score-Aenderung gegen DXY-Aenderung k Wochen spaeter
                nach.append(dd.corr(ds.shift(-k)))  # DXY vorn: umgekehrt
            r[name + "_vor"], r[name + "_nach"] = float(np.mean(vor)), float(np.mean(nach))
        zeilen.append(r)
    ergebnis["lag"] = zeilen
    ergebnis["df"] = df
    return ergebnis


def diagramm(alle):
    tage = [z["tag"] for z in alle]
    fig, ax = plt.subplots(figsize=(11.6, 5.4), dpi=200)
    rechts = ax.twinx()
    blau, orange = "#1F4E79", "#D9730D"
    ax.plot(tage, [z["score"] for z in alle], color=blau, lw=2.0, label="Zins-Score ohne FedWatch (links)")
    rechts.plot(tage, [z["dxy"] for z in alle], color=orange, lw=1.6, label="DXY Schlusskurs (rechts)")
    ax.axhline(50, color="#888888", lw=0.8, ls=":")
    for d, bp in u.ENTSCHEIDE:
        t = pd.Timestamp(d)
        if tage[0] <= t <= tage[-1]:
            ax.axvline(t, color="#999999", lw=0.8 if bp else 0.5, alpha=0.7 if bp else 0.35)
            if bp:
                ax.annotate(f"{'+' if bp > 0 else '−'}{abs(bp)}", (t, 1.0), xycoords=("data", "axes fraction"),
                            fontsize=8, color="#555555", ha="center", va="bottom")
    ax.set_ylabel("Zins-Score (50 = neutral)", color=blau)
    rechts.set_ylabel("DXY", color=orange)
    ax.xaxis.set_major_locator(mdates.MonthLocator(interval=2))
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%m.%Y"))
    ax.grid(axis="y", alpha=0.25)
    linien = ax.get_lines()[:1] + rechts.get_lines()
    ax.legend(linien, [x.get_label() for x in linien], loc="upper center", bbox_to_anchor=(0.5, -0.07),
              ncol=2, frameon=False, fontsize=9)
    fig.tight_layout()
    puffer = io.BytesIO()
    fig.savefig(puffer, format="png")
    plt.close(fig)
    puffer.seek(0)
    return puffer


def zahl(x, n=1):
    return ("%.*f" % (n, x)).replace(".", ",")


def pdf(alle, tp_stand, st):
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
    tag = lambda x: x["tag"].strftime("%d.%m.%Y")
    df = st["df"]
    s = df["score"]

    lag = [["Verschiebung", "Score vorn (mit Nr. 24)", "Score vorn (ohne Nr. 24)", "DXY vorn (mit Nr. 24)",
            "DXY vorn (ohne Nr. 24)"]]
    for r in st["lag"]:
        lag.append([(f"{r['k']} Woche" if r["k"] == 1 else f"{r['k']} Wochen") if r["k"] else "gleichzeitig", zahl(r["score_vor"], 2), zahl(r["ohne24_vor"], 2),
                    zahl(r["score_nach"], 2), zahl(r["ohne24_nach"], 2)])
    lagtab = Table(lag, colWidths=[breite * x for x in (0.16, 0.21, 0.21, 0.21, 0.21)])
    lagtab.setStyle(TableStyle(grund))

    monat = df.resample("ME").last()
    monat["ds"] = monat["score"].diff()
    monat["dd"] = (monat["dxy"] / monat["dxy"].shift(1) - 1) * 100
    daten = [["Monatsende", "Zins-Score", "Änderung", "DXY", "Änderung %"]]
    for d, r in monat.iterrows():
        daten.append([d.strftime("%m.%Y"), zahl(r["score"]), "" if pd.isna(r["ds"]) else zahl(r["ds"]),
                      zahl(r["dxy"], 2), "" if pd.isna(r["dd"]) else zahl(r["dd"], 1)])
    mon = Table(daten, colWidths=[breite * 0.55 * x for x in (0.22, 0.2, 0.2, 0.2, 0.18)], repeatRows=1)
    mon.setStyle(TableStyle(grund))

    story = [
        Paragraph("Zins-Score und DXY im Vergleich, 2 Jahre", h1),
        Paragraph(f"{alle[0]['tag'].strftime('%d.%m.%Y')} bis {tag(alle[-1])} · {len(alle)} Handelstage · links Punkte "
                  "(50 = neutral, höher = hawkish), rechts DXY. Senkrechte Linien = Fed-Entscheide, Zahl = Schritt in "
                  "Basispunkten, ohne Zahl = unverändert. Datensammlung, keine Handelsempfehlung.", t),
        Image(diagramm(alle), width=breite, height=breite * 5.4 / 11.6),
        PageBreak(),
        Paragraph("Wie stark hängen Score und DXY zusammen?", h2),
        Paragraph(f"Korrelation der Niveaus über {len(alle)} Tage: Score {zahl(st['niveau']['score'], 2)}, Score ohne "
                  f"Nr. 24 {zahl(st['niveau']['ohne24'], 2)}. Der Score lag im Schnitt bei {zahl(s.mean())} "
                  f"(Spanne {zahl(s.min())} bis {zahl(s.max())}), der DXY zwischen {zahl(df['dxy'].min(), 1)} und "
                  f"{zahl(df['dxy'].max(), 1)}.", t),
        Paragraph("Vorlauf: Korrelation der Wochenänderungen (Score in Punkten, DXY in %), nicht überlappend, gemittelt über 5 "
                  "Startpunkte (je etwa 100 Wochen). „Score vorn“ = Score-Änderung einer Woche gegen DXY-Änderung die "
                  "angegebene Zahl Wochen später. „DXY vorn“ umgekehrt. Werte nahe 0 = kein Zusammenhang, nahe 1 = gleiche "
                  "Richtung, nahe −1 = entgegengesetzt. Bei etwa 100 Wochen sind Werte unter ±0,2 von Zufall nicht zu "
                  "unterscheiden.", t),
        lagtab, Spacer(1, 6),
        Paragraph("Grenzen: Zwei Jahre "
                  "mit wenigen Fed-Schritten sind eine dünne Grundlage. „Ohne Nr. 24“ rechnet den DXY-Teil aus dem Score "
                  "heraus (Gruppe C auf die übrigen Parameter verteilt).", t),
        Paragraph("Hinweise zur Berechnung", h2),
        Paragraph("FedWatch (Nr. 9) fehlt: Die Futures sind für 2 Jahre nicht abrufbar. Gruppe B besteht je zur Hälfte aus "
                  "Nr. 13 (2J-Veränderung) und Nr. 14 (2J minus Leitzins). Ab September 2026 lag der Score mit FedWatch im "
                  "Schnitt etwa 5 Punkte höher (siehe Zins-Score-PDF).", t),
        Paragraph(f"Term Premium (Nr. 23) liegt nur bis {tp_stand.strftime('%d.%m.%Y')} vor, danach letzter Stand. "
                  "Der Dot Plot ist je Sitzung mit den damaligen Werten gerechnet, die Dezember-Runde mit 40 / 45 / 15 %, "
                  "Januar bis März mit 65 / 25 / 10 % auf den folgenden Jahren. Alle Regeln und Gewichte sind nicht gegen "
                  "Kursverläufe getestet.", t),
        Paragraph("Quellen: FRED und ALFRED (DGS2, DFII10, T10YIE, THREEFYTP10, Leitzinsspanne, Dot Plot), Yahoo Finance "
                  "(DXY, ZB, inoffiziell), federalreserve.gov (Sitzungen).", t),
        PageBreak(),
        Paragraph("Monatsübersicht", h2), mon,
    ]
    SimpleDocTemplate(ZIEL, pagesize=seite, leftMargin=12 * mm, rightMargin=12 * mm, topMargin=12 * mm,
                      bottomMargin=12 * mm, title="Zins-Score gegen DXY", author="Trading Brain").build(story)


if __name__ == "__main__":
    alle, tp_stand = rechnen()
    st = statistik(alle)
    pdf(alle, tp_stand, st)
    print(len(alle), alle[0]["tag"].date(), alle[-1]["tag"].date())
    print("Niveau", st["niveau"])
    for r in st["lag"]:
        print(r)
    s = st["df"]["score"]
    print("score min/max/mean", s.min(), s.max(), s.mean())
    for z in alle[:3] + alle[-3:]:
        print(z["tag"].date(), {k: round(z[k], 1) for k in ("score", "a", "b", "c", "n12", "n3", "n13", "n14", "n18", "n19", "n23", "n24", "dxy")})

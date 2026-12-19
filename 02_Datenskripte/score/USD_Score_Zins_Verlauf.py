# -*- coding: utf-8 -*-
"""Zins-Score taeglich fuer die letzten 3 Monate, Ausgabe als PDF.

Aufruf: python USD_Score_Zins_Verlauf.py
Regeln: 05_USD_Score.md, Abschnitte 3e und 3f.
Quellen: FRED, Yahoo Finance (inoffiziell), Sitzungstermine federalreserve.gov (fest eingetragen).
"""
import calendar
import csv
import datetime as dt
import io
import json
import math
import os
import time
import urllib.error
import urllib.parse
import urllib.request

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

START = pd.Timestamp("2026-09-07")          # Beginn der Tagestabelle
START_DIAGRAMM = pd.Timestamp("2026-06-04")  # Beginn des Vergleichsdiagramms (6 Monate)
OHNE_FEDWATCH_VOR = pd.Timestamp("2026-09-08")  # davor keine passenden Futures mehr abrufbar
ZIEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "USD_Score_Zins_Verlauf.pdf")
D = dt.date

# Zinsentscheide (Entscheidungstag, Schritt in Basispunkten)
ENTSCHEIDE = [(D(2024, 9, 18), -50), (D(2024, 11, 7), -25), (D(2024, 12, 18), -25), (D(2025, 1, 29), 0),
              (D(2025, 3, 19), 0), (D(2025, 5, 7), 0), (D(2025, 6, 18), 0), (D(2025, 7, 30), 0),
              (D(2025, 9, 17), -25), (D(2025, 10, 29), -25), (D(2025, 12, 10), -25), (D(2026, 1, 28), 0),
              (D(2026, 3, 18), 0), (D(2026, 4, 29), 0), (D(2026, 6, 17), 0), (D(2026, 7, 29), 0),
              (D(2026, 9, 16), 25), (D(2026, 10, 28), 0), (D(2026, 12, 9), 25)]
# Dot Plot Median: (gueltig ab, [laufendes Jahr, +1, +2]), FRED/ALFRED FEDTARMD
DOTS = [(D(2026, 3, 18), [3.4, 3.1, 3.1]), (D(2026, 6, 17), [3.8, 3.6, 3.4]), (D(2026, 9, 16), [4.1, 4.1, 3.9]),
         (D(2026, 12, 9), [4.1, 4.6, 4.1])]


def laden(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"} if "yahoo" in url else {})
    for versuch in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or versuch == 2:
                raise
            time.sleep(20)


def holen(url):
    # Der GitHub-Server bekommt von fredgraph.csv oft "403 Forbidden". Ist ein FRED-Schluessel gesetzt,
    # kommen dieselben Daten deshalb ueber die offizielle Schnittstelle, in dasselbe CSV-Format gebracht.
    schluessel = os.environ.get("FRED_API_KEY", "").strip()
    if not (schluessel and url.startswith("https://fred.stlouisfed.org/graph/fredgraph.csv")):
        return laden(url)
    q = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
    p = {"series_id": q["id"][0], "api_key": schluessel, "file_type": "json"}
    if "cosd" in q:
        p["observation_start"] = q["cosd"][0]
    daten = json.loads(laden("https://api.stlouisfed.org/fred/series/observations?" + urllib.parse.urlencode(p)))
    return f"observation_date,{q['id'][0]}\n" + "".join(f"{o['date']},{o['value']}\n" for o in daten["observations"])


def fred(reihe):
    zeilen = list(csv.reader(io.StringIO(holen(
        f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={reihe}&cosd=2021-01-01"))))[1:]
    return pd.Series({pd.Timestamp(d): float(v) for d, v in zeilen if v not in ("", ".")}).sort_index()


def yahoo(symbol, spanne="7y"):
    r = json.loads(holen(f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range={spanne}&interval=1d"))
    r = r["chart"]["result"][0]
    tage = pd.to_datetime(r["timestamp"], unit="s", utc=True).tz_convert("America/New_York").date
    s = pd.Series(r["indicators"]["quote"][0]["close"], index=pd.to_datetime(tage)).dropna()
    return s[~s.index.duplicated(keep="last")].sort_index()


# ---------- Punkte ----------
def stufe(x, sd):
    a = abs(round(x, 6)) / sd
    return 3 if a >= 2 else 2 if a >= 1 else 1 if a >= 0.5 else 0


def veraenderung(s, n, tag, prozent=False):
    c = (s / s.shift(n) - 1) * 100 if prozent else (s - s.shift(n)).round(4)
    c = c[(c.index <= tag) & (c.index >= tag - pd.DateOffset(years=5))].dropna()
    return c.iloc[-1], c.std()


ZEIT = {3: 0.15, 8: 0.25, 14: 0.30, 20: 0.30}


def richtung_stufen(s, tag, umgekehrt=False):
    summe = 0
    for n, g in ZEIT.items():
        x, sd = veraenderung(s, n, tag)
        auf = [0, 15, 35, 65][stufe(x, sd)] * (1 if x > 0 else -1)
        summe += g * (50 - auf if umgekehrt else 50 + auf)
    return summe


def zb_dxy_stufen(zb, dxy, tag):
    summe = 0
    for n, g in ZEIT.items():
        xd, sdd = veraenderung(dxy, n, tag, True)
        xz, sdz = veraenderung(zb, n, tag, True)
        m = min(stufe(xd, sdd), stufe(xz, sdz))
        if m == 0:
            p = 50
        elif xd > 0 and xz < 0:
            p = [65, 85, 115][m - 1]
        elif xd > 0:
            p = [57.5, 67.5, 82.5][m - 1]
        else:
            p = [35, 15, -15][m - 1]
        summe += g * p
    return summe


def abstand_punkte_stufen(x):
    a = abs(round(x, 4))
    auf = 65 if a >= 1 else 35 if a >= 0.5 else 15 if a >= 0.25 else 0
    return 50 + auf * (1 if x > 0 else -1)


# ---------- Gleitende Bewertung (Felix, 2026-12-14, ersetzt die Stufen) ----------
# Punkte = 50 + 65 x clip(Veraenderung / 2 Std, -1, 1); Rueckgaenge symmetrisch (bei -2 Std = -15 Punkte).
def clip(x, lo=-1.0, hi=1.0):
    return max(lo, min(hi, x))


def richtung(s, tag, umgekehrt=False):
    summe = 0
    for n, g in ZEIT.items():
        x, sd = veraenderung(s, n, tag)
        auf = 65 * clip(x / (2 * sd))
        summe += g * (50 - auf if umgekehrt else 50 + auf)
    return summe


def zb_dxy(zb, dxy, tag):
    """Schwaechere der beiden Bewegungen bestimmt den Anteil an 2 Std; Hoechstwert je Kombination."""
    summe = 0
    for n, g in ZEIT.items():
        xd, sdd = veraenderung(dxy, n, tag, True)
        xz, sdz = veraenderung(zb, n, tag, True)
        anteil = min(abs(xd) / (2 * sdd), abs(xz) / (2 * sdz), 1.0)
        if xd > 0 and xz < 0:
            p = 50 + 65 * anteil          # USD-Staerke durch Renditen (Hoechstwert 115)
        elif xd > 0:
            p = 50 + 32.5 * anteil        # Risk Off (Hoechstwert 82,5)
        else:
            p = 50 - 65 * anteil          # USD-Schwaeche (bis -15)
        summe += g * p
    return summe


def abstand_punkte(x):
    """Nr. 14: gleitend zwischen 0 und +-1,00 Prozentpunkte (115 bzw. -15 Punkte)."""
    return 50 + 65 * clip(x / 1.0)


def leitzins_richtung(tag):
    """Regel Nr. 1+2: Folge der Entscheide bis einschliesslich tag."""
    score, letzter, holds = 50.0, 0, 0
    for datum, bp in ENTSCHEIDE:
        if datum > tag:
            break
        if bp == 0:
            holds += 1
            if holds <= 2 and letzter:
                score += (-1 if letzter > 0 else 1) * (12.5 if holds == 1 else 5)
            continue
        richt = 1 if bp > 0 else -1
        if abs(bp) >= 50:
            score = 100 if richt > 0 else 0
        elif letzter == richt:
            score = (100 if richt > 0 else 0) if holds == 0 else (95 if richt > 0 else 5)
        elif letzter == -richt:
            if holds == 0:
                score = 82.5 if richt > 0 else 17.5
            else:
                score = 77.5 if richt > 0 else 22.5
        letzter, holds = richt, 0
    return score


def dot_plot(tag, mitte):
    werte = [w for ab, w in DOTS if ab <= tag][-1]
    m = round(mitte, 1)
    summe = 0
    for w, g in zip(werte, (0.65, 0.25, 0.10)):
        diff = round(w - m, 2)
        p = 50 if diff == 0 else (100 if diff > 0 else 0)
        if abs(diff) >= 1.0:
            p = 115 if diff > 0 else -15
        summe += g * p
    return summe


def sitzung_punkte(verteilung):
    hoch = sum(p for k, p in verteilung.items() if k > 0)
    gleich = verteilung.get(0, 0)
    hoch2 = sum(p for k, p in verteilung.items() if k >= 2)
    tief2 = sum(p for k, p in verteilung.items() if k <= -2)
    if gleich >= 0.8:
        return 50
    wert = 100 * hoch + 50 * gleich
    if hoch2 > 0.25:
        wert += 30 * hoch2
    if tief2 > 0.25:
        wert -= 30 * tief2
    return wert


def fedwatch(tag, start, zq):
    """Punkte Nr. 9 und Kennzeichen, ob nur 2 statt 3 Sitzungen berechenbar sind."""
    z, f, g, h = (zq[k][:tag].iloc[-1] for k in ("Z26", "F27", "G27", "H27"))
    z, f, g, h = 100 - z, 100 - f, 100 - g, 100 - h
    nach_dez = (f * 31 - g * 4) / 27          # Zins zwischen Dezember- und Januar-Sitzung
    nach_okt = (z * 31 - nach_dez * 22) / 9   # Zins zwischen Oktober- und Dezember-Sitzung
    eingeschraenkt = False
    if tag.date() >= D(2026, 12, 9):
        k = 100 - zq["K27"][:tag].iloc[-1]    # Mai-Kontrakt = Zins nach der April-Sitzung
        maerz = (h * 31 - g * 17) / 14
        enden, gewichte = [g, maerz, k], [0.45, 0.35, 0.20]    # Januar, Maerz, April
    elif tag.date() >= D(2026, 10, 28):
        dez = (z * 31 - start * 9) / 22
        maerz = (h * 31 - g * 17) / 14
        enden, gewichte = [dez, g, maerz], [0.45, 0.35, 0.20]
    elif tag.date() >= D(2026, 9, 16):
        enden, gewichte = [nach_okt, nach_dez, g], [0.45, 0.35, 0.20]
    else:
        enden, gewichte, eingeschraenkt = [nach_okt, nach_dez], [0.35 / 0.55, 0.20 / 0.55], True
    verteilung, vorher, summe = {0: 1.0}, start, 0
    for ende, gew in zip(enden, gewichte):
        schritte = (ende - vorher) / 0.25
        ganz = math.floor(schritte)
        rest = schritte - ganz
        neu = {}
        for k, p in verteilung.items():
            neu[k + ganz] = neu.get(k + ganz, 0) + p * (1 - rest)
            neu[k + ganz + 1] = neu.get(k + ganz + 1, 0) + p * rest
        verteilung, vorher = neu, ende
        summe += gew * sitzung_punkte(verteilung)
    return summe, eingeschraenkt


GA, GB, GC = 0.33, 0.35, 0.32


def rechnen():
    r = {n: fred(n) for n in ("DGS2", "DFII10", "T10YIE", "THREEFYTP10", "DFEDTARU", "DFEDTARL", "EFFR")}
    zb, dxy = yahoo("ZB=F"), yahoo("DX-Y.NYB")
    paar = pd.concat({"zb": zb, "dxy": dxy}, axis=1, sort=True).dropna()
    zq = {k: yahoo(f"ZQ{k}.CBT", "1y") for k in ("Z26", "F27", "G27", "H27", "K27")}
    zeilen = []
    for tag in r["DGS2"][START_DIAGRAMM:].index:
        entschieden = [d for d, _ in ENTSCHEIDE if d == tag.date()]
        # am Entscheidungstag gilt schon der neue Zins (FRED fuehrt ihn erst am Folgetag)
        zins_tag = tag + pd.Timedelta(days=1) if entschieden else tag
        mitte = (r["DFEDTARU"][:zins_tag].iloc[-1] + r["DFEDTARL"][:zins_tag].iloc[-1]) / 2
        effr = r["EFFR"][:zins_tag].iloc[-1]
        p = {
            "n12": leitzins_richtung(tag.date()),
            "n3": dot_plot(tag.date(), mitte),
            "n13": richtung(r["DGS2"], tag),
            "n14": abstand_punkte(r["DGS2"][tag] - mitte),
            "n18": richtung(r["DFII10"], tag),
            "n19": richtung(r["T10YIE"], tag),
            "n23": richtung(r["THREEFYTP10"], tag, umgekehrt=True),
            "n24": zb_dxy(paar["zb"], paar["dxy"], tag),
        }
        p["n9"], eingeschraenkt = fedwatch(tag, effr, zq)
        a = 0.65 * p["n12"] + 0.35 * p["n3"]
        b = 0.60 * p["n9"] + 0.20 * p["n13"] + 0.20 * p["n14"]
        b_proxy = b
        if tag < OHNE_FEDWATCH_VOR:
            b = 0.50 * p["n13"] + 0.50 * p["n14"]
        c = 0.375 * p["n18"] + 0.275 * p["n19"] + 0.15 * p["n23"] + 0.20 * p["n24"]
        zeilen.append(dict(tag=tag, score=GA * a + GB * b + GC * c, proxy=GA * a + GB * b_proxy + GC * c,
                           ohne9=GA * a + GB * (0.5 * p["n13"] + 0.5 * p["n14"]) + GC * c, dxy=dxy[:tag].iloc[-1], a=a, b=b, c=c, nur2=eingeschraenkt,
                           tp_alt=r["THREEFYTP10"][:tag].index[-1] < tag, **p))
    return zeilen, r["THREEFYTP10"].index[-1]


# ---------- PDF ----------
def zahl(x, n=1):
    return ("%.*f" % (n, x)).replace(".", ",")


def diagramm(alle):
    tage = [z["tag"] for z in alle]
    fig, ax = plt.subplots(figsize=(10.5, 5.6), dpi=200)
    rechts = ax.twinx()
    blau, orange = "#1F4E79", "#D9730D"
    alt = [z for z in alle if z["tag"] <= OHNE_FEDWATCH_VOR]
    alt[-1] = dict(alt[-1], score=next(z["score"] for z in alle if z["tag"] == alt[-1]["tag"]))
    neu = [z for z in alle if z["tag"] >= OHNE_FEDWATCH_VOR]
    ax.plot([z["tag"] for z in alt], [z["score"] for z in alt], color=blau, lw=1.8, ls=(0, (4, 2)),
            label="Zins-Score ohne FedWatch (links)")
    ax.plot([z["tag"] for z in neu], [z["score"] for z in neu], color=blau, lw=2.2, label="Zins-Score (links)")
    rechts.plot(tage, [z["dxy"] for z in alle], color=orange, lw=1.6, label="DXY Schlusskurs (rechts)")
    ax.axhline(50, color="#888888", lw=0.8, ls=":")
    for d, bp in ENTSCHEIDE:
        t = pd.Timestamp(d)
        if t >= tage[0]:
            ax.axvline(t, color="#999999", lw=0.8, alpha=0.6)
            ax.annotate(f"Fed {'+' + str(bp) if bp else 'Hold'}", (t, 1.0), xycoords=("data", "axes fraction"),
                        fontsize=7.5, color="#555555", ha="center", va="bottom")
    ax.set_ylabel("Zins-Score (50 = neutral)", color=blau)
    rechts.set_ylabel("DXY", color=orange)
    ax.xaxis.set_major_locator(mdates.MonthLocator())
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%m.%Y"))
    ax.grid(axis="y", alpha=0.25)
    linien = ax.get_lines()[:2] + rechts.get_lines()
    ax.legend(linien, [x.get_label() for x in linien], loc="upper center", bbox_to_anchor=(0.5, -0.08),
              ncol=3, frameon=False, fontsize=8.5)
    puffer = io.BytesIO()
    fig.tight_layout()
    fig.savefig(puffer, format="png")
    plt.close(fig)
    puffer.seek(0)
    return puffer


def pdf(alle, tp_stand):
    zeilen = [z for z in alle if z["tag"] >= START]
    pdfmetrics.registerFont(TTFont("A", "C:/Windows/Fonts/arial.ttf"))
    pdfmetrics.registerFont(TTFont("AB", "C:/Windows/Fonts/arialbd.ttf"))
    pdfmetrics.registerFontFamily("A", normal="A", bold="AB", italic="A", boldItalic="AB")
    blau, hell, linie = colors.HexColor("#1F4E79"), colors.HexColor("#E8EEF5"), colors.HexColor("#C4CAD1")
    h1 = ParagraphStyle("H1", fontName="AB", fontSize=16, leading=20, textColor=blau, spaceAfter=5)
    h2 = ParagraphStyle("H2", fontName="AB", fontSize=11, leading=14, textColor=blau, spaceBefore=10, spaceAfter=5)
    t = ParagraphStyle("T", fontName="A", fontSize=8.8, leading=12, spaceAfter=4)
    breite = A4[0] - 24 * mm
    grund = [("FONTNAME", (0, 0), (-1, -1), "A"), ("GRID", (0, 0), (-1, -1), 0.4, linie),
             ("BACKGROUND", (0, 0), (-1, 0), blau), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
             ("FONTNAME", (0, 0), (-1, 0), "AB"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]

    gruppen = [("A · Leitzins und Fed", 33, [("1+2", "Richtung des Leitzinses", 65), ("3", "Dot Plot (Median)", 35)]),
               ("B · Zinserwartungen", 35, [("9", "FedWatch aus Futures", 60), ("13", "2J-Rendite (Veränderung)", 20),
                                            ("14", "2J minus Leitzins (Niveau)", 20)]),
               ("C · Anleihen und Renditen", 32, [("18", "Realrendite 10J", 37.5), ("19", "Breakeven 10J", 27.5),
                                                  ("23", "Term Premium", 15), ("24", "ZB1! mit DXY", 20)])]
    daten = [["Nr.", "Parameter", "in der Gruppe", "am Zins-Score", "am USD-Score"]]
    stil = grund + [("FONTSIZE", (0, 0), (-1, -1), 9), ("ALIGN", (2, 0), (-1, -1), "RIGHT")]
    for name, g, params in gruppen:
        assert sum(a for _, _, a in params) == 100
        i = len(daten)
        daten.append([name, "", "100 %", f"{g} %", zahl(38 * g / 100) + " %"])
        stil += [("SPAN", (0, i), (1, i)), ("BACKGROUND", (0, i), (-1, i), hell), ("FONTNAME", (0, i), (-1, i), "AB")]
        for nr, text, a in params:
            daten.append([nr, text, f"{a:g} %".replace(".", ","), zahl(g * a / 100) + " %", zahl(38 * g * a / 10000) + " %"])
    gew = Table(daten, colWidths=[breite * x for x in (0.08, 0.41, 0.17, 0.17, 0.17)])
    gew.setStyle(TableStyle(stil))

    kopf = ["Datum", "Zins-\nScore", "A", "B", "C", "1+2", "3", "9", "13", "14", "18", "19", "23", "24"]
    daten = [kopf]
    stil = grund + [("FONTSIZE", (0, 0), (-1, -1), 7.6), ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
                    ("TOPPADDING", (0, 0), (-1, -1), 1.6), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.2),
                    ("FONTNAME", (1, 1), (1, -1), "AB"), ("BACKGROUND", (1, 1), (1, -1), hell)]
    for z in reversed(zeilen):
        daten.append([z["tag"].strftime("%d.%m.%Y"), zahl(z["score"]), zahl(z["a"]), zahl(z["b"]), zahl(z["c"]),
                      zahl(z["n12"]), zahl(z["n3"]), zahl(z["n9"]) + ("*" if z["nur2"] else ""), zahl(z["n13"]),
                      zahl(z["n14"], 0), zahl(z["n18"]), zahl(z["n19"]), zahl(z["n23"]) + ("°" if z["tp_alt"] else ""),
                      zahl(z["n24"])])
    verlauf = Table(daten, colWidths=[breite * 0.12] + [breite * 0.88 / 13] * 13, repeatRows=1)
    verlauf.setStyle(TableStyle(stil))

    s = [x["score"] for x in zeilen]
    neu = zeilen[-1]
    hoch = max(zeilen, key=lambda x: x["score"])
    tief = min(zeilen, key=lambda x: x["score"])
    tag = lambda x: x["tag"].strftime("%d.%m.%Y")
    story = [
        Paragraph("Zins-Score USD: Gewichtung und Tagesverlauf", h1),
        Paragraph(f"Zeitraum {tag(zeilen[0])} bis {tag(neu)} · {len(zeilen)} Handelstage · Skala: 50 = neutral, "
                  "höher = hawkish. Datensammlung, keine Handelsempfehlung.", t),
        Paragraph("1 · Neue Gewichtung", h2), gew,
        Paragraph("2 · Überblick", h2),
        Paragraph(f"Letzter Wert ({tag(neu)}): <b>{zahl(neu['score'])}</b> (A {zahl(neu['a'])} · B {zahl(neu['b'])} · "
                  f"C {zahl(neu['c'])}). Höchster Wert {zahl(hoch['score'])} am {tag(hoch)}, niedrigster "
                  f"{zahl(tief['score'])} am {tag(tief)}, Durchschnitt {zahl(sum(s) / len(s))}.", t),
        Paragraph("3 · Hinweise zur Berechnung", h2),
        Paragraph("Gleitende Bewertung (ab 14.12.2026, ersetzt die Stufen): Bei Nr. 13, 18, 19, 23 und 24 gilt Punkte = 50 + 65 x "
                  "Veränderung / 2 Standardabweichungen, begrenzt auf -15 bis 115; Rückgänge symmetrisch. Nr. 14 gleitend zwischen 0 und "
                  "±1,00 Prozentpunkte. Nr. 1+2, 3 und 9 unverändert. Die frühere Fassung mit Stufen liegt in "
                  "USD_Score_Zins_Verlauf_Stufen_alt.pdf. Ab dem 09.12.2026 gelten Zinserhöhung (+25 Bp) und neuer Dot Plot; "
                  "FedWatch rechnet ab dann mit Januar, März und April (Kontrakte G27, H27, K27).", t),
        Paragraph("* Vor dem 16.09. sind nur die Sitzungen Oktober und Dezember berechenbar (Futures September bis "
                  "November sind bei Yahoo gelöscht). Gewichte 35 : 20 auf 100 % hochgerechnet.", t),
        Paragraph("Vom 16.09. bis 27.10. ist die Oktober-Sitzung rückwärts aus den späteren Futures abgeleitet. "
                  "Kleine Kursfehler wirken dort etwa dreifach.", t),
        Paragraph(f"° Term Premium liegt nur bis {tp_stand.strftime('%d.%m.%Y')} vor, danach letzter Stand. "
                  "Rückwirkend ist jeder Tag mit dem Wert dieses Tages gerechnet; live wäre er etwa eine Woche "
                  "später bekannt gewesen.", t),
        Paragraph("Quellen: FRED (DGS2, DFII10, T10YIE, THREEFYTP10, Leitzinsspanne, EFFR, Dot Plot), Yahoo Finance "
                  "(DXY, ZB, Fed-Funds-Futures; inoffiziell), federalreserve.gov (Sitzungen). Die Regeln und Gewichte "
                  "sind nicht gegen Kursverläufe getestet. FedWatch ist eine Näherung an das CME-Tool.", t),
        PageBreak(),
        Paragraph("4 · Zins-Score je Tag (neueste oben)", h2),
        Paragraph("A, B, C = Gruppenwerte. Die Spalten rechts zeigen die Punkte je Parameter-Nummer.", t),
        verlauf,
        PageBreak(),
        Paragraph("5 · Zins-Score und DXY, 6 Monate", h2),
        Paragraph(f"{alle[0]['tag'].strftime('%d.%m.%Y')} bis {tag(neu)}. Zwei verschiedene Skalen: links Punkte, "
                  "rechts DXY. Senkrechte Linien = Fed-Entscheide.", t),
        Image(diagramm(alle), width=breite, height=breite * 5.6 / 10.5),
        Spacer(1, 8),
        Paragraph("Gestrichelt (vor dem 08.09.): FedWatch (Nr. 9) fehlt, weil die alten Futures nicht mehr abrufbar "
                  "sind. Gruppe B besteht dort je zur Hälfte aus Nr. 13 und 14. Der Übergang am 08.09. ist deshalb "
                  "nicht direkt vergleichbar.", t),
        Paragraph("Der DXY fließt über Nr. 24 (6,4 % des Zins-Scores) selbst in den Score ein. Ein Gleichlauf ist "
                  "daher zum Teil eingebaut. Das Diagramm ist kein Test auf Vorlauf oder Prognosekraft.", t),
    ]
    SimpleDocTemplate(ZIEL, pagesize=A4, leftMargin=12 * mm, rightMargin=12 * mm, topMargin=12 * mm,
                      bottomMargin=12 * mm, title="Zins-Score Verlauf", author="Trading Brain").build(story)


if __name__ == "__main__":
    zeilen, tp_stand = rechnen()
    pdf(zeilen, tp_stand)
    for z in zeilen[::5] + zeilen[-1:]:
        print(z["tag"].date(), " ".join(f"{k}={z[k]:.1f}" for k in ("score", "proxy", "ohne9", "dxy")))
    alt = [z for z in zeilen if z["tag"] < OHNE_FEDWATCH_VOR]
    ueber = [z for z in zeilen if z["tag"] >= pd.Timestamp("2026-09-16")]
    print("Ersatz minus ohne9 vor 08.09.:", min(z["proxy"] - z["score"] for z in alt), max(z["proxy"] - z["score"] for z in alt))
    d = [z["score"] - z["ohne9"] for z in ueber]
    print("voll minus ohne9 ab 16.09.:", sum(d) / len(d), min(d), max(d))

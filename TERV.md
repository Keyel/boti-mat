# Boti-Mat – Matematika felvételi fejlődéskövető (Terv)

## 1. Cél
Egy nagyon egyszerű, gyorsan kezelhető alkalmazás a 2004-től kezdődő matematika felvételi feladatsorok eredményeinek rögzítéséhez (általában évi 2, néha 3 feladatsor) és a fejlődési trendek ábrázolásához.

## 2. Véglegesített döntések
- **Technológia:** Tiszta HTML + CSS + JavaScript, külső könyvtár és build lépés nélkül (saját SVG grafikonokkal) – offline is azonnal működik.
- **Pontszám:** Mindig `50` pont a maximum.
- **Részletesség:** Csak az összpontszám kötelező (opcionálisan rövid megjegyzés és dátum).
- **Adattárolás:**
  - Azonnali automatikus mentés a böngészőben (`localStorage`).
  - Egyszerű **fájlba mentés / betöltés** (`boti-mat-adatok.json`) – gép-újratelepítés után is minden megmarad.
  - Böngésző támogatás esetén (Chrome/Edge, `localhost` vagy `https://` alatt) közvetlen **automatikus fájlszinkron** (File System Access API).
  - **CSV export** Excelhez (pontosvesszővel elválasztva, UTF-8 BOM-mal).
- **Git beállítások:**
  - Helyi repó (`D:\Projects\boti-mat`, `main` branch)
  - Commit szerző e-mail: `keyel74@gmail.com` (csak erre a repóra beállítva, a globális config érintése nélkül)
  - Várható GitHub remote: `https://github.com/Keyel/boti-mat.git`

## 3. Adatmodell
```json
{
  "version": 1,
  "settings": {
    "targetScore": 35,
    "movingWindow": 5,
    "showMA": true,
    "showTrend": true,
    "showTarget": true
  },
  "entries": [
    {
      "id": "egyedi-id",
      "ev": 2004,
      "feladatsor": 1,
      "datum": "2026-10-15",
      "pont": 34,
      "megjegyzes": ""
    }
  ]
}
```

## 4. Fő funkciók
- **Összefoglaló kártyák:** megoldott feladatsorok száma, átlag (pont és %), trendmutató (utolsó 5 vs. első 5 átlag), legjobb eredmény.
- **Gyors bevitel papírról:** mentés után az `Év` / `Feladatsor` automatikusan léptetődik (`2004/1 → 2004/2 → 2005/1`), a kurzor pedig visszaugrik a `Pont` mezőre.
- **Fejlődés grafikon:** megoldási dátum/sorrend szerinti görbe, állítható mozgóátlag (`3` / `5` / `7`), lineáris trendvonal (meredekséggel), állítható célvonal.
- **Évek szerint grafikon:** 2004-től évenként csoportosított oszlopdiagram (1., 2., 3. feladatsor).
- **Táblázat:** rendezés, keresés, gyors szerkesztés és törlés, duplikáció-figyelés.
- **Biztonság:** figyelmeztető jelvény, ha van fájlba még nem mentett változás.

## 5. Fájlszerkezet
```text
D:\Projects\boti-mat\
├── TERV.md
├── README.md
├── .gitignore
├── index.html
├── style.css
└── app.js
```

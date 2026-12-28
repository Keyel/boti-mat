# Boti-Mat – Matematika felvételi fejlődéskövető

Egyszerű, telepítés nélküli webalkalmazás a 2004-től kezdődő matematika felvételi feladatsorok eredményeinek rögzítéséhez (max. 50 pont) és a fejlődés ábrázolásához.

## Használat
1. Nyisd meg a `index.html` fájlt dupla kattintással bármelyik böngészőben.
2. Írd be a feladatsor évét, sorszámát (1 / 2 / 3), a pontszámot (0–50) és a dátumot, majd nyomd meg a **Hozzáadás** gombot (vagy `Enter`-t).
   - A következő feladatsor (`2004/1 → 2004/2 → 2005/1`) automatikusan előkészítődik, a kurzor pedig visszaugrik a pontszám mezőre, így papírról gyorsan bevihetők az eredmények.
3. A **Fejlődés (sorrend szerint)** grafikonon látható az időbeli javulás, a mozgóátlag, a lineáris trendvonal és az állítható célvonal.
4. Az **Évek szerint (2004+)** fülön évjáratonként összehasonlíthatók az eredmények.

## Mentés fájlba (gép-újratelepítés esetére)
- Az alkalmazás azonnal elmenti az adatokat a böngészőben (`localStorage`).
- A **Mentés fájlba** gombbal egy `boti-mat-adatok.json` fájlba mentheted az összes adatot (ezt érdemes pl. OneDrive/Google Drive/pendrive-ra vagy ebbe a mappába eltenni).
- A **Betöltés fájlból** gombbal bármikor visszatölthető.
- **CSV export (Excel):** pontosvesszővel elválasztott, ékezetbarát export.
- Ha a projektet **GitHub Pages**-en vagy helyi szerveren (`http://localhost`) nyitod meg Chrome/Edge-ben, megjelenik a **Fájl összekötése** gomb is, amivel minden mentés automatikusan ugyanabba a helyi JSON fájlba íródik.

## Megjegyzés a `boti-mat-adatok.json` fájlról és Gitről
Ha a GitHub repó **nyilvános** (public), a `.gitignore` alapértelmezés szerint kizárja a `*adatok*.json` és `*.csv` fájlokat, hogy ne kerüljenek ki nyilvánosan az adatok. Ha **privát** repót használsz és Gitben is menteni akarod az adatfájlt, töröld ki a megfelelő sort a `.gitignore`-ból.

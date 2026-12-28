# Boti-Mat – Matematika felvételi fejlődéskövető

Egyszerű, telepítés nélküli webalkalmazás a 2004-től kezdődő matematika felvételi feladatsorok eredményeinek rögzítéséhez (max. 50 pont) és a fejlődés ábrázolásához.

## Használat
1. Nyisd meg az `index.html` fájlt dupla kattintással bármelyik böngészőben, `http://localhost:8000` címről, vagy GitHub Pages-en: https://keyel.github.io/boti-mat/
2. Írd be a feladatsor évét, sorszámát (1 / 2 / 3), a pontszámot (0–50) és opcionálisan a dátumot, majd nyomd meg a **Hozzáadás** gombot (vagy `Enter`-t).
   - A következő feladatsor (`2004/1 → 2004/2 → 2005/1`) automatikusan előkészítődik, a kurzor pedig visszaugrik a pontszám mezőre, így papírról gyorsan bevihetők az eredmények.
3. A **Fejlődés (sorrend szerint)** grafikonon látható a fejlődés, a mozgóátlag, a lineáris trendvonal és az állítható célvonal.
4. Az **Évek szerint (2004+)** fülön évjáratonként összehasonlíthatók az eredmények.

## Mentés és megosztás telefonra (`boti-mat-adatok.json`)
- Az alkalmazás azonnal elmenti az adatokat a böngészőben (`localStorage`).
- A **Mentés fájlba** gombbal egy `boti-mat-adatok.json` fájlba mentheted az összes adatot.
- Ha a `boti-mat-adatok.json` fájlt feltöltöd a GitHub repóba (az `index.html` mellé), akkor **GitHub Pages**-ről (`https://keyel.github.io/boti-mat/`) megnyitva — akár telefonról is — az oldal **automatikusan betölti** a legfrissebb eredményeket.
- Helyben (`http://localhost:8000`) ugyanígy automatikusan beolvassa a `D:\Projects\boti-mat\boti-mat-adatok.json` fájlt, ha ott van.
- A helyi, még fájlba nem mentett módosításokat soha nem írja felül automatikusan (csak egy értesítő sáv jelenik meg, ha újabb fájl érhető el).
- A **CSV export (Excel)** gomb pontosvesszővel elválasztott, ékezetbarát exportot készít.

## Megjegyzés a nyilvános repóról
Mivel a GitHub Pages ingyenesen publikus repóból fut, bármi, amit a `boti-mat-adatok.json`-ban feltöltesz GitHubra, a link ismeretében olvasható. (A `*.csv` fájlok továbbra is ki vannak zárva a `.gitignore`-ban.)

# Reno Master – Kurzanleitung für Agenten

Renovierungs-App für das Haus Schlesierstraße 31. Mobil zuerst (Galaxy S24), offline-fähig,
PWA auf GitHub Pages, später APK über Capacitor. UI-Texte auf Deutsch, Code auf Englisch.

**Die verbindliche Spezifikation steht in `PLAN.md`.** Wer hier etwas ändert, liest die
betreffenden Abschnitte dort zuerst.

## Befehle

```bash
npm install            # einmalig
npm run dev            # Entwicklung gegen das echte Firebase-Projekt
npm run dev:emu        # Entwicklung gegen die lokalen Emulatoren
npm run emulators      # Emulatoren starten (auth, firestore)
npm run lint
npm run test           # Unit-Tests (vitest)
npm run e2e            # Playwright, baut und startet die App selbst
npm run build          # Produktionsbuild nach dist/
```

**Das 3D-Modell liegt nur in Firestore** (`meta/model-ist` Bestand, `meta/model-aktuell`
Stand der Arbeiten – nur zum Anschauen, `meta/model-soll` Plan), nicht im
Repo und nicht im App-Bündel. Quelle ist die Hausdatei (Format `reno-haus/1`,
`tools/model/ANLEITUNG-EXTERN.md`), die mit jedem Modell im Dokument steht. Geändert wird
es in der App: Einstellungen → 3D-Modelle → „Modell exportieren“ / „Modell importieren“;
die App baut Szene, Räume und Pläne selbst (`src/modules/modelBuild`, Punkt für Punkt
gleich wie Python). Die Python-Werkzeuge arbeiten auf einem Ordner mit Hausdateien
(`RENO_HAUS_DIR`, z. B. ein entpackter App-Export; Standard sind die eingefrorenen
Testdaten in `tools/model/testdata` (Ist v0.27, Soll 0.0.24 mit Technikraum ohne Fläche), gegen die CI und Unit-Tests beide Builder
halten):

```bash
python3 tools/model/hausdatei.py --format ist         # Hausdatei ins kanonische Layout
python3 tools/model/build_scene_lite.py --variant ist # 3D-Szene, Version aus der Hausdatei
python3 tools/model/build_rooms.py
python3 tools/model/build_plans_svg.py
python3 tools/model/check_source.py                   # Szenen passen zu den Hausdateien (CI)
python3 tools/model/check_scene.py <neu>.json --against <alte Fassung>
```

Eine Modelländerung aus dem Chat geht also so: App-Export anhängen lassen, Hausdatei
ändern, prüfen, die geänderte Hausdatei zurückgeben – veröffentlicht wird in der App.

`build_scene.py` baut dieselbe Szene aus Volumenkörpern, braucht aber CadQuery (~150 MB).
Das ist nur für STL (`build_print.py`) und STEP/FreeCAD (`build_cad.py`) nötig – der Viewer
braucht keine wasserdichten Körper. Details in `tools/model/README-MODELL.md`.

Wenn kein npm-Registry erreichbar ist (abgeschottete Umgebung), greifen zwei Ersatzprüfungen:

```bash
npm run check:offline
# entspricht:
node tools/verify/typecheck-without-npm.mjs   # Syntax + alle projektinternen Importe
node tools/verify/run-tests-without-npm.mjs   # die Unit-Tests ohne externe Pakete
```

Sie ersetzen `npm run build` nicht, finden aber Tippfehler, kaputte Importe und
Logikfehler. Für das 3D-Modell prüft `tools/model/check_scene.py` ohne Abhängigkeiten
(Exitcode != 0 bei Problemen); das Chromium-Harness in `tools/model/_verify` rendert
zusätzlich Bilder, braucht dafür aber `three.min.js` unter `tools/model/vendor/`.

## Architektur in drei Sätzen

Firestore mit persistentem lokalem Cache ist die Datenbasis; Lesen läuft immer über
`onSnapshot`, Schreiben geht offline in die Firestore-Warteschlange. Die modulübergreifende
Suche (`src/search`, Bildschirm `/suche`) baut aus denselben Abfragen einen eigenen Index -
gefaltet wird beim Aufbau, nicht beim Tippen; Details in `PLAN.md`, Abschnitt 8.9. Dateien (Fotos,
Belege, Pläne) liegen auf Cloudflare R2 hinter dem Worker in `worker/reno-files.js` und
gehen über die eigene Outbox in `src/offline/outbox.ts`. Das 3D-Modell steht in Firestore
(`meta/model-<variante>`: Szene, Räume, Hausdatei); die 2D-Grundrisse zeichnet die App
daraus selbst.

**Die Modellversion hängt nicht am App-Build.** `src/data/modelSync.ts` hört (angemeldet)
auf `meta/model-<variante>`, übernimmt eine höhere Version sofort, prüft sie und legt sie
in IndexedDB (`src/data/modelStore.ts`). Der Viewer liest über `loadScene`, also offline
aus diesem Speicher; ein Gerät, das die Datenbank nie erreicht hat, hat kein Modell und
sagt das. Die Entscheidungslogik steht testbar in `src/data/modelRelease.ts`.
Veröffentlicht wird nur über „Modell importieren“ (`src/data/modelExchange.ts`); jede
Veröffentlichung trägt ihre Hausdatei mit, damit der Export immer den Stand in Gebrauch
herausgibt (Anleitung in `tools/model/README-MODELL.md`, Abschnitt 5). Ohne Anmeldung
zeigt die App nur die Anmeldeseite.

## Stand (09.10.2026)

Live unter <https://dathomas13.github.io/reno-master/>, gebaut und veröffentlicht von
GitHub Actions. Die CI-, Pages- und APK-Workflows laufen auf jedem Branch-Push; der
`deploy`-Job wird von keinem Branch mehr abgewiesen: **der letzte Push gewinnt**, gleich
aus welchem Branch.

Steht:

- Firebase-Projekt `reno-master-307f7` in `europe-west3`, Anmeldung mit beiden Konten,
  Selbstregistrierung abgeschaltet, Regeln in der Konsole veröffentlicht.
- Die sieben `VITE_`-Werte liegen als GitHub *Repository variables* und stecken im Bundle.
- **Der Release-Signaturschlüssel liegt als Secret vor** (`ANDROID_KEYSTORE_BASE64` u. a.,
  siehe README unter „Signaturschlüssel“) und wird auch benutzt: der Workflow baut
  `assembleRelease`, nicht `assembleDebug`. Geprüft am 22.09.2026 am Zertifikat zweier
  veröffentlichter APKs (identischer Fingerabdruck, Aussteller „Reno Master“) - falls das
  hier je wieder als offen auftaucht, zuerst dagegen prüfen statt einen Debug-Schlüssel-Fix
  zu bauen, der dann nie zum Zug kommt.
- Modell-Pipeline, alle Bildschirme, Service Worker, Suche über alle Module, Fotogalerie, 627 Unit-Tests (Zahl aus dem vitest-Lauf in der CI, nicht geschätzt).
- **Das EG ist aufgemessen** (Thomas, 09/2026, DXF „Grundriss_EG_Bestand_Fertigmasse“):
  Ist-Modell v0.24 trägt im EG **Fertigmaße inkl. Putz**, Haus 12.995 × 11.815 statt
  13.240 × 11.820. Das KG ist darauf gesetzt (tragende Wände stehen übereinander),
  das OG folgt nur den Außenmaßen und wartet noch auf ein Aufmaß.
- **Dateispeicher steht**: Bucket `reno-master` und Worker `reno-files` bei Cloudflare,
  die Adresse als GitHub-Variable `VITE_FILES_URL`. Damit laufen Fotos, Belege und
  Plan-Uploads. Firebase Storage wird nicht mehr benutzt, der Blaze-Tarif ist dafür nicht
  nötig. Einrichtung und Aufbau stehen in `worker/README.md`.
- **Beleg-Auslesen mit drei Engines**: ML Kit auf dem Gerät, Gemini und Claude, hinter
  einem Interface in `src/platform/ocr`. Beide Online-Engines fragen mit demselben Text
  (`ocr/request.ts`) und laufen durch dieselbe Prüfung (`ocr/receiptFields.ts`) – sonst
  hinge der gebuchte Betrag an einer Einstellung. Beide Schlüssel liegen nur im
  localStorage des Geräts.
- **Die Abend-Erinnerung läuft ohne Server**: das Gerät entscheidet selbst, ob heute noch
  ein Eintrag fehlt, und stellt die Benachrichtigung als Wecker
  (`src/platform/reminderPlan.ts` rechnet, `src/platform/reminder.ts` stellt,
  `src/data/useReminder.ts` hält sie an der Tagebuch-Abfrage). Kein Blaze, kein Token,
  kein Netz. **Native Plugins immer über `Capacitor.Plugins` ansprechen, nie über
  `await import('@capacitor/…')`** – der Nachlade-Baustein kommt im WebView nie an, der
  Aufruf hängt einfach. **Android braucht außerdem zwingend `smallIcon`** – ohne gültiges Symbol
  verwirft es jede Benachrichtigung wortlos; die Datei liegt in
  `tools/icon/android/ic_stat_reno.xml`, der APK-Workflow prüft sie. Einstellungen →
  Abend-Erinnerung → „Diagnose“ fragt das Gerät, was es wirklich tut. Details in
  `PLAN.md`, Abschnitt 11.
- **Die Rückkamera des S24 ist defekt, und zwar unrettbar für jede App.** Kamera 0 ist der
  Verbund der Linsen 2, 5 und 6; Linse 2 ist hinüber (liefert nie ein Bild, fällt nach ~0,7 s
  aus), und weil der Verbund sie mit hochfährt, bricht er nach ~1,6 s ab – unabhängig von
  Auflösung, Bildrate, Fokus und Stabilisator. Die gute Linse einzeln zu öffnen verweigert
  Android (`No camera device with ID "5" available`). Die vollständige Messreihe steht in
  `plugins/nativecam/README.md`; **wer die Kamera-Ansicht anfassen will, liest die zuerst und
  fängt nicht von vorn an.** Fotos laufen über Systemkamera/Expert RAW und die Galerie-Auswahl.
  **Aus der Oberfläche ist das alles entfernt** – kein Kamera-Abschnitt in den Einstellungen,
  keine Diagnose, kein Protokoll, und der Foto-Knopf nimmt wieder den Datei-Dialog. Der Code
  liegt vollständig weiter da (`src/components/CameraCapture.tsx`, `src/platform/camera.ts`,
  `nativeCamera.ts`, `plugins/nativecam`) und ist an keiner Stelle angeschlossen;
  wer weitermachen will, hängt ihn in `PhotoAttach.openCamera` wieder ein.
  Zweiter, unabhängiger Befund: ein `ImageReader` mit `ImageFormat.PRIVATE` an einer laufenden
  Kamera startet dieses Gerät neu – nicht benutzen.
- **Das Modell liegt nur noch in Firestore** (ab 0.51.0): nicht mehr im Repo, nicht mehr
  im App-Bündel, keine Ansicht ohne Anmeldung. Umzug abgeschlossen (Ist v0.27, Soll 0.0 =
  Kopie des Bestands, dann 0.1 mit Technikraum); die Einmal-Knöpfe sind wieder ausgebaut.
  Alte Soll-Nummern (bis 0.24, nur Kopien des Bestands) heißen jetzt 0.0.x, siehe
  `legacySollVersion`.
- **Parallele Sitzungsbranches zusammenführen, bevor gepusht wird.** Seite und APK nehmen
  den letzten Push, gleich aus welchem Branch: 0.49–0.51 kamen aus einem Branch, der die
  Raumnamen-Arbeit (0.48.3–0.48.7) eines anderen nicht kannte, und haben sie live
  überschrieben (behoben in 0.52.0). Vor dem ersten Push in einer Sitzung
  `git branch -r` und die letzten Releases prüfen.
- **Das Modell lässt sich ohne Chat bearbeiten** (09/2026): Hausdatei als einzige Quelle,
  Export als ZIP (Anleitung, `haus-ist.json`, `haus-soll.json`, DXF-Grundrisse), Import
  mit Prüfung, Änderungsbericht, Vorschau im 3D und Veröffentlichen über Firestore. Die
  2D-Pläne zeichnet die App ebenfalls aus der Hausdatei (`modelBuild/plansSvg.ts`, byte-gleich
  zu `build_plans_svg.py`), sie folgen einem Import also sofort. Der Plan dazu ist
  abgeschlossen; DXF-Import und Änderung per Sprache in der App sind bewusst verworfen
  (`tools/model/PLAN-MODELL-WORKFLOW.md`).
- **Dach, Dachstuhl und Dachgeschoss sind eigene Ebenen** (0.65.0): `DACH` (Dachhaut, Gauben),
  `STUHL` (Sparren, Pfetten, Stützen, Zangen, Wechsel), `DG` (Spitzbodenboden). Zangen und
  Wechsel stehen in der Hausdatei unter `roofFrame.ties` / `roofFrame.trimmers`.
  Kaminköpfe über Dach (0.67.0) stehen unter `chimneys` (Grundriss + `above` über OK First);
  der Kamin darunter bleibt eine „Kamin …“-Wand je Geschoss, die Sparren öffnet ein Wechsel.
- **Schiebetüren** (0.68.0): eine Tür mit `slide: {open, face}` (Aufschieberichtung entlang
  der Wand, Wandseite des Blatts). Beide Builder zeichnen sie halb geöffnet mit Laufschiene,
  der Plan mit eigenem Symbol; Referenz in `testdata/ist-dachstuhl.json` (`slides`) und
  `testdata/plans/ist-EG-schiebetuer.svg`. Zweiteilig (0.69.0) mit `split` statt `open`
  (Treffpunkt der Blätter); `leaf: false` macht aus einer Tür einen Durchbruch ohne Blatt
  (Referenz: `noLeaf` in derselben Datei).
- **Fensterrahmen, Glastüren, offene Dachräume** (0.96.0): jedes Fenster (auch Gaubenfenster)
  bekommt einen weißen Rahmen als eigene Art `frame` (Viewer, `validateScene`, `check_scene.py`
  kennen sie). Türen mit `glass: true` sind Glastüren, `wings` teilt Fenster und Glastüren in
  Flügel. `roofFrame.cladding` hängt Gipskarton unter die Sparren (auch in Schleppgauben),
  `roofFrame.openCeiling` nimmt über Raumrechtecken den Spitzbodenboden weg und zieht die
  Innenwände dort bis unters Dach. Referenz für alles in `testdata/ist-dachstuhl.json`
  (`glazed`, `extra.roofFrame`). Eine Wand mit `h` endet so hoch über dem Geschossboden
  (Lichtschacht, Wangen am Kellerabgang; Boden und Gitter davor sind `landings`).
- **Offene Treppen** (0.97.0): eine Treppe mit `open: {tread, nosing, rods, handrail}` wird aus losen
  Trittbrettern gebaut, mit Hängestangen (von der Decke, im Treppenauge von `top`, durch ein Brett bis
  unter das nächsttiefere) und schrägem Handlauf; `side` ist hinaufgehend gesehen. Referenz in `testdata/ist-treppe-offen.json`.
- **Möbel im Plan** (0.70.1): Viewer → Plan → „Einrichten“. Katalog mit 37 Stücken
  (`src/modules/furniture/catalog.ts`, aus Teilen berechnet, nicht gestreckt), Ziehen mit
  Einrasten an den Raumkanten, eigene glTF-Modelle über R2. Die Möbel stehen **nicht in der
  Hausdatei**, sondern in `meta/moebel-soll` (Format in `PLAN.md`, 5.13) – keine Modellversion,
  kein Python. 2D-Pläne und Export kennen sie noch nicht.
- **Maßketten der Grundrisse** (0.71.0): je Seite von außen nach innen Gesamtmaß, Außenwand,
  anstoßende Wände, Innenkette nur der Haushälfte an dieser Seite (mit Innentüren und Treppen).
  Regeln in `PLAN.md` beim Abschnitt zu `build_plans_svg.py`; beide Builder müssen byte-gleich
  bleiben, Referenzen in `tools/model/testdata/plans` (Schiebetür-Referenz: siehe Test).
- **Voreinstellungen** (0.72.0, 0.73.0): Einstellungen → Voreinstellungen pflegt alle
  Auswahlwerte (`meta/options`), Phasen und Gewerke (ausblenden statt löschen) sowie
  Raumnamen und `roomMap` – Letztere über die Hausdatei und eine neue Modellversion, nie über
  Overrides. Registry `src/data/presets.ts`, Details in `PLAN.md` 5.7 und 8.8.
- **UI-Überarbeitung** (0.76–0.85, 10/2026): sechs Bereiche mit Reitern statt 14 Menüpunkten,
  Erfassen-Knopf „+“ in der Leiste, Löschen überall mit „Rückgängig“, Startseite „Heute“, Kurzschrift in
  der Aufgaben-Schnelleingabe, Beleg-Prüfkarte, seitliches Wischen zwischen Reitern, langes Drücken für
  ein Kontextmenü am Eintrag, Android-Zurück schließt erst Menüs und Sheets. Die Regeln dazu stehen in
  `PLAN.md` 8.0 („Bedienmuster“) – **neue Bildschirme folgen ihnen**, statt eigene Wege für Neu,
  Löschen, Zurück oder Umschalten zu erfinden. Offen und bewusst nicht begonnen: ein heller Modus.
- **Maßband im 3D** (0.86.0): Chip „Messen“, freie Strecken zwischen zwei Punkten mit Einrasten an Ecken
  und Lupe beim Ziehen am Telefon. Regeln in `PLAN.md` 8.3.
- **Grundrisse als PDF** (0.92.0): Plan öffnen → „PDF“, maßstäblich auf A4–A1 (`modules/plans/planPdf.ts`,
  eigener Vektor-Schreiber ohne Bibliothek). Neue Klassen in `plansSvg.ts` dort in `SHAPE_STYLES`/`TEXT_STYLES`
  nachtragen, sonst fehlen sie im PDF – der Test meldet es. Details in `PLAN.md` 8.4.
- **Varianten des Plans** (0.94.0): Alternativen zum Soll-Modell wie „Vorschlag Papa“, je ein Dokument
  `meta/modell-variante-<id>` mit eigener Hausdatei und dem Plan, von dem sie ausging. Drei-Wege-Abgleich in
  beide Richtungen (`src/modules/modelBuild/merge.ts`, Konflikte entscheidet der Mensch), Umschalten im 3D mit
  einem zweiten Tipp auf „Plan“, Verwaltung unter Einstellungen → 3D-Modelle. Nie veröffentlicht, keine
  Modellversion, keine Raumzuordnung. Claude liest und speichert sie über `list_model_drafts`,
  `get_model` mit `draft` und `save_model_draft`. Details in `PLAN.md` 5.16.
  **Jede Variante hat eigene Möbel** (0.98.0, `meta/moebel-<Varianten-id>`): bis zur ersten Änderung zeigt sie die
  des Plans, dann bekommt sie eine eigene Kopie. Möbel für einen Vorschlag **immer mit `draft`** an
  `get_furniture`/`save_furniture`/`delete_furniture` stellen – Möbel des Plans dafür nie anfassen.
- `public/img/nordansicht.jpg` liegt im Repo.
- Das Bautagebuch ist vollständig in der App. Einträge entstehen dort oder über die API
  (nächster Punkt); einen Datei-Import von außen gibt es nicht mehr.
- **API für Einträge von außen** (0.88.0): der Datei-Worker nimmt unter `/api/v1/…` und als
  MCP-Server unter `/mcp` Kosten, Aufgaben, Tagebucheinträge und Notizen an und schreibt sie
  mit einem Dienstkonto (Secret `FIREBASE_SERVICE_ACCOUNT`) nach Firestore. Anmeldung über
  persönliche Tokens aus Einstellungen → API-Zugang; gespeichert ist nur der Hash in
  `meta/api-tokens` (`PLAN.md` 5.14, Einrichtung in `worker/README.md`, Abschnitt „API“).
  **Sagt der Benutzer im Chat, er habe etwas gekauft oder erledigt**, und die Umgebung hat
  `RENO_API_URL`/`RENO_API_TOKEN`: zuerst `python3 tools/api/reno.py catalog`, dann
  `python3 tools/api/reno.py add costs '{…}'` (bzw. `tasks`, `diary`, `notes`) und den Link
  aus der Antwort nennen. Die Worker-Kopie der Auswahl-Startwerte hält
  `src/data/__tests__/apiWorker.test.ts` gleich mit `options.ts` – wer dort etwas ändert,
  passt `OPTION_LABELS` im Worker an und fügt den Worker neu im Dashboard ein.
  Seit 0.89.0 auch Ändern (eigene Einträge ganz, App-Einträge nur in wenigen Feldern und per
  `appendText`), Kontakte und Gespräche, Räume über die Planungsnamen, Kostenauswertung
  (`reno.py summary`) und Suche (`reno.py search`). Felder und Regeln je Sammlung stehen an
  einer Stelle: `SPECS` im Worker. Eine Markierung „über Claude“ in der App gibt es bewusst
  nicht; `createdVia` steht aber in jedem Datensatz.
  **Der Worker geht von selbst live** (0.89.1): ändert ein Push etwas unter `worker/`, stellt
  der Workflow *Worker* ihn nach bestandenem Selbsttest mit `wrangler` bereit
  (`worker/wrangler.toml`, Secrets `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`). Niemand
  muss mehr etwas ins Dashboard kopieren. Variablen dort bleiben (`keep_vars`), Secrets auch.
- **Hausmodell über die API** (0.93.0): `get_model` / `reno.py model get ist -o haus-ist.json`
  gibt die veröffentlichte Hausdatei; `propose_model` / `reno.py model propose <datei> --note …`
  (Token-Recht `model`) legt sie als **Vorschlag** in `meta/model-vorschlag-<variante>` ab.
  Veröffentlicht wird weiter nur in der App (Einstellungen → 3D-Modelle → „Vorschlag prüfen“),
  mit demselben Builder, derselben Prüfung und Versionsvergabe wie beim Import (`PLAN.md` 5.14).
  Eine Modelländerung aus dem Chat geht damit ohne Export-ZIP: holen, ändern, mit den
  Python-Werkzeugen prüfen (`RENO_HAUS_DIR`), vorschlagen.
- **Möbel über die API** (0.95.0): `get_furniture` / `save_furniture` / `delete_furniture` (MCP) bzw.
  `reno.py furniture get|save|delete` lesen und stellen die Möbel des Plans (`meta/moebel-soll`), mit Raum,
  Katalogtypen und Raumrechtecken. Schreiben braucht das Token-Recht `model`, wirkt aber sofort – Möbel sind keine
  Modellversion. Ein neuer Typ in `src/modules/furniture/catalog.ts` gehört auch in `FURNITURE_TYPES` im Worker
  (der Test meldet es).

- **Dokumentespeicher** (0.90.0): eigener Bereich `/dokumente` für Angebote, Berechnungen, Verträge,
  Datenblätter – PDF oder Bild, eine Datei je Dokument, Sammlung `documents` (`PLAN.md` 5.15, 8.11), Arten als
  Set `documentTypes`. **Braucht eine Zeile in den Regeln der Konsole** (`match /documents/{doc}`), sonst zeigt
  der Bildschirm einen Hinweis. Lieferscheine sollen hier als Art `lieferschein` andocken, nicht in `photos`.

- **Kennzeichen an Rechnungen** (0.91.2, 0.91.4): Set `costMarks` (Start nur KfW = „für die Förderung anrechenbar“),
  Feld `marks` an der Rechnung, im Editor als „Förderung“ nur unter „Weitere Angaben“. Filter-Chips über der Kostenliste erst, wenn eine Rechnung eines trägt.
  „Export“ gibt die gefilterte Liste als ZIP (CSV + nummerierte Belege) weiter, auch in der App
  (`src/data/costExport.ts`, `PLAN.md` 8.5). Die API kennt `marks` ebenfalls.

Offen:

1. **Push, wenn die App zu ist.** Die Abend-Erinnerung steht: sie wird auf dem Gerät
   geplant und kommt ohne Netz (`src/platform/reminderPlan.ts` entscheidet,
   `src/platform/reminder.ts` stellt den Wecker, `src/data/useReminder.ts` hält beides an
   der Tagebuch-Abfrage). Die Cloud Function in `functions/` deckt nur noch den Rest ab –
   den zugeklappten Browser am Laptop – und braucht dafür Blaze und die Firebase-CLI.
2. `package-lock.json` erzeugen und committen, dann in beiden Workflows `npm install`
   wieder durch `npm ci` ersetzen.
3. **APK**: Basis und Galerie-Zugriff stehen (Capacitor 6, Workflow *Android APK*, signierte
   APK als Artefakt, eigenes Plugin `plugins/mediastore` für die Fotos eines
   Tages, Abend-Erinnerung über `@capacitor/local-notifications`). Offen sind ML Kit für
   das Beleg-Auslesen auf dem Gerät und Push. Push braucht zusätzlich
   `google-services.json` und den google-services-Eintrag in Gradle – die Erinnerung
   braucht beides nicht.

**Achtung bei den Regeln:** `firestore.rules` im Repo trägt
Platzhalter statt der echten Adressen. Die gültige Fassung steht in der Firebase-Konsole.
Wer `firebase deploy --only firestore` ausführt, überschreibt sie mit den
Platzhaltern und sperrt beide Konten aus. Vorher die Adressen einsetzen, klein geschrieben.

## Regeln

- **Branchnamen sprechend wählen.** Wer in einem neuen Chat einen Entwicklungsbranch anlegt,
  benennt ihn nicht mit Fantasiewörtern (`claude/relaxed-gates-…`), sondern leitet den Namen
  mit Sinn und Verstand aus der Anfrage ab – kurz, klein, mit Bindestrichen, z. B.
  `claude/kontakte-ueberarbeiten`. Gibt die Umgebung einen Fantasienamen vor, zuerst einen
  sprechenden anlegen und dort arbeiten.
- Komponenten sprechen nie direkt mit Firestore, sondern über `src/data/*`.
- **Kennung speichern, Namen anzeigen.** Datensätze tragen nie Anzeigetexte, sondern die
  Kennung eines Optionssets (`src/data/options.ts`, `useOptions`) bzw. die id eines Objekts.
  Logik vergleicht nie gegen Text, sondern über die Helfer dort (`isTaskDone` …); aus einem
  Namen wird nur dort eine Kennung, wo ein Mensch oder eine Engine einen Namen liefert
  (`findOptionByName`). Neue
  Auswahlwerte kommen als Set in `options.ts` und in die Voreinstellungen, nicht als
  Konstanten-Array. Details in `PLAN.md` 5.7.
- Jede Netzwerkoperation muss offline sauber scheitern, nie in einen Endlos-Spinner laufen.
- **Der App-Start wartet nie aufs Netz** (Offline first, auch bei schlechtem Empfang): erst das Gerät, dann
  im Hintergrund der Server. Firebase Auth fragt beim Start sonst den Server und hielt die App 24 s an –
  `src/firebase/startupAuth.ts` verhindert das. Details in `PLAN.md`, Abschnitt 7, Punkt 0.
- **Zum Debuggen `src/platform/debugLog.ts` benutzen, nicht `console.log`.** Auf dem Telefon
  gibt es keine Konsole. **Das Protokoll kommt von selbst an:** `src/platform/diagUpload.ts`
  legt es als `diag/<gerät>.json` auf R2 ab (beim Wegschalten der App, nach dem Start, alle
  15 min, nur wenn neu), `python3 tools/diag/read_log.py [--scope erinnerung]` liest es über
  den Worker (`GET /diag`, Secret `DIAG_TOKEN`; Umgebung braucht `RENO_DIAG_URL`,
  `RENO_DIAG_TOKEN` und den Worker-Host im Netzwerkzugriff, siehe `worker/README.md`).
  Bei einem Fehlerbericht vom Telefon zuerst dort nachsehen. Die Gerätekennung steht in
  den Einstellungen ganz unten („Protokoll · app-…“). `debugLog('<bereich>', '…')` schreibt sofort in den localStorage und
  übersteht Absturz, Reload und Neustart, `readDebugLog('<bereich>')` liest zurück. Für
  Vorgänge, die die App mitreißen können, `beginSession`/`endSession` – der nächste Start
  vermerkt dann im Protokoll, dass der vorige nie zu Ende kam.
- Räume werden über ihre `id` verknüpft (`roomIds`). Eine vergebene Raum-id nie umbenennen –
  ändert sich ein Raum wirklich (Zusammenlegung, Teilung, Verschiebung), bekommt er eine neue
  id in der Soll-Hausdatei (`haus-soll.json`) plus einen Eintrag in deren Umbenennungstabelle
  `roomMap`, der die alte id auf die neue zeigen lässt. Details und die Einstellung Bestand/Planung dazu in
  `tools/model/README-MODELL.md`.
- Eine Modellversion nie wiederverwenden: die App vergleicht sie und ignoriert Gleiches.
  Sie darf nicht kleiner werden; die einzige Ausnahme (alte Soll-Nummern 0.23/0.24 →
  0.0.23/0.0.24) ist in `legacySollVersion` erledigt.
- **Zu jedem Release ein Eintrag in `RELEASE_NOTES.md`** (`## <Version> – <Schlagzeile>`),
  darunter **ein bis drei Stichpunkte, je ein bis zwei Zeilen**. Das ist der Text im
  Update-Banner: was sich für den Benutzer ändert, sonst nichts. Keine Erklärungen, keine
  Begründungen, keine Fehlersuche-Geschichten, keine Dateinamen, keine Testzahlen – das
  gehört in den Commit. Wenn der Eintrag aussieht wie eine Chat-Antwort, ist er falsch.
  Ohne Eintrag nimmt der Build die Commit-Nachricht, und die liest sich im Banner auch so.
- **Jeder Entwicklungsschritt ist ein Release**, auch aus einem Sitzungsbranch: das
  Telefon aktualisiert sich über `releases/latest` selbst, ein Umweg über Artefakte im
  Browser ist nicht gewollt. Also bei jedem Push die Version in `package.json` anheben –
  genau daran erinnert die Wächter-Prüfung im APK-Workflow, wenn sie scheitert. Mehrere
  Commits mit derselben Nummer gehen nicht; wer das umgeht, nimmt dem Telefon das Update.
- **In `version.json` nie `releases/latest/download/…` ankündigen**, sondern die Adresse
  genau der angekündigten Fassung (`releases/download/v<version>/reno-master.apk`). Seite
  und APK bauen zwei Workflows: die Seite steht nach ~90 s, das APK-Release nach ~3 min.
  In dieser Lücke ist „latest“ noch die vorige Fassung – das Telefon lädt, installiert und
  startet die Fassung, die es schon hat, und es sieht aus, als hätte das Update geklappt.
  Der Deploy wartet deshalb zusätzlich auf das Release, bevor er die Seite veröffentlicht.
- Der Tag eines Release hängt am gebauten Commit (`--target "$GITHUB_SHA"`). Ohne das
  setzt `gh release create` ihn auf den Default-Branch, und aus einem Sitzungsbranch
  heraus zeigt er dann auf Code, der die veröffentlichte APK nicht enthält.
- Der Pages-Deploy veröffentlicht aus **jedem** Branch – die Umgebung `github-pages`
  weist keinen mehr ab. Ein Push aus einem Sitzungsbranch stellt die Seite also live und
  schickt dem Telefon ein neues `version.json`. Wer das nicht will, veröffentlicht von
  dort nicht.
- Keine Geheimnisse ins Repo: Service-Account-JSON, `google-services.json`, `.env` sind gitignored.
- Der Claude API-Key liegt nur im localStorage des Geräts, nie in Firestore.
- API-Tokens der App nie im Klartext speichern, nirgends: in `meta/api-tokens` steht nur der
  Hash. Der Worker ändert dort nichts außer `lastUsedAt`.
- Vor dem Push: `npm run lint`, `npm run test`, `npm run build`.

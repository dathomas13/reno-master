# Was neu ist

Die Texte, die in der App im Update-Banner stehen. Sie sind für den Menschen am Telefon
geschrieben, nicht für den Entwickler: was sich für ihn ändert, sonst nichts.

Eine Überschrift pro Version, `## <Version> – <Schlagzeile>`, darunter ein bis drei
Stichpunkte von je ein bis zwei Zeilen. Keine Begründungen, keine Dateinamen, keine
Testzahlen – das gehört in den Commit. Fehlt eine Version hier, nimmt der Build die
Commit-Nachricht, und die liest sich im Banner auch so.

## 0.98.0 – Eigene Möbel je Variante

- Jede Variante des Plans hat ihre eigenen Möbel: was du in einer gezeigten Variante einrichtest, bleibt dort.
- Eine neue Variante zeigt erst die Möbel des Plans; „In den Plan übernehmen“ nimmt ihre Möbel mit.

## 0.97.1 – Treppenstangen wie gebaut

- Die Stangen offener Treppen hängen von der Decke und reichen je bis zur nächsttieferen Stufe.

## 0.97.0 – Offene Treppen im 3D-Modell

- Treppen können jetzt als offene Treppe gezeichnet werden: einzelne Trittbretter, Stangen
  vom Boden bis zur Decke und ein Handlauf an der Wand.

## 0.96.0 – Fensterrahmen, Glastüren, offene Dachräume

- Fenster und Glastüren haben im 3D weiße Rahmen, Glastüren auch mit zwei Flügeln.
- Das Hausmodell kennt Räume, die bis unters Dach offen sind, und mit Gipskarton verkleidete Sparren.
- Niedrige Wände wie Lichtschächte und Wangen eines Kellerabgangs lassen sich im Modell eintragen.

## 0.95.0 – Möbel über Claude

- Claude kennt jetzt die Möbel im Plan: fragen, was wo steht, oder neue Stücke aufstellen, verschieben
  und entfernen lassen – sie erscheinen sofort im 3D.

## 0.94.0 – Varianten des Plans

- Mehrere Fassungen des Plans nebeneinander, etwa „Vorschlag Papa“ und „Vorschlag Thomas“: im 3D mit
  einem zweiten Tipp auf „Plan“ umschalten, die Grundrisse folgen.
- Änderungen am Plan lassen sich in eine Variante übernehmen und eine Variante in den Plan, auch wenn
  sich beide inzwischen geändert haben. Wo beide dieselbe Stelle anders wollen, entscheidest du.
- Angelegt und verwaltet unter Einstellungen → 3D-Modelle → Varianten des Plans, geändert per
  Hausdatei oder im Chat mit Claude.

## 0.93.1 – Modell-Vorschläge kommen an

- Claude kann geänderte Hausdateien jetzt wirklich als Vorschlag einreichen; vorher lehnte der Server jede ab.

## 0.93.0 – Hausmodell über Claude ändern

- Claude kann das 3D-Modell über die API abrufen und eine geänderte Fassung als Vorschlag einreichen.
- Vorschläge stehen unter Einstellungen → 3D-Modelle: prüfen, im 3D ansehen, dann veröffentlichen oder verwerfen.
- Neues Token-Recht „Hausmodell vorschlagen“; bestehende Tokens bekommen es erst, wenn du es anhakst.

## 0.92.0 – Grundrisse als PDF

- Neu in jedem Grundriss: „PDF“ oben rechts. Der Plan kommt maßstäblich aufs Blatt (A4 in 1:100, größere Formate bis A1) und lässt sich speichern, drucken oder verschicken.

## 0.91.4 – Nur noch „KfW“

- Bei Rechnungen gibt es unter „Weitere Angaben“ → „Förderung“ nur noch den Schalter „KfW“; „Absetzbar“ ist weg.
## 0.91.2 – Rechnungen für KfW und Steuer

- Rechnungen lassen sich unter „Weitere Angaben“ als „KfW“ oder „Absetzbar“ kennzeichnen.
- Sobald eine Rechnung so markiert ist, filtert ein Schalter über der Liste danach.
- „Export“ gibt die gefilterte Liste samt Belegen als ZIP weiter – fertig für Bank oder Steuer, auch in der App.
## 0.90.1 – Fotos von anderen Geräten

- Belegfotos gehen nicht mehr verloren, wenn die App gleich nach dem Speichern geschlossen wird.
- Ein Foto, das das andere Telefon noch nicht hochgeladen hat, zeigt „Wartet auf anderes Gerät“ und groß das Vorschaubild.

## 0.90.0 – Dokumente

- Neuer Bereich „Dokumente“ für Angebote, Berechnungen, Verträge, Datenblätter und andere PDFs oder Bilder.
- Ablegen über „+“ → Dokument; Art, Datum, Firma und Betrag festhalten, später suchen und weitergeben.

## 0.89.6 – Sofort offen, auch bei schlechtem Netz

- Die App startet jetzt sofort mit allem, was auf dem Telefon liegt – auch bei schwachem Empfang.

## 0.89.5 – Warum dringend

- Unter „Dringend“ auf der Startseite steht jetzt dabei, warum: „Hoch“, „heute“ oder „überfällig“.

## 0.89.4 – Erinnerungen über Claude

- Claude kann Aufgaben jetzt mit Erinnerung anlegen und an bestehenden Aufgaben eine Erinnerung setzen.

## 0.89.3 – Voreinstellungen

- Das „+“ in den Voreinstellungen springt bei leerem Feld ins Eingabefeld, statt nichts zu tun.

## 0.89.2 – Fotos von heute

- „Fotos von heute“ öffnet wieder die Galerie mit den Fotos des Tages, auch beim neuen Eintrag.

## 0.89.1 – Wartung

- Neue Funktionen für Claude kommen künftig von selbst an, ohne Umweg über Cloudflare.

## 0.89.0 – Claude kann mehr

- Claude kann Einträge jetzt auch ändern, Gespräche mit Handwerkern festhalten, Kosten auswerten und alles durchsuchen.
- Räume lassen sich über die Planungsnamen zuordnen.
- In den Einstellungen lassen sich die Rechte eines Tokens nachträglich ändern.

## 0.88.0 – API-Zugang für Claude

- Neu in den Einstellungen: „API-Zugang“. Ein Token dort erlaubt Claude im Chat, Kosten, Aufgaben, Tagebucheinträge und Notizen direkt einzutragen.
- Jedes Token hat eigene Rechte und ein Ablaufdatum und lässt sich jederzeit widerrufen.

## 0.87.0 – Aufgaben-Erinnerungen für die richtige Person

- Neu in den Einstellungen: „Ich bin“. Danach kommen auf deinem Telefon nur noch Erinnerungen für Aufgaben, die dir oder niemandem zugewiesen sind.
- Der Aufgaben-Editor zeigt bei der Erinnerung, bei wem sie ankommt.

## 0.86.1 – Startseite, Tagebuch, Erinnerungen

- Langes Drücken öffnet jetzt auch auf der Startseite das Menü am Eintrag.
- Tagebuch: „Wie beim letzten Mal“ nimmt den vollständigeren Eintrag, neuer Filter „Mängel“, Phase im Eintrag änderbar.
- „Erledigt“ in einer Aufgaben-Erinnerung hakt die Aufgabe jetzt wirklich ab; die App geht danach gleich wieder zu.

## 0.86.0 – Maßband im 3D-Modell

- Neuer Schalter „Messen“ im 3D: zwei Punkte antippen, die Länge steht an der Linie, unten dazu waagrecht, Höhe und die Himmelsrichtungen.
- Punkte rasten an Ecken ein und lassen sich mit dem Finger nachziehen – eine Lupe zeigt dabei, wo der Punkt landet.

## 0.85.4 – Kleine Korrekturen

- Gesprächseinträge: speichern auch ohne Kontakt, „+ Neuer Kontakt…“ legt ihn gleich mit an, und „Beteiligt“ hält fest, wer dabei war.
- Fotos sind wieder zuerst nach Monat sortiert; „Nach Phase“ zeigt die neueste Phase oben.
- Ein Beleg wird jetzt sofort nach dem Foto ausgelesen, nicht erst nach dem Speichern.

## 0.85.3 – Letzter Schliff

- Lange drücken jetzt auch bei Plänen (statt Mülleimer) und Belegen; Gespräche haben oben „Neu“.
- Zurück schließt auch die Foto-Ansicht; im Tagebuch steht „Speichern“ nur noch oben.
- Die Belegsuche sagt „Nichts gefunden“, wenn nichts passt.

## 0.85.2 – Zurück schließt Menüs

- Die Zurück-Taste schließt ein offenes Menü oder Fenster, statt die Seite zu verlassen.
- Der lange gedrückte Eintrag bleibt scharf, nur der Rest wird abgedunkelt.

## 0.85.1 – Menü direkt am Eintrag

- Lange drücken öffnet das Menü jetzt direkt am Eintrag statt unten am Bildschirm; der Rest wird kurz abgedunkelt.

## 0.85.0 – Lange drücken für mehr

- Einen Eintrag lange drücken öffnet ein kleines Menü: Löschen, bei Aufgaben auch Erledigt, bei Notizen Anheften – mit „Rückgängig“ wie gewohnt.
- Beim Wischen zwischen den Reitern folgt der goldene Strich dem Finger, und der neue Reiter gleitet sanft herein.

## 0.84.0 – Wischen zwischen den Reitern

- Seitlich über die Liste wischen wechselt den Reiter, z. B. zwischen Aufgaben und Notizen oder Einträgen und Fotos.

## 0.83.3 – Ruhigere Köpfe, kleiner Raum-Steckbrief

- Bereichs-Reiter sind jetzt unterstrichen statt als Kasten; Aufgaben haben nur noch eine Filterzeile („Erledigte“, Personen).
- Die Schnelleingabe schickt über die Tastatur oder den Haken im Feld ab – kein zweites „+“ mehr.
- Der Raum-Steckbrief ist eine kompakte Karte und verschwindet beim Einrichten; die Schalter unten sind auf hellem Modell lesbar.

## 0.83.2 – Übersichtliches „Zuständig“

- Bei „Zuständig“ stehen nur noch die Leute, die schon Aufgaben haben; alle anderen über „+ Person“.

## 0.83.1 – Kurzschrift verbessert

- „!“ wirkt jetzt auch direkt am Wort („heute!“, „bestellen!“).
- Das Aufgabenfeld ist wieder kurz beschriftet; die Kurzschrift-Hilfe erscheint beim Antippen darunter.

## 0.83.0 – Schneller erfassen

- Aufgaben verstehen Kurzschrift: „Silikon kaufen morgen ! Bad“ setzt Fälligkeit, Priorität und Raum; ein Tipp auf einen Chip nimmt die Erkennung zurück.
- Nach dem Auslesen eines Belegs stehen Betrag, Datum, Händler und Kategorie oben zum Prüfen, mit „Passt – speichern“.
- Die Startseiten-Einstellungen haben eine eigene Seite.

## 0.82.0 – Schnellzugriff nach Wunsch

- Auf der Startseite steht jetzt „Notizen“ im Schnellzugriff statt „3D-Modell“ – ein Tipp, und die Notizen sind offen.
- Welche Kacheln dort stehen und in welcher Reihenfolge, stellst du unter Einstellungen → Startseite → Schnellzugriff ein (bis zu sechs).

## 0.81.1 – Sechs Bereiche statt vieler Bildschirme

- Was zusammengehört, steht jetzt als Reiter nebeneinander: Tagebuch · Fotos, Haus (3D · Pläne), Kosten (Liste · Übersicht · Belege), Aufgaben · Notizen, Kontakte · Gespräche.
- „Dateien“ und die Einzelpunkte im Menü fallen weg; hattest du Notizen oder Gespräche in der Leiste, steht dort jetzt ihr Bereich.

## 0.81.0 – Sechs Bereiche statt vieler Bildschirme

- Was zusammengehört, steht jetzt als Reiter nebeneinander: Tagebuch · Fotos, Haus (3D · Pläne), Kosten (Liste · Übersicht · Belege), Aufgaben · Notizen, Kontakte · Gespräche.
- „Dateien“ und die Einzelpunkte im Menü fallen weg; hattest du Notizen oder Gespräche in der Leiste, steht dort jetzt ihr Bereich.

## 0.80.2 – Mehrere Einträge am Tag

- Mehrere Tagebucheinträge pro Tag sind ausdrücklich möglich: der Plus-Knopf bietet „Weiteren Tagebucheintrag für heute“ an, die Startseite zeigt „Heute 2 Einträge – alle ansehen“.

## 0.80.1 – Heutiger Eintrag eindeutig

- „Tagebuch heute“ und „Fotos von heute“ öffnen zuverlässig den heutigen Eintrag, statt manchmal einen zweiten anzulegen.
- Gibt es heute schon zwei Einträge, sagt die Startseite das und führt zur Liste.

## 0.80.0 – Heute auf der Startseite, Tagebuch schneller

- Startseite: dringende Aufgaben direkt abhaken (mit Rückgängig); in der App steht unter dem Tagebuch „Fotos von heute übernehmen“.
- Tagebuch: zuerst Text und Fotos, der Rest unter „Details“; „Wie beim letzten Mal“ übernimmt Anwesende, Räume, Gewerke und Wetter.

## 0.79.0 – Alles mit einem Tipp erfassen

- Neuer runder Plus-Knopf in der Mitte der unteren Leiste: Tagebuch, Fotos von heute, Beleg, Aufgabe, Notiz oder Gespräch, von überall aus. Ist gerade ein Raum offen, gehört der neue Eintrag gleich dazu.
- Nach einem Anruf oder WhatsApp aus den Kontakten fragt die App, ob du das Gespräch notieren willst – Kontakt, Art und Uhrzeit sind schon eingetragen.

## 0.78.2 – Start ohne Netz

- Die App öffnet sich auch bei schlechtem oder fehlendem Empfang sofort, statt beim Start zu hängen.

## 0.78.1 – 3D: Ansicht nicht mehr abgeschnitten

- „Ansicht“ sitzt jetzt unten an der Geschossleiste und ist immer ganz zu sehen.

## 0.78.0 – Kürzere Formulare, ruhigere 3D-Ansicht

- 3D: Die Geschosse stehen rechts übereinander wie im Haus, unten bleibt nur eine Zeile für Räume, Tragwände und Ansicht.
- Rechnung und Aufgabe zeigen zuerst das Wichtige; der Rest steckt unter „Weitere Angaben“.
- Kurze Hinweise zu Raum antippen und Wischen in der Fotoansicht; Rechnungen kehren nach dem Speichern dorthin zurück, wo sie geöffnet wurden.

## 0.77.0 – Aufgeräumte Einstellungen

- Einstellungen geordnet nach Alltag, Daten und Fortgeschrittenem; das Konto steht am Ende.
- Personen und Rollen lassen sich direkt im Auswahlfenster neu anlegen.
- Die Phase auf der Startseite ist wieder dezent, mit kleinem Pfeil zum Ändern.

## 0.76.2 – Löschen mit Rückgängig, größere Tippflächen

- Aufgaben, Notizen, Kontakte, Einträge, Rechnungen und Pläne lassen sich nach dem Löschen
  zurückholen; Tippen neben ein Formular speichert statt zu verwerfen.
- Größere Knöpfe und Haken, einheitliche Symbole statt Emojis, „Neu“ immer oben rechts.
- Planansicht nicht mehr von der unteren Leiste verdeckt, Belege zeigen den Kategorienamen.

## 0.76.1 – Löschen mit Rückgängig, größere Tippflächen

- Aufgaben, Notizen, Kontakte, Einträge, Rechnungen und Pläne lassen sich nach dem Löschen
  zurückholen; Tippen neben ein Formular speichert statt zu verwerfen.
- Größere Knöpfe und Haken, einheitliche Symbole statt Emojis, „Neu“ immer oben rechts.
- Planansicht nicht mehr von der unteren Leiste verdeckt, Belege zeigen den Kategorienamen.

## 0.76.0 – Löschen mit Rückgängig, größere Tippflächen

- Aufgaben, Notizen, Kontakte, Einträge, Rechnungen und Pläne lassen sich nach dem Löschen
  zurückholen; Tippen neben ein Formular speichert statt zu verwerfen.
- Größere Knöpfe und Haken, einheitliche Symbole statt Emojis, „Neu“ immer oben rechts.
- Planansicht nicht mehr von der unteren Leiste verdeckt, Belege zeigen den Kategorienamen.

## 0.75.4 – Wartung

- Keine sichtbaren Änderungen.

## 0.75.3 – Möbel kommen ins oberste sichtbare Geschoss

- Neue Möbel landen im höchsten Geschoss, das gerade angezeigt wird, nicht mehr im
  Erdgeschoss.

## 0.75.2 – Neue Geräte starten im Plan

- Auf einem frisch eingerichteten Gerät steht der Schalter jetzt auf „Plan“. Räume und
  Modell sind damit gleich der Planung. Bestehende Geräte behalten ihre Einstellung.

## 0.75.1 – Keine Abend-Erinnerung mehr trotz Eintrag

- Nach einem Neustart der App kam die Abend-Erinnerung auch für Tage, die schon einen
  Eintrag hatten. Behoben.
- Aufgaben-Erinnerungen gehen nach einem Neustart nicht mehr verloren.

## 0.75.0 – Protokoll für die Fehlersuche

- Die App schreibt mit, was die Abend-Erinnerung entscheidet, und schickt das Protokoll
  von selbst zur Auswertung.
- Ganz unten in den Einstellungen: „Protokoll“ zum Ansehen, Senden und Kopieren.

## 0.74.4 – Ordnerexport: auch Belege

- Belege werden im Ordnerexport ebenfalls im Original aus der Galerie geholt; PDFs gelten nicht mehr als verkleinert.
- Unter dem Zähler steht, welche Dateien noch verkleinert sind.

## 0.74.3 – Ordnerexport mit mehr Originalen

- Der Ordnerexport sucht die Originale auch für Fotos, die per Kamera oder Auswahl hinzugekommen sind, in der Galerie dieses Handys.
- Die Anzeige trennt jetzt Galerie, Cloud-Original und verkleinerte Cloud-Fassung.

## 0.74.2 – Schneller Start auch im Browser

- Die aufgeräumte Fassung steht jetzt auch in der Webansicht bereit.

## 0.74.1 – Schneller Start

- Die App startet ohne die Prüfungen aus der Umstellung.

## 0.74.0 – Aufgeräumt

- Die Sicherung der Umstellung wird gelöscht; die App prüft beim Start nicht mehr darauf.

## 0.73.2 – Einmalige Umstellung mit Sicherung

- Vorhandene Einträge werden beim ersten Start einmalig umgestellt; vorher legt die App eine Sicherung an.

## 0.73.1 – Umstellung angehalten

- Die einmalige Umstellung der Einträge läuft vorerst nicht; alles andere aus 0.73.0 bleibt.

## 0.73.0 – Alles umbenennen: Phasen, Status und Listen

- In den Voreinstellungen lassen sich jetzt auch Phasen, Status, Prioritäten, Zahlungsarten und Gesprächsarten pflegen – Umbenennen wirkt sofort überall.
- „Zuständig“ wählt aus der Personenliste; der Filter in den Aufgaben zeigt die Personen, die vorkommen.
- Beim ersten Start stellt die App die vorhandenen Einträge einmalig um.

## 0.72.1 – Voreinstellungen auch im Browser

- Das Untermenü „Voreinstellungen“ steht jetzt auch in der Webansicht bereit.

## 0.72.0 – Voreinstellungen in den Einstellungen

- Neues Untermenü „Voreinstellungen“: Personen, Wetter, Kategorien, Bereiche, Rollen und Gewerke selbst pflegen – umbenennen, sortieren, löschen mit Rückgängig.
- Raumnamen und die Zuordnung Bestand → Planung lassen sich direkt in der App ändern und als neue Modellversion veröffentlichen.

## 0.71.0 – Übersichtlichere Maßketten in den Grundrissen

- Maßketten von außen nach innen: Gesamtmaß, Außenwand, anstoßende Wände, dann das Innere der jeweiligen Haushälfte.
- Innentüren und Durchgänge sind jetzt mit ihrer Lage bemaßt; doppelte Ketten und Millimeter-Splitter sind weg.

## 0.70.1 – Möbel im Plan einrichten

- Im 3D-Plan unter „Einrichten“ Möbel einfügen: WC, Dusche, Badewanne, Küche, Sofa, Esstisch, Stühle, Betten, Schränke und mehr.
- Antippen wählt, mit einem Finger ziehen verschiebt, an Wänden rastet es ein; drehen, Maße ändern, kopieren, rückgängig.
- Eigene 3D-Modelle (.glb) lassen sich laden und genauso platzieren.

## 0.69.0 – Zweiteilige Schiebetüren und Durchbrüche

- Schiebetüren können zweiteilig sein, die Blätter gehen nach beiden Seiten auf.
- Durchbrüche ohne Türblatt lassen sich mit eigener Höhe planen.

## 0.68.0 – Schiebetüren im Modell

- Türen können Schiebetüren sein: im 3D halb geöffnet mit Laufschiene, im Plan mit eigenem Symbol.

## 0.67.0 – Kamin übers Dach

- Das 3D-Modell zeigt Kaminköpfe, die durch Spitzboden und Dach bis über den First reichen.

## 0.66.0 – Alle Release Notes in den Einstellungen

- Unter Einstellungen → App zeigt „Alle Release Notes“ eine Liste aller bisherigen Neuerungen.

## 0.65.1 – Phase lässt sich wieder wechseln

- Die Phase auf der Startseite wechselt jetzt zuverlässig; ein Tipp auf eine Phase setzt sie auf „In Arbeit“.

## 0.65.0 – Dach, Dachstuhl und Dachgeschoss einzeln

- Im 3D-Modell lassen sich Dach, Dachstuhl und Dachgeschoss getrennt ein- und ausblenden, dazu die neue Ansicht „Dachstuhl“.
- Das Modell kann jetzt Zangen unter den Mittelpfetten, Wechsel im Dach und den Bretterboden im Spitzboden zeigen.

## 0.64.1 – Mehr Maße am Rand der Grundrisse

- Neue Maßkette an jeder Seite mit allen Wandkanten und Treppen, z. B. die Breite der Holztreppe.
- Sehr kurze Abschnitte bleiben unbeschriftet, damit sich nichts überlagert.

## 0.64.0 – Angepinnte Notizen auf der Startseite

- Angepinnte Notizen erscheinen auf der Startseite; Antippen öffnet die Notiz.
- Ein- und ausblenden und verschieben unter Einstellungen → Startseite.

## 0.63.3 – Zoom im Foto-Tab läuft ruhig

- Beim Zoomen mit zwei Fingern springt das Bild nicht mehr hin und her.

## 0.63.2 – Symbol im Browser-Tab

- Im Browser-Tab erscheint jetzt das App-Symbol.

## 0.63.1 – Menü mit Trennstrich auch in der Webansicht

- Die Menü-Einstellung mit Trennstrich steht jetzt auch in der Webansicht bereit.

## 0.63.0 – Menü mit Trennstrich, Einstellungen aufgeräumt

- Im Menü entscheidet ein Strich statt der Haken: was darüber steht, kommt in die Leiste.
- Menü und Startseite sind in den Einstellungen zugeklappt und öffnen sich per Tippen.

## 0.62.0 – Menü und Startseite selbst einrichten

- Unter Einstellungen → Menü legst du fest, welche bis zu vier Einträge unten in der Leiste
  stehen und in welcher Reihenfolge das Menü sie zeigt.
- Unter Einstellungen → Startseite wählst du, welche Kacheln erscheinen und in welcher
  Reihenfolge.

## 0.61.0 – Sitzfenster im Modell

- Fenster können im 3D-Modell einen tiefen Rahmenkasten bekommen, etwa als Sitzfenster.

## 0.60.1 – Gaube als Fachwerk, kein Flackern mehr

- Die Gaubenfront ist jetzt ein Holzrahmen mit Schwelle, Rähm und Pfosten, die Öffnungen
  dürfen noch unverglast sein.
- Die Seitenwände der Gauben flackern beim Drehen nicht mehr.

## 0.60.0 – Dachstuhl im 3D-Modell

- Das Dach zeigt jetzt den echten Dachstuhl: Sparren, Mittelpfetten mit ihren Stützen und
  die Dachhaut darüber.
- Die Gauben nach Norden und Süden sind Schleppgauben mit 17°, auf die Sparren aufgelegt.

## 0.59.1 – Nordgaube wie gebaut

- Die Gaube zur Gartenseite steht jetzt so im 3D-Modell, wie sie gebaut ist: Front innen
  hinter der Wand, Traufe davor, Dach hinten auf dem Hauptdach aufgelegt.

## 0.59.0 – Gaube nach Norden im 3D-Modell

- Das 3D-Modell kann jetzt eine Schleppgaube zur Gartenseite zeigen, mit flacherem Dach
  und kleinem Überstand.

## 0.58.2 – Keine falsche Warnung beim Import des Stands der Arbeiten

- Beim Import von „Aktuell“ erscheint die Warnung „Räume entfallen“ nicht mehr – Einträge
  hängen nie an Räumen dieses Stands, es geht nichts verloren.

## 0.58.1 – Pläne scharf, Raumkarte sichtbar

- Grundrisse bleiben beim Hineinzoomen scharf.
- Tippt man in einem Plan auf einen Raum, erscheint unten die Raumkarte mit Links zu Einträgen, Fotos, Kosten, Aufgaben und Notizen.

## 0.58.0 – Pläne und Fotos lassen sich zoomen

- Pläne, Fotos und Belege: mit zwei Fingern zoomen, mit einem verschieben, Doppeltipp vergrößert. Dazu Plus- und Minus-Knöpfe.
- PDF-Pläne öffnen in der gleichen Ansicht mit Seitenwechsel und Zoom.

## 0.57.1 – Räume im 3D ohne Linien quer über den Boden

- Räume aus mehreren Teilflächen haben im 3D nur noch ihren Außenumriss, keine Linien
  mehr dort, wo die Teilflächen aneinanderstoßen.

## 0.57.0 – Grundrisse mit Maßketten wie ein Bauplan

- Die 2D-Pläne sehen jetzt aus wie ein Papierplan: Maßketten in cm auf allen vier Seiten,
  Wände mit schwarzer Kontur, leichte Wände dunkel, geschätzte schraffiert.
- Jeder Raum zeigt Fläche und lichte Innenmaße, jedes Fenster und jede Tür Breite/Höhe,
  Fenster zusätzlich die Brüstungshöhe.

## 0.56.2 – Kosten und Belege richtig sortiert

- Kosten und Belege vom selben Tag stehen jetzt zuverlässig nach Eingabe sortiert, das
  zuletzt erfasste oben.

## 0.56.1 – Aufgaben-Erinnerungen kommen pünktlich

- Erinnerungen an Aufgaben kommen jetzt auf die Minute, auch wenn sie lange vorher gestellt
  wurden – bisher konnten sie sich um Stunden verspäten.
- Die Diagnose der Abend-Erinnerung zählt auch die gestellten Aufgaben-Wecker.

## 0.56.0 – Drittes Modell „Aktuell“, Zielzustand heißt jetzt „Plan“

- Neben Bestand und Plan gibt es das Modell „Aktuell“ für den Stand der Arbeiten – im
  3D-Viewer und bei den Grundrissen, zum Herzeigen.
- „Zielzustand“ heißt überall „Plan“.

## 0.55.1 – 3D-Umschalter wechselt nur die Ansicht

- Bestand/Zielzustand im 3D-Viewer schaltet nur die Ansicht um; die Einstellung für die
  Raumnamen in den Formularen bleibt, wie sie ist.

## 0.55.0 – Ein Schalter für Bestand und Zielzustand

- Einstellungen → 3D-Modelle → „Bestand oder Zielzustand“ gilt jetzt für die ganze App:
  3D-Modell und die Raumauswahl in Tagebuch, Kosten, Aufgaben, Notizen und Fotos.
- Der zweite Schalter unter „Räume“ ist weg.

## 0.54.2 – Suche findet Räume unter allen Namen

- Die Suche findet Räume und ihre Einträge jetzt unter Bestands- und Planungsnamen,
  z. B. „Heizung“, „Öllager“ und „Technikraum“ – egal, was unter Räume eingestellt ist.

## 0.54.1 – Aus der 3D-Vorschau zurück zum Import

- „Zurück zum Import“ in der 3D-Vorschau führt direkt zum wartenden Import in den
  Einstellungen – dort lässt er sich veröffentlichen oder verwerfen, ohne neu zu importieren.

## 0.54.0 – Zielzustand mit neuer Nummerierung

- Der Zielzustand zählt neu ab 0.0; ältere Stände heißen jetzt 0.0.23 und 0.0.24.
- Der Knopf „Zielzustand auf Bestand zurücksetzen“ und „Startstand übernehmen“ sind wieder
  weg – beide Modelle liegen in der Datenbank.

## 0.53.0 – Zielzustand neu beginnen

- Einstellungen → 3D-Modelle → „Zielzustand auf Bestand zurücksetzen (v0.0)“ macht den
  Zielzustand zu einer Kopie des aktuellen Bestands – alle Geräte übernehmen ihn.

## 0.52.0 – Raumnamen und Planung wieder da, Startstand aktualisiert

- Die aufgeräumten Raumnamen, der Umschalter Bestand/Planung unter Einstellungen → Räume
  und die Verbesserungen bei Gesprächen und Suche sind wieder in der App.
- „Startstand übernehmen“ bringt jetzt diesen aktuellen Stand in die Datenbank.

## 0.51.0 – Das 3D-Modell kommt nur noch aus der Datenbank

- Einmalig: Einstellungen → 3D-Modelle → „Startstand übernehmen“ tippen, falls angeboten –
  danach haben alle angemeldeten Geräte dasselbe Modell, auch offline.
- 3D-Modell und Grundrisse gibt es nur noch nach der Anmeldung.

## 0.50.0 – Grundrisse folgen dem importierten Modell

- Die 2D-Grundrisse zeigen ein in der App importiertes Modell sofort, auch schon in der
  Vorschau – nicht erst nach dem nächsten Update.
- Das Modell-Export-ZIP enthält jetzt auch die Grundrisse als Bilder.

## 0.49.2 – 3D-Modell exportieren und importieren in der Webansicht

- Export und Import des 3D-Modells sind jetzt auch in der Webansicht da; 0.49.1 kam dort
  nicht an.

## 0.49.1 – 3D-Modell exportieren und importieren auch auf der Website

- Export und Import des 3D-Modells gibt es jetzt auch in der Webansicht, nicht nur in der App.

## 0.49.0 – 3D-Modell exportieren und importieren

- Einstellungen → 3D-Modelle: „Modell exportieren“ gibt ein ZIP mit Anleitung, Hausdateien
  und DXF-Grundrissen, zum Bearbeiten in einer anderen KI, einem Editor oder CAD.
- „Modell importieren“ nimmt die geänderte Datei zurück, prüft sie, baut das Modell auf dem
  Gerät und zeigt die Änderungen und eine Vorschau im 3D, bevor es veröffentlicht wird.

## 0.48.7 – Suche öffnet Gespräche direkt

- Ein Gespräch in den Suchergebnissen öffnet jetzt den Eintrag selbst statt des Kontakts.

## 0.48.6 – Gespräche: Eintrag öffnet sich direkt

- Ein Tipp auf einen Eintrag unter „Gespräche“ öffnet jetzt das Gespräch selbst statt des Kontakts.
- Die Vorschau zeigt bis zu drei Zeilen Text, auch wenn nach dem ersten Wort ein Absatz folgt.

## 0.48.5 – Raumnamen auch ohne Neustart aktuell

- Blieb die App offen, während ein neues Modell ankam, zeigten Tagebuch, Kosten,
  Aufgaben, Notizen und Fotos trotzdem noch die alten Raumnamen – nur das 3D-Modell war
  aktuell. Jetzt ziehen alle Bildschirme gleichzeitig nach.

## 0.48.4 – Neue Raumnamen kommen jetzt auch bei dir an

- Geräte, die die App schon vorher offen hatten, zeigten trotz Update weiter die alten
  Raumnamen (z. B. „WE2“). Das ist jetzt behoben, ohne dass du etwas tun musst.

## 0.48.3 – Raumnamen aufgeräumt

- Namen wie „Essküche (WE2)“ heißen jetzt schlicht „Essküche“; beide Treppenhäuser
  heißen „Treppenhaus“, unterschieden durch das Geschoss.
- Neu in Einstellungen → Räume: Umschalter zwischen „Bestand“ und „Planung“. Werden
  Räume beim Umbau zusammengelegt oder umbenannt (z. B. Heizung und Öllager zu
  Technikraum), bleiben alte Einträge unter dem neuen Namen auffindbar.

## 0.48.2 – Gespräche: verwaiste Einträge lassen sich wieder öffnen

- Wurde ein Kontakt gelöscht, ließen sich seine Gesprächseinträge unter „Gespräche“ nicht
  mehr öffnen. Jetzt geht das wieder, mit der Möglichkeit, den Eintrag einem anderen
  Kontakt zuzuordnen.

## 0.48.1 – Kontakt-Import: alle Telefonnummern

- Kontakte mit mehreren Nummern (z. B. Mobil und Arbeit) übernehmen jetzt beide statt nur
  einer; die zweite Nummer landet in den Notizen.

## 0.48.0 – Neuer Bereich „Gespräche“

- Alle Gesprächsprotokoll-Einträge aller Kontakte an einem Ort, mit Suchfeld, über „Mehr“
  erreichbar. Tippen öffnet den zugehörigen Kontakt.

## 0.47.1 – Kontakt-Import: Feinschliff

- Beim Import ist jetzt nichts vorausgewählt, dafür gibt es ein Suchfeld in der Liste, und
  der Knopf zum Schließen ohne Import heißt jetzt „Abbrechen“.
- Ein Kontakt ohne Namen lässt sich nicht mehr speichern; alte Kontakte ohne Namen zeigen
  jetzt „(ohne Namen)“ an, statt unsichtbar in der Liste zu stehen.

## 0.47.0 – Adressbuch-Import in der App funktioniert jetzt wirklich

- „Aus dem Adressbuch wählen“ ist zurück und liest jetzt direkt vom Gerät (einmalige Frage
  nach der Berechtigung), statt über einen Weg zu gehen, der in der App nie funktionieren
  konnte.

## 0.46.1 – Adressbuch-Import in der App korrigiert

- „Aus dem Adressbuch wählen“ scheiterte in der installierten App immer sofort. Der Knopf
  erscheint dort jetzt nicht mehr, vCard-Datei bleibt dort der Weg zum Import.

## 0.46.0 – Kontakte überarbeitet

- Rollen eines Kontakts: jetzt mehrere möglich, mit „Rolle hinzufügen“ für neue Rollen wie
  beim Tagebuch.
- Kontakte lassen sich aus dem Adressbuch oder per vCard-Datei importieren; die
  Adressbuch-Auswahl zeigt jetzt eine Meldung statt scheinbar nichts zu tun, wenn sie
  fehlschlägt.
- Neu: Gesprächsprotokoll je Kontakt – datierte Einträge statt Fließtext in den Notizen.

## 0.45.1 – Nur Aufräumen

- An der Bedienung ändert sich nichts.

## 0.45.0 – Versionsauswahl vereinfacht

- Der Abschnitt „App“ in den Einstellungen zeigt jetzt nur noch die neueste Fassung zum
  Nachholen, mit ihren Hinweisen. Eine bestimmte andere Fassung auszuwählen ist raus, weil
  Android eine ältere ohnehin nicht annimmt.

## 0.44.0 – Nur Aufräumen

- An der Bedienung ändert sich nichts. Interne Notizen richtiggestellt.

## 0.43.0 – Nur Aufräumen

- An der Bedienung ändert sich nichts. Ein Versuch, ältere Fassungen einfacher zu
  installieren, hat sich als nicht umsetzbar herausgestellt und wurde zurückgenommen.

## 0.42.0 – Versionswahl warnt vor Downgrades

- Die Versionswahl in den Einstellungen sagt jetzt an, wenn die gewählte Fassung älter ist
  als die installierte: Android verweigert das grundsätzlich, ganz gleich mit welchem
  Schlüssel signiert wurde. Nur ein einmaliges Deinstallieren hilft dann weiter.

## 0.41.0 – Fester Signaturschlüssel für Debug-Fassungen

- Alle Debug-Fassungen dieser App verwenden jetzt denselben Signaturschlüssel, auch über
  verschiedene Entwicklungszweige hinweg.

## 0.40.0 – Version von Hand installieren

- Neuer Abschnitt in den Einstellungen: die neueste Fassung lässt sich dort nachträglich
  holen, auch nachdem „Später“ getippt wurde.
- In der App kann dort außerdem gezielt eine andere veröffentlichte Fassung gewählt und
  installiert werden, jeweils mit den Hinweisen dazu.

## 0.37.2 – Gedrehte Fotos aus der Tagesgalerie behoben

- Fotos, die über „Fotos vom &lt;Datum&gt;“ ausgewählt wurden, landeten oft um 90° gedreht
  im Tagebuch. Das ist jetzt korrigiert.

## 0.37.1 – Nur Aufräumen

- An der Bedienung ändert sich nichts. Interne Notizen richtiggestellt.

## 0.37.0 – Fehlerprotokoll für die ganze App

- Das Protokoll aus der Kamera-Fehlersuche ist jetzt allgemein: jede Stelle der App kann
  hineinschreiben, es übersteht Abstürze und Neustarts.
- Unbehandelte Fehler landen automatisch darin. Auf dem Telefon gibt es keine Konsole, also
  ist das der einzige Weg, hinterher zu sehen, was schiefging.

## 0.36.0 – Kamera zurück auf Standard

- Kamera-Abschnitt aus den Einstellungen entfernt, nachdem die Fehlersuche abgeschlossen war.
  Der Foto-Knopf öffnet wieder die Systemkamera.
- Code und Messergebnisse bleiben im Projekt, falls die Frage je wieder aufkommt.

## 0.35.0 – Rückkamera: Untersuchung abgeschlossen

- Ergebnis: Die Rückkamera besteht aus drei Linsen, eine davon ist defekt, und sie lässt sich
  von einer App nicht umgehen. Für Fotos bleibt der Weg über Systemkamera oder Expert RAW und
  die Galerie-Auswahl im Eintrag.

## 0.34.0–0.34.4 – Diagnose für die Rückkamera

- Prüflauf, der alle Kameras des Geräts durchtestet, mit Bericht zum Einschicken.
- Der Bericht liegt in einer Datei statt im Speicher der App und übersteht deshalb auch einen
  Neustart des Geräts.

## 0.33.0–0.33.2 – Kamera-Prüfung, zurückgenommen

- Ein Prüflauf hat das Telefon neu gestartet und wurde sofort wieder entfernt.

## 0.32.0–0.32.5 – Versuche an der Rückkamera

- Mehrere Anläufe, die Rückkamera über einen anderen Weg anzusprechen. Ohne Erfolg, siehe
  0.35.0.
- Nebenbei behoben: Die Kamera-Ansicht lief nach einem Abbruch mit eingefrorenem Bild weiter,
  und eine veraltete Linsen-Kennung führte zu „Gerät nicht gefunden“ statt zu einem neuen
  Versuch.

## 0.31.3–0.31.4 – Kamera-Ansicht, kleine Korrekturen

- Bricht die Verbindung ab, zeigt die Ansicht das an, statt ein totes Bild stehen zu lassen.

## 0.31.2 – Kamera-Diagnose

Die gefundenen Linsen bleiben jetzt gespeichert; „Kameras suchen“ ist nur noch nötig, wenn
sich etwas geändert hat. Unter Einstellungen → Kamera gibt es „Kamera testen“, das die
Kamera-Ansicht direkt öffnet und das Testbild anzeigt, sowie eine Diagnose, die jeden Schritt
beim Öffnen der Kamera protokolliert – auch dann, wenn die App dabei abstürzt. Der Text lässt
sich mit einem Tippen kopieren.

Dazu zwei Versuche gegen den Absturz der Rückkamera: Zoom und Fokus lassen sich festhalten,
damit die logische Kamera nicht auf die defekte Linse umschaltet. Die Kamera-Ansicht zeigt
unten eine Statuszeile, ob die Linse gerade Bilder liefert.

## 0.31.1 – Eigene Kamera-Ansicht

Unter Einstellungen → Kamera lässt sich jetzt eine App-eigene Kamera-Ansicht einschalten, die
eine fest gewählte Linse direkt anspricht, statt die Systemkamera zu öffnen. Hilfreich, wenn
die Systemkamera beim Start abstürzt, weil sie eine defekte Linse prüft.

## 0.31.0 – Notizen

Neuer Bereich „Notizen“ für kurze Gedanken zwischendurch, ohne Fotos oder Termin. Eine
Notiz kann einem oder mehreren Räumen zugeordnet und angeheftet werden; angeheftete
Notizen stehen oben in der Liste. Der Raum-Bildschirm im 3D-Modell zeigt jetzt auch die
Zahl der Notizen zu diesem Raum, und die Suche findet Notizen mit.

## 0.30.8 – Dringende Aufgaben öffnen

Dringende Aufgaben auf dem Startbildschirm sind jetzt antippbar und öffnen direkt die
passende Aufgabe.

## 0.30.7 – Aufgaben erinnern direkter

Aufgaben-Erinnerungen werden beim Speichern jetzt sofort auf dem Gerät gestellt oder
gelöscht, statt nur auf den nächsten Listenabgleich zu warten. Wenn Android die Aktion
„Erledigt“ nicht registrieren kann, kommt die Erinnerung trotzdem.

Wenn für Aufgaben noch keine Benachrichtigungs-Erlaubnis da ist, fragt die App beim
Speichern einer Aufgabe mit Erinnerung direkt danach.

## 0.30.6 – Tagebuch noch leiser

Der Fotobutton für das aktuelle Datum ist wieder sichtbar. „Original sichern“ ist jetzt
ein kleiner Inline-Schalter, und die automatisch gesetzte Phase erscheint nur noch als
dezente Infozeile statt wie ein nicht bedienbares Auswahlfeld.

Der normale Galerie-Knopf bleibt daneben erhalten, wenn du Fotos außerhalb des aktuellen
Tages auswählen willst.

## 0.30.5 – Phase automatisch, Original als Schalter

Im Tagebuch ist die Bauphase jetzt nur noch ein automatisch gesetztes Info-Tag. Gewerke
wählst du weiterhin bewusst aus. „Original sichern“ ist kein großer Aktionsknopf mehr,
sondern ein kleiner Schalter neben den Fotoaktionen.

## 0.30.4 – Tagebuchformular ruhiger

Der Tagebuch-Editor zeigt weniger dauerhafte Chip-Reihen. Wetter ist jetzt ein kompaktes
Auswahlfeld, und „Anwesend“ öffnet erst bei Bedarf eine Liste; Räume und Gewerke bleiben
weiter gezielt auswählbar.

## 0.30.3 – Fotos nach Bauphase

Die Fotos-Ansicht gruppiert Bilder jetzt nach der Bauphase ihres Tagebuch-Eintrags. Damit
hilft die Phase beim Wiederfinden, ohne dass Fotos selbst gepflegt werden müssen. Über den
kleinen Umschalter kannst du weiterhin zur Monatsansicht zurück.

## 0.30.2 – Phase dezent wechseln

Die aktuelle Bauphase bleibt im Startbild nur eine kleine Zeile im Hausbild. Du kannst sie
jetzt dort antippen und bei Bedarf wechseln; neue Tagebuch-Einträge und Aufgaben hängen
dann automatisch an der aktuellen Phase, ohne dass dafür eine zusätzliche Übersichtskarte
auf dem Startscreen liegt.

## 0.30.1 – CSV nur im Browser

Der CSV-Knopf in den Kosten erscheint nur noch im Browser. In der App-Version wird er
ausgeblendet, weil der direkte Browser-Download dort nicht zuverlässig funktioniert.

## 0.30.0 – Fotos auswählen und weiterschreiben

In der Tagesgalerie kannst du mehrere Fotos markieren und mit „Hochladen“ gemeinsam
übernehmen. Der Dialog schließt sofort. Im Editor erscheinen zuerst die Vorschaubilder;
kleine Ladekreise zeigen, welche Fotos noch vorbereitet werden oder auf den Upload warten.
Du kannst dabei weiterschreiben. Sobald die Fotos lokal übernommen sind, lässt sich der
Eintrag speichern, während der Upload im Hintergrund weiterläuft, auch nach einer Offline-Pause.

## 0.29.11 – Tagebuch merkt Entwürfe

Ein angefangener neuer Tagebuch-Eintrag bleibt jetzt als Entwurf auf dem Gerät erhalten,
wenn du zurückgehst oder die App verlässt. Im Editor gibt es dafür einen eigenen Knopf
„Verwerfen und schließen“, wenn der angefangene Text wirklich weg soll.

## 0.29.10 – Tagebuch ohne Wolfgang-Schablone

Der Text im neuen Tagebuch-Eintrag schlägt nicht mehr jeden Tag dieselbe konkrete Arbeit vor.
Stattdessen wechseln neutrale Schreibanstöße, die nichts behaupten und nur helfen sollen,
den Tag schnell festzuhalten.

## 0.29.9 – Tagebuch erinnert genauer

Wenn du einen Tagebuch-Eintrag speicherst, löscht die App den Wecker für diesen Tag jetzt
sofort direkt auf dem Gerät, ohne auf die Serverbestätigung zu warten. Zusätzlich wartet
die Abend-Erinnerung beim Start, bis die Tagebuchdaten wirklich geladen sind, bevor sie
neue Wecker stellt.

Änderungen an der Uhrzeit werden jetzt sofort übernommen. Die Einstellungen hören live auf
das Nutzerprofil, sodass Statuszeile und gestellte Erinnerung nicht mehr auf der alten Zeit
stehen bleiben.

## 0.29.8 – Jeder Branch baut

Pushes von Entwicklungsbranches starten jetzt ebenfalls die Prüfungen, den Seiten-Deploy und den
APK-Build. Damit kommt eine neue Fassung nicht erst nach dem Merge an.

## 0.29.7 – Aufgaben erinnern dich

Aufgaben haben jetzt ein Feld „Erinnerung“. In der App stellt das Telefon dafür eine
Benachrichtigung; direkt in der Benachrichtigung gibt es die Aktion „Erledigt“, mit der
die Aufgabe abgeschlossen wird. Am Laptop lässt sich der Zeitpunkt ebenfalls eintragen,
die zuverlässige Erinnerung kommt aber über die Android-App.

## 0.29.6 – Editoren laden sauber neu

Beim Prüfen der anderen Formulare wurden zwei verwandte Stellen aufgeräumt: Kontakte speichern
jetzt ebenfalls über „Fertig“ im Formular-Kopf, und der Tagebuch-Editor lädt beim Wechsel auf
einen anderen Eintrag sicher den richtigen Datensatz.

## 0.29.5 – Aufgaben bleiben erledigt

Wenn du eine Aufgabe abhakst und direkt danach öffnest, bleibt sie im Formular jetzt auch
wirklich auf „Erledigt“. Der „Fertig“-Knopf oben im Aufgabenformular speichert nun ebenfalls,
statt die Änderungen nur zu schließen.

## 0.29.4 – Einstellungen übersichtlicher

Erklärungen zu Fotos, Beleg-Auslesen, Export und 3D-Modellen öffnest du jetzt über das
Fragezeichen. Beim Beleg-Auslesen siehst du nur die Einstellungen des gewählten Verfahrens;
bei „Automatisch“ kannst du Gemini und Claude einzeln aufklappen. Deine hinterlegten Werte bleiben erhalten.

Der Ordnerexport erscheint nur noch in der App, der Archiv-Export nur im Browser.
Warnungen, der Erinnerungsstatus und wartende Uploads bleiben direkt sichtbar.

## 0.29.3 – ML Kit nur, wo es das gibt

Beim Beleg-Auslesen stand „Nur ML Kit“ auch im Browser zur Wahl, obwohl das nur auf dem Gerät
läuft – im Browser hätte die Auswahl nie einen Beleg gelesen. Die Option erscheint jetzt nur
noch in der App-Version.

## 0.29.2 – Archiv-Export nur, wo er auch geht

Den Knopf für „Archiv erstellen“ gab es bisher auch dort, wo er nie funktionieren konnte –
am Handy hätte das ganze Archiv in den Arbeitsspeicher gepasst haben müssen. Jetzt zeigt die
Einstellungsseite dort von vornherein nur den Hinweis, das Archiv am Laptop zu erstellen –
genauso, wie es der Export in einen Ordner schon für die App-Version macht.

## 0.29.1 – Plus bei Aufgaben öffnet das Formular

Steht kein Text im Eingabefeld, öffnet das Plus jetzt das Formular für eine neue Aufgabe,
statt scheinbar nichts zu tun. Steht schon ein Titel da, legt das Plus die Aufgabe wie
bisher direkt an.

## 0.29.0 – Neue Aufgabe im gefilterten Raum

Wenn du bei Aufgaben nach einem Raum gefiltert hast und über das Plus eine neue Aufgabe
angelegt hast, verschwand sie sofort wieder aus der Liste – sie war zwar gespeichert, aber
keinem Raum zugeordnet. Jetzt landet sie im gerade gefilterten Raum.

## 0.28.7 – Dateien gemeinsam geöffnet

Fotos, Belege und Pläne findest du jetzt gesammelt unter „Dateien“. Die drei Bereiche bleiben
jeweils eigene Ansichten, sind aber vom Menü aus mit einem Tipp erreichbar.

## 0.28.6 – PDF-Belege wirklich öffnen

PDF-Belege zeigen jetzt ihren Inhalt statt nur des Schriftzugs „PDF“. In der Vollbildansicht
kannst du durch die Seiten blättern, sie vergrößern und den Ausschnitt verschieben. Auch
direkt in einer Rechnung öffnet ein Tipp auf den angehängten Beleg die Ansicht.

Bereits auf dem Gerät gespeicherte Belege lassen sich ohne Netz ansehen. Ist eine Datei
nicht verfügbar oder nicht lesbar, erscheint eine Fehlermeldung mit „Erneut versuchen“.

## 0.28.5 – Belege nicht doppelt ablegen

Beim erneuten Auswählen einer bereits bekannten Belegdatei wird keine weitere Kopie
hochgeladen. Gehört sie schon zu einer Rechnung, kannst du diese direkt öffnen, statt
dieselben Kosten noch einmal anzulegen. Ein noch nicht zugeordneter Beleg wird wiederverwendet.

Die Rechnung lässt sich erst speichern, wenn das Belegfoto angehängt und das Auslesen
abgeschlossen ist. Dadurch geht die Verbindung zum Foto nicht mehr verloren, wenn die
Verarbeitung länger dauert. Ohne Verbindung wartet das Speichern nicht mehr unbegrenzt
auf den Server; die Synchronisierung läuft später weiter.

## 0.28.3 – Neue Übersicht: alle Belege an einem Ort

Unter „Mehr“ gibt es jetzt „Belege“: eine Liste aller eingescannten Rechnungen und Quittungen,
neueste zuerst, mit Vorschaubild, Händler, Datum und Betrag. Ein Tipp öffnet den Beleg in
groß – Foto oder PDF – und von dort geht es direkt zum passenden Kosten-Eintrag. Über dem
Suchfeld steht die Summe der gerade sichtbaren Belege, gefiltert werden kann nach Händler,
Kategorie oder Rechnungsnummer.

## 0.28.2 – Erinnerung repariert, und Belege kann jetzt auch Gemini lesen

Die Diagnose aus der vorigen Fassung hat den wahren Grund gezeigt: Die App hat den
Benachrichtigungsteil des Telefons nie erreicht – noch bevor es um Erlaubnis oder Uhrzeit
ging. Sie holte ihn auf einem Umweg, der im App-Fenster nicht ankommt. Jetzt nimmt sie
denselben direkten Weg, über den auch der Galerie-Zugriff und das Beleg-Auslesen laufen,
und der funktioniert hier seit jeher.

Neu beim Beleg-Auslesen: **Gemini** steht als zweite Online-Möglichkeit neben Claude. In den
Einstellungen unter „Beleg-Auslesen“ gibt es jetzt für beide je ein Feld für den Schlüssel
und eines für das Modell; oben wählst du, was benutzt werden soll. „Automatisch“ nimmt der
Reihe nach ML Kit auf dem Gerät, dann Gemini, dann Claude – das erste, für das ein Schlüssel
hinterlegt ist. Beide bekommen wortgleich dieselbe Frage gestellt und ihre Antwort wird
gleich streng geprüft, damit derselbe Beleg nicht je nach Einstellung einen anderen Betrag
ergibt. Die Schlüssel bleiben auf dem Telefon.

## 0.27.0 – Die Erinnerung geht jetzt wirklich raus

In der vorigen Fassung passierte beim Antippen der beiden Knöpfe schlicht nichts. Drei
Gründe, alle behoben.

Der wichtigste: Benachrichtigungen brauchen unter Android ein eigenes kleines Symbol für
die Statusleiste. Fehlt es, wirft das Telefon die Meldung wortlos weg – keine Fehlermeldung,
kein Hinweis, nichts. Das Symbol gibt es jetzt, und der Build bricht ab, falls es je wieder
fehlt. Die Testbenachrichtigung ging außerdem den Umweg über einen Wecker und blieb dabei in
der Stromsparbremse hängen; sie wird jetzt direkt angezeigt. Und wenn das Telefon auf eine
Anfrage gar nicht antwortet, sagt der Knopf das nach ein paar Sekunden, statt still zu
bleiben.

Neu ist unter „Abend-Erinnerung“ die aufklappbare Zeile **Diagnose**. Dort steht schwarz auf
weiß, was das Telefon gerade tut: ob es die Erlaubnis erteilt hat, ob es die Weckzeit auf die
Minute einhalten darf und wie viele Wecker wirklich gestellt sind. Falls doch wieder etwas
klemmt, steht dort, woran es liegt.

## 0.26.0 – Die Abend-Erinnerung kommt jetzt auch ohne Netz

Die Erinnerung, abends einen Tagebucheintrag zu schreiben, wartete bisher auf einen Server –
und der kam nie. Jetzt stellt das Telefon sie selbst, wie einen Wecker: Es weiß, wann du
erinnert werden willst, und es weiß aus dem eigenen Speicher, ob für heute schon ein Eintrag
steht. Funk, WLAN oder Flugmodus spielen dabei keine Rolle mehr.

Einschalten in den Einstellungen unter „Abend-Erinnerung“: Haken setzen, Uhrzeit wählen,
einmal „Benachrichtigungen erlauben“ antippen. Darunter steht im Klartext, wann die nächste
Erinnerung kommt, und „Testbenachrichtigung“ zeigt sofort, wie sie aussieht. Ein Tipp auf die
Meldung öffnet direkt den neuen Eintrag. Wer den Eintrag schon geschrieben hat, wird an
diesem Abend nicht mehr behelligt.

Am Laptop im Browser geht das nur eingeschränkt: dort erinnert die App, solange sie offen
ist. Zuverlässig ist die Erinnerung in der App auf dem Telefon.

## 0.25.0 – Das Update installiert jetzt wirklich die neue Fassung

Wer in der App auf „Installieren“ getippt hat, bekam unter Umständen die Fassung
installiert, die schon drauf war – und die App startete danach unverändert neu. Grund war
ein Wettlauf: die Webseite mit der Ankündigung steht anderthalb Minuten nach einer
Änderung, die App-Datei zum Installieren erst nach dreien. Wer schnell war, lud die alte
Datei.

Die Ankündigung nennt jetzt die App-Datei genau dieser Fassung statt „die neueste“, und
sie erscheint erst, wenn die Datei auch fertig ist. Fehlt sie trotzdem einmal, sagt das
Banner das – und schaltet sich von selbst frei, sobald sie da ist.

## 0.24.0 – Eine Fotogalerie, und das 3D-Modell merkt sich die Ansicht

Neu ist der Bildschirm „Fotos“: alle Bilder nach Monaten, Fotos und Belege getrennt
filterbar, Tippen öffnet sie groß mit Wischen von Bild zu Bild. Die Kachel „Fotos“ im
Raumfenster des 3D-Modells führt direkt in die Bilder dieses Raums.

Diese Kachel zeigte bisher übrigens fast immer null. Ein Foto merkt sich selbst keinen
Raum – der steht am Tagebucheintrag oder am Beleg, an dem es hängt. Genau so wird jetzt
gezählt, und deshalb stehen dort auf einmal Zahlen.

Und das 3D-Modell fängt nicht mehr bei jedem Besuch von vorn an. Kameraposition,
sichtbare Geschosse, Tragwände, Raum-Anzeige und der geöffnete Raum sind beim Zurückkommen
noch so, wie sie beim Verlassen waren – auch nach einem Wechsel zwischen Bestand und
Zielzustand und nachdem die App zwischendurch zu war.

## 0.23.0 – Zwei Anzeigen, die am Telefon nicht lesbar waren

Die Upload-Liste hinter dem Punkt oben rechts öffnete sich bisher verschoben: man sah
nicht, welche Datei eigentlich aussteht. Sie sitzt jetzt dort, wo sie hingehört, am
unteren Rand und vollständig lesbar. Dasselbe galt für jedes Fenster, das aus der
Kopfzeile heraus aufgeht.

Im 3D-Modell verschwand die Kachelleiste eines Raums – Einträge, Fotos, Kosten, offene
Aufgaben – halb hinter der Navigationsleiste. Raumfenster und Schaltflächen stehen jetzt
übereinander statt übereinander gelegt, und die Kacheln bleiben auch bei vierstelligen
Beträgen in der Zeile.

## 0.22.0 – Suchergebnisse nach Bereichen, und Klarheit bei den Uploads

Die Suche sortiert ihre Treffer jetzt nach Bereichen: erst Tagebuch, dann Kosten, dann
Aufgaben – je nachdem, wo das Gesuchte am besten passt. Jeder Bereich zeigt die fünf
besten Treffer, der Rest ist einen Tipp entfernt.

Der Punkt oben rechts lässt sich antippen und zeigt endlich, was er meint: welche Datei
noch nicht im Speicher liegt, seit wann, und woran es zuletzt gescheitert ist. Von dort
aus geht „Jetzt versuchen“ oder „Verwerfen“.

Dazu ein hartnäckiger Fehler weniger: Eine einzige hängende Verbindung konnte die
Warteschlange dauerhaft blockieren – das Foto war längst hochgeladen, die Anzeige stand
trotzdem tagelang auf „1 wird geladen“ und auch der Knopf half nicht mehr. Uploads haben
jetzt ein Zeitlimit, und eine Datei, deren Foto gelöscht wurde, verschwindet mit ihm.

## 0.21.0 – Eine Suche über alles

Neu ist ein Suchbildschirm, der alles auf einmal durchsucht: Tagebuch, Kosten und Belege,
Aufgaben, Kontakte samt ihren Notizen, Gewerke, Phasen, Räume und Pläne. Zu finden über
„Mehr“, oder gleich über das Suchfeld auf der Startseite.

Gesucht wird so, wie man tippt: „putz“ findet auch „Innenputz“, Umlaute sind egal, und
Beträge („89,90“) und Daten („13.09“, „September“) zählen mit. Ein Tagebucheintrag ist
auch über den Namen des Raums zu finden, mit dem er verknüpft ist, und ein Beleg über den
Text, den die App vom Foto gelesen hat.

# Körperblick – Design

Stand: 30.12.2026 · Status: **von Martina freigegeben am 30.12.2026** · «Körperblick» ist ein Arbeitsname.

Kennzeichnung: **[M]** = von Martina entschieden, **[V]** = Vorschlag von Claude, kann geändert werden.

## Worum es geht und warum

Eine App für die Meta Quest 3 zum Thema «menschlicher Körper». Schülerinnen und Schüler schauen eine echte Person an und sehen an deren Körper Organe, Muskeln und Abläufe. Sie können hineinzoomen, Teile antippen und Erklärungen hören. **[M]**

Angenommener Grund: Was im Körper unsichtbar ist, wird am echten Menschen begreifbar, auch ohne viel Lesen. **[V]**

## Ziele

- Körperteile und Körperfunktionen erscheinen im echten Raum an einer echten Person. **[M]**
- Teile sind beschriftet. Beim Antippen wird der Name gesprochen. **[M]**
- Ein Infoknopf erklärt Abläufe mündlich. **[M]**
- Zoomen an Ort und Stelle. Teile werden nicht oder nur minim herausgelöst. **[M]**
- Die Stufe ist einstellbar. Auf keiner Stufe gibt es lateinische Namen. **[M]**
- Auch ohne zweite Person und ohne Brille nutzbar. **[V]**

## Nicht-Ziele

- Die Organe folgen der Person nicht automatisch, wenn sie sich bewegt. **[M]** Der Aufbau soll einen späteren Versuch damit aber nicht verhindern. **[V]**
- Kein Quiz, keine Konten, keine Speicherung von Resultaten. **[V]**
- Keine medizinische Genauigkeit für die einzelne Person: Gezeigt wird ein Durchschnittsmodell, nicht ihr wirkliches Körperinneres. **[V]**

## Anti-Ziele (wäre ein Misserfolg, auch wenn es technisch läuft) [V]

- Das Anpassen ist so umständlich, dass die Lektion daran scheitert.
- Organe schweben sichtbar vor der Person, statt im Körper zu wirken.
- Die Ansicht wirkt blutig oder macht Angst.
- Die Person wird blossgestellt. An einer echten Person werden nie Geschlechtsorgane gezeigt.

## Rahmenbedingungen

- Meta Quest 3, Quest-Browser, WebXR `immersive-ar`. Gleiche Technik wie Rechentraining: HTML/CSS/JavaScript ohne Build-Schritt, Three.js, Service Worker mit `VERSION`.
- Das Kamerabild wird von der App weder gelesen noch gespeichert noch gesendet. Die Brille blendet es selbst ein.
- Schweizer Rechtschreibung (ss statt ß), Sprache Hochdeutsch.
- Code-Kommentare auf Englisch.

## Erwogene Lösungswege

1. **Einmal anpassen, im Browser.** Zuverlässig, per Link startbar. Bewegt sich die Person, muss man neu anpassen. **Gewählt [M].**
2. **Automatisch folgen, im Browser.** Am eindrücklichsten. Der Browser liefert aber keine Kameralage, Organe könnten verrutschen oder nachhinken. Zurückgestellt.
3. **Installierte Quest-App.** Besserer Kamerazugriff, aber grösserer Aufwand, Installation auf jeder Brille, keine Version ohne Brille. Verworfen.

## Ablauf

### Startseite

- **Stufe:** Einfach / Mittel / Genau.
- **Thema:** zuerst nur Verdauung. Weitere Themen erscheinen erst, wenn sie fertig sind.
- **Ansicht:** *An einer Person* (Brille), *Figur im Raum* (Brille), *Am Bildschirm*.
- Die Auswahl steht im Link, wie beim Rechentraining. Sonst wird nichts gespeichert.

### Anpassen an die Person [V]

Die Person steht ruhig, schaut zur Betrachterin oder zum Betrachter, die Arme hängen leicht abgespreizt. Alles geschieht mit dem Zeigestrahl, ohne Berührung:

1. **Boden zwischen den Füssen** anzielen. Das legt fest, wo die Person steht. Gedacht wird dort eine senkrechte Fläche, die zur Brille zeigt; die nächsten Punkte liegen auf ihr.
2. **Scheitel** anzielen: ergibt die Körpergrösse.
3. **Beide Schultern** anzielen: ergibt Schulterhöhe und Breite. Welche zuerst kommt, ist egal.

Danach erscheint ein durchsichtiger Umriss. Feinanpassung mit den Daumensticks: verschieben, drehen, breiter/schmaler, Rumpf höher/tiefer. Dann «Passt».

- Kinder haben andere Proportionen als das erwachsene Modell. Beine, Rumpf und Kopf werden deshalb getrennt und mit fliessenden Übergängen angepasst, nicht mit einem einzigen Faktor. Die Hüfthöhe wird aus Grösse und Schulterhöhe geschätzt.
- Unplausible Punkte (z. B. Schulter über Scheitel) führen zu einem kurzen gesprochenen Hinweis und einer Wiederholung des Punkts.
- «Neu anpassen» ist jederzeit erreichbar.
- Wird die Ansicht der Brille neu zentriert (`reset`), rechnet die App die Lage um. Geht das nicht, fordert sie zum Neuanpassen auf.

### Betrachten

- Hinter den Organen liegt ein weiches, dunkles «Fenster» in Körperform. So wirken sie im Körper statt davor.
- Man darf um die Person herumgehen.
- **Antippen:** Der Teil leuchtet auf, sein Schild erscheint mit einer Linie, der Name wird gesprochen.
- Schilder drehen sich zur Brille und überdecken sich nicht. Ohne Auswahl sind nur die Hauptteile der Stufe beschriftet.

### Zoomen an Ort und Stelle [M]

- Der gewählte Teil wächst um seine eigene Mitte, stufenlos bis etwa vierfach. Die Mitte bleibt an ihrem Platz im Körper.
- Direkt verbundene Teile wachsen mit (z. B. Speiseröhre – Magen – Zwölffingerdarm), damit nichts auseinanderreisst. Die übrigen Teile werden blass.
- Nur wenn ein Teil verdeckt ist, rückt er ein wenig nach vorne, höchstens etwa 10 cm. Zuerst wird das Verdeckende durchsichtig gemacht.
- «Zurück» stellt die echte Grösse wieder her.
- Der echte Mensch im Kamerabild wird nicht mitvergrössert. Das kann die Brille im Browser nicht.

### Infoknopf

- Startet den Ablauf als Animation mit gesprochener Erklärung. Pause, Weiter und Nochmals sind möglich.
- Jeder Schritt hat einen Satz oder wenige Sätze, einen hervorgehobenen Teil und eine Bewegung. Der nächste Schritt beginnt, wenn die Stimme fertig ist.
- Ist ein Teil ausgewählt, erklärt der Infoknopf diesen Teil. Sonst erklärt er den ganzen Ablauf.

## Stufen

| | Einfach | Mittel | Genau |
|---|---|---|---|
| Teile | die wichtigsten | alle wichtigen Organe | auch kleinere Teile |
| Sätze | sehr kurz, ein Gedanke | kurz, mit Zusammenhang | ausführlicher, mit Begründung |

Die Bedienung ist auf allen Stufen gleich.

**Wortwahl:** nur deutsche Namen, z. B. Zwölffingerdarm, Hauptschlagader, Oberschenkelknochen, Armbeuger. Nicht: Duodenum, Aorta, Femur, Bizeps.

## Erstes Thema: Verdauung

| Teil | Einfach | Mittel | Genau |
|---|---|---|---|
| Mund (Zähne, Zunge) | ✓ | ✓ | ✓, Zähne und Zunge einzeln |
| Speicheldrüsen | | | ✓ |
| Speiseröhre | ✓ | ✓ | ✓ |
| Magen | ✓ | ✓ | ✓, mit Magenschleimhaut |
| Leber | | ✓ | ✓ |
| Gallenblase | | ✓ | ✓ |
| Bauchspeicheldrüse | | ✓ | ✓ |
| Dünndarm | ✓ | ✓ | ✓, Zwölffingerdarm einzeln |
| Dickdarm | ✓ | ✓ | ✓, Blinddarm einzeln |
| Enddarm und After | ✓ | ✓ | ✓ |

**Ablauf:** kauen → schlucken → im Magen kneten → im Dünndarm Nährstoffe ins Blut aufnehmen → im Dickdarm Wasser entziehen → Rest ausscheiden. Ein farbiger Speisebrei wandert sichtbar durch die Organe. Magen und Darm bewegen sich leicht.

Alle Texte liegen in einer Datei, damit Martina sie lesen und ändern kann, **bevor** Aufnahmen entstehen.

## Weitere Themen (je eigener Schritt, nach dem ersten Test)

1. **Herz-Kreislauf:** Herz schlägt, Blut fliesst durch Lungen- und Körperkreislauf.
2. **Skelett und Muskeln:** Knochen und grosse Muskeln; Beugen und Strecken am Arm.
3. **Atmung und weitere Organe:** Lunge, Nieren, Blase, Gehirn.
4. **Immunsystem:** Milz, Thymusdrüse, Lymphknoten; Abwehrzellen fangen Viren.
5. **Fortpflanzung und Schwangerschaft (möglicher Zusatzteil) [M]:** Nur hier wählt man das Geschlecht der Figur. Dann erscheinen die Geschlechtsorgane und Vorgänge wie die Schwangerschaft.
   - Nur an der Figur, nicht an einer echten Person. **[V]**
   - Sachliche, schematische Darstellung. Das Thema ist standardmässig ausgeblendet und wird von der Lehrperson eingeschaltet. **[V]**
   - Mögliche Quelle für die weiblichen Organe: Human Reference Atlas (CC BY 4.0), laut Beschreibung mit Teilen zu Plazenta und Nabelschnur. Noch zu prüfen. Das wachsende Kind müsste separat beschafft oder schematisch gebaut werden.

Für Lymphknoten, Mandeln und Knochenmark fanden sich in den Teilelisten des 3D-Modells keine Einträge. Sie werden als einfache Formen selbst gebaut, ebenso Viren und Abwehrzellen.

## 3D-Modell

- **Quelle:** BodyParts3D 4.0, Datenbank der japanischen Forschungsorganisation ROIS. Lizenz CC BY 4.0, Veröffentlichen und Bearbeiten ist erlaubt.
- **Pflichtangabe in der App:** «BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International», dazu ein Hinweis auf unsere Änderungen.
- **Dateien:** `isa_BP3D_4.0_obj_99.zip` (143 MB; u. a. Zähne, Speicheldrüsen) und `partof_BP3D_4.0_obj_99.zip` (65 MB; u. a. Dünn- und Dickdarm) von dbarchive.biosciencedbc.jp. Nur die benötigten Teile kommen verkleinert ins Projekt.
- **Die Figur in der App hat kein Geschlecht. [M]** Der Umriss wird selbst gestaltet: glatt, ohne Gesichtszüge, Brust oder Geschlechtsmerkmale, mit ausgeglichenen Schultern und Hüften. Die Hautoberfläche aus BodyParts3D wird nicht verwendet.
- Die Vorlage der inneren Teile stammt von einem erwachsenen Mann. Für die Verdauung spielt das keine Rolle. Bei Skelett und Muskeln (z. B. Becken) können kleine Unterschiede bleiben. Geschlechtsorgane werden aus den allgemeinen Themen weggelassen.
- Magenschleimhaut und After sind in den Teilelisten nicht als eigene Teile gefunden worden. Sie werden als Fläche bzw. Markierung ergänzt.
- **Offenes Risiko:** Geprüft ist bisher nur, dass die Teile in den Listen stehen, nicht wie sie aussehen. Der erste Bauschritt ist deshalb eine Sichtprüfung. Ersatz wären die Organe der Human Reference Atlas (CC BY 4.0).
- Farben: freundlich und klar unterscheidbar, nicht realistisch-blutig.

## Stimme

- Vorproduzierte Tondateien, weil der Quest-Browser die eingebaute Sprachausgabe laut früherer Abklärung nicht unterstützt.
- Testversion: Computerstimme als Platzhalter.
- Endgültig: Aufnahmen durch Martina wie beim Rechentraining, sobald die Texte freigegeben sind.
- Eine neue Ansage stoppt die laufende. Fehlt eine Aufnahme, erscheint der Text trotzdem.

## Ohne Brille

Drehbare Figur am Bildschirm, Antippen mit Maus oder Finger, gleiche Schilder, Texte, Zoom und Abläufe.

## Technik (für den Bau)

- Eigenes Projekt `~/checkouts/koerperblick`. Von Rechentraining werden Muster übernommen, kein gemeinsamer Code.
- Getrennte Bausteine: Inhalte (Teile, Namen, Texte je Stufe), Anpassung (reine Rechnung: Punkte → Lage und Skalierung), Anzeige, Zoom, Ablauf, Ton, Bedienung. Anzeige und Bedienung kennen nur die Lage aus der Anpassung; so liesse sich später eine automatische Quelle einsetzen.
- Eine Modelldatei pro Thema, erst bei Bedarf geladen. Richtwerte: höchstens etwa 150'000 Dreiecke und 100 Zeichenaufrufe, 72 Bilder pro Sekunde auf der Brille. Auf der Brille messen.
- Modellaufbereitung mit einem Node-Skript im Projekt.
- Fehlt die AR-Unterstützung oder lädt das Modell nicht, erscheint eine verständliche Meldung und die Bildschirmansicht wird angeboten.

## Prüfen

- Automatische Tests für Anpassung (auch mit Kinderproportionen), Inhalte (jeder Teil hat auf jeder vorgesehenen Stufe Name und Text, keine verbotenen Wörter), Zoom und Ablauf.
- Bedienung im Quest-Emulator und am Bildschirm.
- **Nur Martina kann prüfen:** ob das Modell an einer echten Person gut sitzt. Dafür braucht die Brille eine https-Adresse. Vorgesehen ist GitHub Pages wie bei den anderen Apps; veröffentlicht wird erst nach ihrem ausdrücklichen Ja.

## Umfang des ersten Schritts

Anpassen, Verdauung in drei Stufen, Schilder, Zoom, Infoknopf, Figur im Raum und Bildschirmansicht. Danach Test mit einer echten Person, erst dann weitere Themen.

# Zentex Labs

[Windows-Setup (x64)](https://github.com/maggigiulio883-wq/zentex-labs/releases/download/v1.1.0/Zentex-Labs-Setup-1.1.0-x64.exe) · [Portable ZIP](https://github.com/maggigiulio883-wq/zentex-labs/releases/latest/download/Zentex-Labs-Windows-x64.zip)

Setup ausführen oder die ZIP vollständig entpacken und `Zentex Labs.exe` starten. Beide Varianten sind nicht digital signiert.

## Eigene KI auf jedem PC

Zentex Labs liefert weder Konten noch Modelle mit. Jedes Windows-Profil nutzt seine eigenen Einstellungen. Das optionale Zentex-Profil ist für die KI nicht erforderlich.

- **Codex und Claude Code** separat auf dem eigenen PC installieren und mit dem eigenen Konto anmelden. Anschließend Zentex Labs neu starten und unter **KI-Verbindungen** die CLI wählen. Die Programme laufen lokal, die Modellanfragen können über den jeweiligen Cloud-Dienst laufen und Kosten verursachen.
- **Lokale Modellberechnung** erfordert einen lokalen Modellserver. Ollama starten, ein passendes Modell herunterladen und in Zentex Labs unter **KI-Verbindungen → Ollama → Ollama auf diesem PC verwenden → Modelle laden** das heruntergeladene Modell auswählen. Für Offline-Nutzung keine Cloud-Modelle wählen.
- **Gemini, Groq und weitere APIs** verwenden den eigenen API-Schlüssel und senden den gewählten Kontext an den jeweiligen Dienst.

![Zentex Labs](Zentex-Labs.png)

Zentex Labs ist ein lokaler Code-Editor für Windows x64 mit einem gemeinsamen Chat für verschiedene KI-Anbieter.

## Chat und Code

Mit **Strg + 1** öffnest du den freien Chat, mit **Strg + 2** dein Projekt. Beide Ansichten bleiben beim Wechsel offen. Der Projektchat erhält die sichtbaren Dateianhänge. Der freie Chat hat keinen Zugriff auf das Projekt. Über **Prüfen** kannst du einen Codeblock ins geöffnete Projekt übernehmen. Die Seitenleiste durchsucht deine freien Chats und kann Gespräche anheften. Das Download-Symbol exportiert ein Gespräch als unverschlüsseltes Markdown. Der Fokusmodus **Strg + Umschalt + Z** blendet die Seitenbereiche des Editors aus.

## Loslegen

1. Nach dem Klonen folge der [Entwicklungsanleitung](#entwicklung). Wenn du die App mit `npm run package` gebaut hast, starte `release/Zentex Labs/Zentex Labs.exe` per Doppelklick. Beim Verschieben den gesamten Ordner mitnehmen.
2. Beim Start begrüßt dich Zentex im freien Chat. Über **Projekt öffnen** oder **Strg + O** öffnest du einen Ordner. Das Pfeilmenü bietet zuletzt genutzte Ordner und das Beispielprojekt. Das Zahnrad öffnet die Einstellungen mit vier Farbschemata.
3. Klicke im Chat unten auf den Modellnamen. Über **Modelle verwalten** wählst du einen Anbieter, lädst die Modellliste oder trägst die Modell-ID ein. Mit **Auswählen** speicherst du deine Wahl.
4. Öffne eine Datei und stelle eine Frage. **Enter** sendet, **Umschalt + Enter** fügt einen Zeilenumbruch ein.

## Anbieter

### Optionales Profil über Auth0

1. In [Auth0](https://auth0.com/docs/get-started/authentication-and-authorization-flow/authorization-code-flow-with-pkce/add-login-using-the-authorization-code-flow-with-pkce) eine **Native Application** anlegen. Authorization Code mit PKCE, Token Endpoint Authentication Method **None** und RS256 verwenden. Als Allowed Callback URL exakt `http://127.0.0.1:49371/oauth/callback` eintragen. Keine Wildcards.
2. Unter Authentication → Social die Verbindungen mit den Standardnamen `google-oauth2`, `apple` und `github` einrichten und für die Anwendung aktivieren. Bei den Anbietern die jeweils von Auth0 vorgegebene HTTPS-Rückrufadresse registrieren. Die Schlüssel und Client Secrets der Anbieter ausschließlich in Auth0 hinterlegen.
3. In Zentex Labs **Anmelden → Auth0 einrichten** öffnen. Nur die vertrauenswürdige Auth0-Domain ohne https:// und die öffentliche Client-ID eingeben. Noch nicht eingerichtete Installationen können lokal ohne Konto arbeiten.

Die App prüft die Identität im Hauptprozess und hält das Profil maximal eine Stunde im Speicher. Sie fordert keine Offline-Berechtigung an. Lokales Abmelden beendet keine Browser-Sitzung. Ein Profil ist keine Zugriffssperre oder Synchronisierung. Verwende getrennte Windows-Konten, um lokale Daten verschiedener Nutzer zu trennen.

### KI-Modelle

| Anbieter | Einrichtung |
| --- | --- |
| Claude Code | Die lokale CLI muss installiert sein. Öffne mit **Strg + J** das Terminal, starte `claude` und melde dich bei Bedarf über `/login` an. |
| Codex | Die lokale CLI muss installiert sein. Im Terminal kannst du dich mit `codex login` anmelden. |
| Ollama | Starte den lokalen [Ollama-Server](https://ollama.com/) und installiere ein Modell. Die voreingestellte Adresse ist `http://127.0.0.1:11434/v1`. Wähle **Modelle laden**. |
| Gemini | Trage einen Schlüssel aus [Google AI Studio](https://aistudio.google.com/apikey) ein. |
| Groq | Erstelle einen Schlüssel in der [Groq Console](https://console.groq.com/keys). |
| OpenRouter | Trage einen [OpenRouter-Schlüssel](https://openrouter.ai/settings/keys) ein. Voreingestellt ist [openrouter/free](https://openrouter.ai/docs/guides/routing/routers/free-router). Die Liste lässt sich nach kostenlosen Modellen filtern. |
| OpenAI | Verwende einen [API-Schlüssel](https://platform.openai.com/api-keys). |
| Eigene API | Trage die Basis-URL eines OpenAI-kompatiblen Servers ein, beispielsweise `http://127.0.0.1:1234/v1` für einen lokalen Server. Zentex Labs ergänzt `/models` und `/chat/completions`. Die Modell-ID kann bei fehlender Modellliste direkt eingegeben werden. Für Server ohne Streaming lässt sich der Schalter deaktivieren. |

Die Anbieter bestimmen Preise, Kontingente und Modellverfügbarkeit. Für Cloud-Dienste können Kosten entstehen. Die CLI-Erkennung bestätigt nur die Installation. Die CLI verwendet ihre eigene Anmeldung beim Absenden. Eine leere Modell-ID verwendet bei Claude Code und Codex die jeweilige Standardeinstellung.

## Mit Code arbeiten

- **Dateien** lassen sich im Explorer erstellen. Gib für verschachtelte Ordner beispielsweise `src/lib/helper.ts` ein. Zentex Labs öffnet UTF-8-Textdateien bis 2 MB. Ein Projekt zeigt bis zu 10.000 Einträge. Verknüpfungen, `node_modules` und einige Cache-Ordner werden ausgelassen.
- **Kontext** besteht standardmäßig aus der aktiven Datei mit ihren noch ungespeicherten Änderungen. Markierter Text begrenzt den Kontext auf die Auswahl. Das Kreuz an „Auswahl“ wechselt zur kompletten Datei. Entferne den Dateichip, um den automatischen Anhang abzuschalten. Die Büroklammer fügt weitere Projektdateien hinzu.
- **Datenschutz** prüfe vor dem Senden die Anhänge. Einige typische Schlüsseldateien wie `.env` werden nicht automatisch angehängt. Inhalte der aktuellen Anhänge und bis zu 16 vorherige Chatnachrichten gehen an den ausgewählten Anbieter. Starte vor dem Anbieterwechsel einen neuen Chat, wenn der bisherige Gesprächsinhalt privat bleiben soll. API-Schlüssel und bis zu 40 Chats pro Projekt speichert Zentex Labs über Electron safeStorage verschlüsselt im Windows-Benutzerprofil. Einstellungen und zuletzt geöffnete Ordner stehen in `%APPDATA%\Zentex Labs\preferences.json (bei bestehenden Installationen im bisherigen Ordner GG Code)`.
- **Änderungen** werden als Codeblöcke vorgeschlagen. Klicke auf **Prüfen** und kontrolliere den Zielpfad und den Vergleich. Die Übernahme ersetzt den gesamten Dateiinhalt im Editor. Für kleine Ausschnitte nutze die Kopierfunktion. Erst **Strg + S** schreibt den Text auf die Festplatte.
- **Terminal** startet Windows PowerShell im Projektordner. Befehle laufen mit deinen Benutzerrechten. Die Chat-Anschlüsse für Claude Code und Codex verwenden einen separaten Arbeitsordner. Für direkte Arbeit mit den CLI-Werkzeugen im Projekt kannst du sie selbst im Terminal starten.
- **Git** zeigt den aktuellen Branch und die Liste der Änderungen, wenn Git installiert ist. Über das Projektmenü kannst du die Dateiliste aktualisieren. Schließe extern geänderte Dateien und öffne sie erneut, um die Änderungen im Editor zu sehen.

## Tastenkürzel

| Taste | Aktion |
| --- | --- |
| Strg + K oder Strg + P | Dateien und Befehle suchen |
| Strg + O | Projektordner öffnen |
| Strg + N | Datei erstellen |
| Strg + S | Aktive Datei speichern |
| Strg + W | Tab schließen |
| Strg + F | In der aktiven Datei suchen |
| Strg + Umschalt + F | In gespeicherten Projektdateien suchen |
| Strg + B | Seitenleiste umschalten |
| Strg + J | Terminal umschalten |
| Strg + L | Assistent fokussieren |
| Strg + , | Einstellungen öffnen |

## Entwicklung

Auf Windows x64 mit Node.js 26 getestet. Der gebaute Editor enthält Electron. Für die Entwicklung benötigst du Node.js und npm.

```powershell
npm ci --ignore-scripts
node node_modules/electron/install.js
npm start
```

Für den Installer aus einem Git-Checkout zuerst `npm run stage`, dann `npm run setup` ausführen. Die Setup-Datei liegt unter `release/installer`.

`npm test` prüft Dateizugriffe und Anbieter mit simulierten Antworten. `npm run package` erstellt die Windows-App. Beende vorher die laufende EXE. `node tests/desktop.mjs --release` startet sie in einem separaten Testprofil mit einem lokalen HTTP-Testserver. Die Tests erzeugen Screenshots und temporäre Profile unter `.test-output`.

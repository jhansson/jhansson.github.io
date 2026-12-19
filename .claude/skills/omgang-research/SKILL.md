---
name: omgang-research
description: Research the current Stryktipset or Europatipset omgång and write or update the research JSON that Reduceraren shows when a match is clicked, then validate, commit and push it. Run as /omgang-research stryktipset or /omgang-research europatipset.
disable-model-invocation: true
argument-hint: stryktipset | europatipset
---

# Omgångsresearch för Reduceraren

Du fyller i research för aktuell omgång av **$ARGUMENTS** (stryktipset eller europatipset) i appen under `app/stryktipset/`. Om argumentet saknas: välj den produkt vars `regCloseTime` i `fixtures.json` är närmast i framtiden och säg vilken du valde.

Att användaren startade den här skillen är deras uppdrag att researcha, skriva filen, committa och pusha den till master. Gör inget annat än det som står här.

## 1. Förbered
1. Kör `node scripts/update-stryktipset-fixtures.mjs` för att få aktuell omgång och aktuella matchnamn i `app/stryktipset/fixtures.json`. Misslyckas det: använd befintlig fil men säg det. Committa aldrig `fixtures.json`; kör `git checkout app/stryktipset/fixtures.json` när du är klar.
2. Läs `app/stryktipset/research/README.md` (formatet) och en befintlig fil som `_example.json` som exempel på stil och nivå.
3. Notera `drawNumber`, `regCloseTime` och de 13 matchnamnen för vald produkt. Har spelstopp redan passerat: stoppa och säg det.
4. Finns redan `app/stryktipset/research/<produkt>-<drawNumber>.json`: det är en **uppdatering**. Läs den först. Verifiera om allt tidskänsligt fortfarande stämmer (skador, avstängningar, tränaruttalanden, odds, streck, senaste resultat, tips) och behåll det som fortfarande är sant. Uppdatera `updatedAt`. Berätta i slutrapporten vad som ändrats och varför, särskilt om ett tips bytt tecken.

## 2. Research (en match i taget, 13 stycken)
Använd webbsökning och sidhämtning. Matcherna är oberoende, så du kan dela upp dem på några subagenter (till exempel 3–4 matcher var) och sedan själv sätta ihop och kvalitetsgranska resultatet. Läs det subagenterna skriver kritiskt: motstridiga uppgifter ska lösas eller markeras.

Per match, hitta och fyll i (se README för fältnamn):
- Tabellplacering och poäng för båda lagen, säsongsrekord, och **de fem senaste ligaresultaten i rätt ordning** (`last`, t.ex. `"VVOFV"`, nyast först, äldst sist (som hos Svenska Spel)). Hittar du inte verkliga resultat i verifierbar ordning: utelämna `last`, hitta aldrig på.
- Kort text om form och spelsätt (hemma/borta-siffror, målskillnad).
- Skador, avstängningar och sena besked för båda lagen.
- Relevanta nyheter och uttalanden (tränarkonferenser, byten, rotation, kalenderbelastning).
- Tidigare möten.
- Marknaden: odds, oddsens implicita sannolikheter (marginal bortrensad) och streck (folkets procent) om du kan hitta dem ur offentligt publicerade siffror. Hittar du dem inte: utelämna `market`.
- Skrällvakt där det finns en tydlig skrällkandidat.
- **Tips**: exakt ett tecken (`1`, `X` eller `2`), det mest sannolika resultatet. I `why`: förklara kort och säg hur man bäst täcker upp om man inte spikar, t.ex. "Halvgardera med en 2:a" eller "Helgardera om möjligt, annars 1X". Känns matchen som en spik: skriv "Spik" och varför.

Därefter på omgångsnivå: `overview` (summary + points), `skrall[]`, `caveats[]` (motstridiga källor, sena besked), `sources[]`.

## 3. Regler för innehållet
- Skriv på svenska, sakligt och kortfattat. Egna ord, inga kopierade stycken, tabeller eller bilder. Fakta (siffror, namn, resultat) får återges.
- Nämn aldrig "Claude" eller "AI" i texten, och skriv inte i jag-form.
- Skrapa inte Svenska Spels sidor och kopiera inte deras material. Hämta streck och odds bara från offentligt publicerade sammanställningar.
- Hellre ingen uppgift än en gissad. Osäkert ska stå som osäkert i texten eller i `caveats`.
- Källor: lista sajtnamn (eller `{label,url}`), inte långa citat.

## 4. Skriv, validera, publicera
1. Skriv `app/stryktipset/research/<produkt>-<drawNumber>.json` (UTF-8, ingen BOM, indrag 2 mellanslag).
2. Kör `python scripts/validate_research.py <produkt>`. Åtgärda alla **FEL**. Varningar om saknade `last` är tillåtna men ska nämnas i rapporten.
3. Valfritt men bra: starta `python -m http.server 8123` i repo-roten, öppna `http://localhost:8123/app/stryktipset/index.html`, klicka på en match och kontrollera att panelen visas utan fel i konsolen. Stoppa servern efteråt.
4. Återställ `fixtures.json`: `git checkout app/stryktipset/fixtures.json`.
5. Committa bara research-filen: `git add app/stryktipset/research/<produkt>-<drawNumber>.json`, commit-meddelande `Research omgång <drawNumber> (<Produkt>)` eller `Uppdatera research omgång <drawNumber> (<Produkt>)`. Pusha till master (det startar publiceringen på GitHub Pages).
6. Rapportera kort: produkt och omgång, ny fil eller uppdatering, vad som ändrats (vid uppdatering), matcher där data saknas eller källor spretar, tips per match i en rad var, och att det är pushat.

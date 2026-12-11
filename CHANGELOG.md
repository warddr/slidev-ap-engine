# Wijzigingen

Versies volgen [semver](https://semver.org/lang/nl/): binnen een hoofdversie
(1.x) blijft een deck dat vandaag bouwt ook morgen bouwen, met dezelfde
inhoud. Een nieuwe functie is een 1.x; iets wat een bestaand deck anders of
niet meer bouwt, wacht op 2.0 (eerst een semester lang een waarschuwing).

Een vakrepo roept de workflow op met `@v1`: de tag `v1` schuift mee met elke
1.x. Wat er hier onder "Nog niet uitgebracht" staat, zit enkel op `main`.

## Nog niet uitgebracht

## 1.1.0

- **`<MermaidSteps>`: een mermaid-flowchart die per klik opbouwt.** Achter
  een blokje `:::k1`, `:::k2`, …; pijlen en hun labels komen mee met hun
  blokjes, of krijgen een eigen klik met een naam (`k3@-->`). Het diagram wordt
  één keer getekend en verschuift dus niet; de PDF toont het helemaal. Zie de
  slide *Mermaid: per klik* in het componenten-deck.

## 1.0.0

De eerste versie voor gebruik in vakken. Wat een vak kan gebruiken, staat in
de README; alles wat daar niet in staat, is niet beloofd.

- **PDF met een pagina per stap van een animatie.** De PDF toonde enkel het
  eindbeeld, en dus enkel het laatste onderschrift. `render.py` maakt nu ook
  `<naam>.step-1.png`, … Voor een animatie die al gerenderd is:
  `npm run manim -- manim/<deck>/<naam>.py --frames-only`.
- **De PDF komt uit de gebouwde site** in plaats van uit de dev-server van
  Slidev; dat gaf soms een witte PDF. De build telt de pagina's na en kijkt of
  er op elke pagina iets staat.
- **Controle op tikfouten:** een onbekende sleutel in `course.yml` of in de
  front matter, een onbekende lay-out, klasse of component geeft een
  waarschuwing, met "bedoelde je …?". `--strict` (en `strict: true` in de
  workflow) maakt er een fout van.
- **`engine: 1` in `course.yml`**: een vak voor een andere hoofdversie van de
  engine stopt met uitleg in plaats van stil anders te bouwen.
- **`fit: false`** (of `fit: shrink`) per slide of in de headmatter van het
  vak: de inhoud niet automatisch groter of kleiner maken.
- Code staat in **DejaVu Sans Mono**, in het thema: even breed op Windows,
  macOS, Linux en in CI.
- **Vingerafdruk van een animatie** in `<naam>.json`: de build meldt een
  animatie waarvan de scène (of een hulpmodule) veranderde na het renderen,
  of die nog niet gerenderd is. `npm run manim -- --stale` rendert die
  opnieuw.
- **Sneller op GitHub:** een deck dat niet veranderde, komt uit de vorige run
  (`--cache`, in de workflow `deck-cache: true`); `node_modules` en Chromium
  komen uit een cache.
- Workflow: `deploy: false` bouwt zonder te publiceren (voor pull requests),
  een nieuwere push stopt een build die nog loopt, `engine-ref` is standaard
  `v1`.
- Krijgt een vak later varianten, dan stuurt `404.html` de oude adressen
  (`/vak/les01/…`) door naar de eerste variant met die les.
- `npm run render:course` schrijft de Markdown van elk deck weg, om twee
  versies van de engine te vergelijken.
- Manim: `requirements.lock` en `.python-version` leggen Python 3.12 en alle
  versies vast; `<naam>.json` heeft `"format": 1`.
- `++…++` is enkel een toets als het één teken is of een naam zonder
  haakjes (tot 20 tekens).
- Markdown meteen onder `<details>`, `<td>`, `<li>`, `<blockquote>`, … wordt
  Markdown, zoals al onder een component of `<div>`.
- Elk vak heeft een eigen werkmap in `.slidev-work/` (ook twee vakken met
  dezelfde naam).
- Opgelost:
  - een `<Only>` die de engine niet herkent (over twee regels, `<only>`)
    kwam bij elke variant terecht; nu een fout;
  - `only:` op een slide met `src:` gold enkel voor de eerste slide uit dat
    bestand;
  - `` `<Enter>` `` in inline code hield een afbeelding verderop op de slide
    tegen;
  - `title: 1984` (een getal) liet de build crashen;
  - een deck zonder titelblad met een eerste slide in `two-cols`: de
    afbeelding werd toch uitgerekt;
  - de voortgangslijn was onzichtbaar op de slotslide.
- **Weg** (geen enkel vak gebruikte ze; de controle meldt ze met de nieuwe
  schrijfwijze): `notes_mode`, `title_page`, `ai_label`, `subject`, `apDate`,
  `publish: false` (wordt `draft: true`), `path:` onder `decks:` (wordt
  `file:`), `:::note` en `:::course-note` (wordt `:::notes`), `{{% note %}}`
  en `{.r-fit-text}`/`{.r-stretch}` uit Hugo (`npm run migrate:hugo` zet ze
  om).

# Mijn vak — slides

Slides van het vak …, gebouwd met
[slidev-ap-engine](https://github.com/warddr/slidev-ap-engine).

<!-- Vervang na de eerste publicatie: -->
Online: `https://<gebruiker>.github.io/<repo>/`, per les de slides en een PDF.

## Structuur

```text
course.yml                     # vaknaam, auteur, …
slides/
  h01-intro/
    index.md                   # de slides van één les
    images/                    # afbeeldingen van die les
  componenten/                 # voorbeeld van alle bouwstenen (mag weg)
manim/                         # optioneel: animaties, per les een map
.github/workflows/deploy.yml   # bouwen + publiceren bij elke push naar main
```

Een nieuwe les = een nieuwe map in `slides/` met een `index.md`.

## Lokaal werken

De engine staat naast deze map (`../slidev-ap-engine`, zie de README daar).

```bash
npm run dev -- h01-intro       # live preview op http://localhost:3030
npm run build:fast             # hele vak zonder PDF's, in dist/
npm run build                  # met PDF's
npm run serve                  # http://localhost:4173/mijn-vak/
```

Vervang in `package.json` `mijn-vak` door de naam van de repo: dat is het pad
van de site op GitHub Pages.

## Publiceren

Pushen naar `main` volstaat: GitHub Actions bouwt alle decks en PDF's en zet
ze op GitHub Pages. Eenmalig in GitHub: **Settings → Pages → Build and
deployment → Source: GitHub Actions**.

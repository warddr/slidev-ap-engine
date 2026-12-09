# Decks van de Hugo-site omzetten

Voor decks van de Hugo-site met reveal-hugo (TOML-front matter, shortcodes
zoals `{{< card >}}`). Vanuit de engine:

```bash
# één deck
npm run migrate:hugo -- --input ../cursus/site/content/<vak>/<deck>/_index.md \
  --output ../mijn-vak/slides/<deck>/index.md

# een heel vak: elke submap met een reveal-deck wordt slides/<submap>/index.md
npm run migrate:hugo -- --input ../cursus/site/content/<vak> --output ../mijn-vak/slides
```

Een deck dat al bestaat, wordt overgeslagen; `--force` overschrijft het.

Wat het script doet:

- TOML-front matter → YAML: `title` (zonder de vaknaam ervoor), `weight` →
  `order`, `ai_label` → `aiLabel`. Wat in Slidev geen betekenis heeft
  (`outputs`, `reveal_hugo`, `weight`, …) valt weg.
- De eerste titelslide wordt het automatische titelblad (`# Vak` / `## Les`).
- `{{< slide class="title" >}}` wordt `layout: section`, met dezelfde koppen.
- Op gewone slides gaan de koppen één niveau omhoog (`##` → `#`).
- Elke shortcode wordt de component met dezelfde naam en opties (zie de
  tabel in de README), ook in codevoorbeelden; `{{% note %}}` wordt `:::notes`,
  `fragment="1"` wordt `v-click="2"` (reveal.js telt vanaf 0, Slidev vanaf 1)
  en `{{< fragment >}}` een `<v-click>`-blok.
- Alles naast `_index.md` (afbeeldingen, audio, …) gaat mee.
- `{.r-fit-text}` achter een titel valt weg (een te volle slide verkleint het
  thema zelf), `![…](…){.r-stretch}` wordt `<ApImage>`. Decks die al eerder met
  de hand omgezet werden, krijgen dat ook bij de build, met een melding.

Wat niet automatisch kan (`{{< section >}}`, onbekende shortcodes, extra
slide-attributen) verschijnt als waarschuwing met het slidenummer.

Nakijken na een migratie: bouwen (`npm run build` in de vakrepo) en de slides
overlopen die de build als te vol meldt.

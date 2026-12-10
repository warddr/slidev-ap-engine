---
theme: slidev-theme-ap
title: "Les 1: introductie"
titleTemplate: "%s – Slidev AP-engine — voorbeeld"
course: Slidev AP-engine — voorbeeld
chapter: "Les 1: introductie"
apDate: maandag 9 februari 2027
author: Ward De Ridder
favicon: /ap-theme/ap-logo-color.png
download: true
apPdf: /h01-intro/slides.pdf
apNotes: /h01-intro/notes.html
drawings:
  persist: false
selectable: true
defaults:
  layout: default
date: maandag 9 februari 2027
layout: cover
exportFilename: slides
---

<h1>Slidev AP-engine — voorbeeld</h1>
<h2>Les 1: introductie</h2>
<p>Ward De Ridder</p>

---

# Wat bouwen we?

- Een statische Slidev-site per vak
- Een PDF per hoofdstuk
- Cursusmateriaal als aparte pagina (notes.html)

---
layout: section
---

# AP-thema

---

# Themakleuren

<ApSwatches />

Gewone tekst staat gecentreerd, met de AP-driehoek linksonder.

<Callout>

Een kadertje met een accentrand: `<Callout>`, standaard oranje (`color="teal"` voor een andere kleur).

</Callout>

---
layout: two-cols
---

# Twee kolommen

- links: alles vóór `::right::`
- de titel staat over de volle breedte

::right::

- rechts: alles erna
- zonder `::right::` loopt de tekst vanzelf over twee kolommen

---
class: text-sm
---

# Een volle slide

Met `class: text-sm` in de front matter van de slide wordt alle tekst iets kleiner, zodat er meer op past zonder dat de engine moet verkleinen.

- eerste punt met wat meer uitleg dan gewoonlijk
- tweede punt
- derde punt

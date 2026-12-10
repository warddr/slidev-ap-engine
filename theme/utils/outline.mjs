// Wat in de onderdelen van een deck hoort: de vakpagina (scripts/course.mjs)
// en de agenda op een tussentitel (layouts/section.vue) volgen dezelfde regel.
// Een pauze, "Vragen?", "Einde" of "Bedankt" is geen onderdeel.
const NOT_IN_OUTLINE = /^(?:\p{Extended_Pictographic}\s*)*(?:(?:koffie)?pauze|break|vragen\s*\??|einde|bedankt)\s*[!.?]*$/iu

export function inOutline(title) {
  return Boolean(title) && !NOT_IN_OUTLINE.test(title)
}

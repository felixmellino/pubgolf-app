// Defaults seeded into every new event. The admin can edit all of it.

export const DEFAULT_RULES = `Jede Bar ist ein Loch. Das Par gibt vor, in wie vielen Schlucken das Getränk leer sein soll.
Jeder Schluck zählt als ein Schlag. Der Admin trägt die Schläge ein.
Wer weniger braucht, spielt unter Par – niedrigster Gesamtscore gewinnt.
Strafen und Boni laut Katalog werden direkt verrechnet.
Alkoholfreie Getränke zählen genauso – spielt in eurem Tempo.`;

export const DEFAULT_HINTS = `Alkoholfrei ist gleichwertig: Jede Station kann mit einem alkoholfreien Getränk gespielt werden.
Trinkt zwischendurch Wasser und esst etwas.
Heimweg: Niemand fährt selbst. Taxi oder ÖPNV, und niemand geht allein nach Hause.`;

export const DEFAULT_PENALTIES: { name: string; strokes: number; description: string }[] = [
  { name: "Verschüttet", strokes: 1, description: "Getränk verschüttet" },
  { name: "Klo vor Ende", strokes: 1, description: "Aufs Klo, bevor der Drink leer ist" },
  { name: "Handy am Tisch", strokes: 1, description: "Beim Trinken aufs Handy geschaut" },
  { name: "Challenge geschafft", strokes: -1, description: "Bar-Challenge erfolgreich" },
  { name: "Dresscode", strokes: -1, description: "Im vereinbarten Dresscode erschienen" },
];

// Penalty catalog seeded into every new event. The admin can add more at any time.

export const DEFAULT_PENALTIES: { name: string; strokes: number; description: string }[] = [
  { name: "Drink verschüttet", strokes: 1, description: "Getränk verschüttet" },
  { name: "Hingefallen", strokes: 2, description: "Hingefallen oder gestolpert und am Boden" },
  { name: "Gekotzt", strokes: 5, description: "Übergeben" },
];

// Penalty catalog seeded into every new event. The admin can add more at any time.

export const DEFAULT_PENALTIES: { name: string; strokes: number; description: string }[] = [
  { name: "Spilled drink", strokes: 1, description: "" },
  { name: "Fell over", strokes: 2, description: "" },
  { name: "Threw up", strokes: 5, description: "" },
];

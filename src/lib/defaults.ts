// Penalty catalog seeded into every new event. The admin can add more at any time.

export const DEFAULT_PENALTIES: { name: string; strokes: number; description: string }[] = [
  { name: "Spilled drink", strokes: 1, description: "Spilled some of your drink" },
  { name: "Fell over", strokes: 2, description: "Tripped or fell and hit the floor" },
  { name: "Threw up", strokes: 5, description: "Vomited" },
];

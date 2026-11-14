// Shared artwork for generated app icons (rendered by next/og, no binary assets in the repo).
// A white golf flag on the signature green; content stays inside
// the central 60% so it survives maskable-icon cropping.

const BG = "#1a7d52";
const ACCENT = "#ffffff";

export function IconArt({ size, rounded = false }: { size: number; rounded?: boolean }) {
  const u = size / 100;
  return (
    <div
      style={{
        width: size,
        height: size,
        background: BG,
        borderRadius: rounded ? 22 * u : 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
      }}
    >
      {/* hole */}
      <div
        style={{
          position: "absolute",
          left: 30 * u,
          top: 70 * u,
          width: 40 * u,
          height: 9 * u,
          borderRadius: "50%",
          background: "rgba(0,0,0,0.22)",
        }}
      />
      {/* pole */}
      <div style={{ position: "absolute", left: 47 * u, top: 22 * u, width: 3.2 * u, height: 52 * u, background: "#ffffff", borderRadius: 2 * u }} />
      {/* flag */}
      <div
        style={{
          position: "absolute",
          left: 50 * u,
          top: 22 * u,
          width: 0,
          height: 0,
          borderTop: `${10 * u}px solid transparent`,
          borderBottom: `${10 * u}px solid transparent`,
          borderLeft: `${24 * u}px solid ${ACCENT}`,
        }}
      />
    </div>
  );
}

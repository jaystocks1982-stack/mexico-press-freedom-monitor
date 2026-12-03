import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt =
  "Monitor de Libertad de Prensa en México — cobertura en tiempo real sobre ataques, censura y seguridad periodística en México";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Spanish OpenGraph card (1200x630 PNG) for /es, matching the dark editorial
 * style of the root card. Flexbox-only inline styles (satori requirement).
 */
export default function EsOpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#16181d",
          color: "#f5f4f0",
          padding: "88px",
        }}
      >
        {/* top row: brand + live status */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 26, letterSpacing: 2, textTransform: "uppercase", color: "#9aa0aa" }}>
            Libertad de Prensa · México
          </div>
          <div style={{ display: "flex", alignItems: "center", fontSize: 24, color: "#9aa0aa" }}>
            <div
              style={{
                display: "flex",
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: "#4ade80",
                marginRight: 10,
              }}
            />
            EN VIVO · ES/EN
          </div>
        </div>

        {/* headline */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 76,
              fontWeight: 700,
              lineHeight: 1.08,
              fontFamily: "Georgia, 'Times New Roman', serif",
            }}
          >
            Monitor de Libertad de Prensa en México
          </div>
          <div style={{ display: "flex", marginTop: 30, fontSize: 33, color: "#c8cbd2", lineHeight: 1.3 }}>
            Cobertura en tiempo real sobre ataques, censura y seguridad periodística en México
          </div>
          <div style={{ display: "flex", marginTop: 16, fontSize: 27, color: "#8a8f98" }}>
            Real-time coverage of attacks, censorship &amp; media safety in Mexico
          </div>
        </div>

        {/* accent bar + domain */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", height: 6, width: 320, backgroundColor: "#f5f4f0", borderRadius: 3, marginBottom: 26 }} />
          <div style={{ display: "flex", fontSize: 26, color: "#9aa0aa" }}>www.mexicopressmonitor.org/es</div>
        </div>
      </div>
    ),
    { ...size }
  );
}

import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Mexico Press Freedom Monitor — real-time coverage of attacks, censorship & media safety in Mexico";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Editorial dark-mode OpenGraph card (1200x630 PNG).
 * Flexbox-only inline styles, as required by next/og (satori).
 */
export default function OpengraphImage() {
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
          padding: "96px",
        }}
      >
        {/* top row: brand mark + live status */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 40 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 28, letterSpacing: 2, textTransform: "uppercase", color: "#9aa0aa" }}>
            Press Freedom Monitor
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
            LIVE · EN / ES
          </div>
        </div>

        {/* headline */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 78,
              fontWeight: 700,
              lineHeight: 1.08,
              fontFamily: "Georgia, 'Times New Roman', serif",
            }}
          >
            Mexico Press Freedom Monitor
          </div>
          <div style={{ display: "flex", marginTop: 30, fontSize: 33, color: "#c8cbd2", lineHeight: 1.3 }}>
            Real-Time Coverage of Attacks, Censorship &amp; Media Safety in Mexico
          </div>
          <div style={{ display: "flex", marginTop: 18, fontSize: 27, color: "#8a8f98" }}>
            Cobertura en tiempo real de ataques, censura y seguridad de medios en México
          </div>
        </div>

        {/* accent bar + domain */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", height: 6, width: 320, backgroundColor: "#f5f4f0", borderRadius: 3, marginBottom: 26 }} />
          <div style={{ display: "flex", fontSize: 26, color: "#9aa0aa" }}>www.mexicopressmonitor.org</div>
        </div>
      </div>
    ),
    { ...size }
  );
}

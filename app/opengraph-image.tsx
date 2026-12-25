import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { MARK_BRACKETS, MARK_CHECK, MARK_STROKE } from "@/components/logo-mark";

export const alt = "CiteSure: Your references are real. But do they say what you claim?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Source Serif 4 semibold (SIL Open Font License), cut to printable ASCII. Other characters need a new cut.
const serif = readFileSync(join(process.cwd(), "app/_fonts/source-serif-4-600-ascii.ttf"));

// CSS variables are not available here, so these repeat --foreground and --primary from globals.css.
const INK = "#15171a";
const GREEN = "#166534";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#ffffff",
          color: INK,
          fontFamily: "Source Serif 4",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <svg width="104" height="104" viewBox="0 0 32 32" fill="none" strokeWidth={MARK_STROKE}>
            <path d={MARK_BRACKETS} stroke={INK} />
            <path d={MARK_CHECK} stroke={GREEN} />
          </svg>
          <div style={{ fontSize: 72 }}>CiteSure</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 64, lineHeight: 1.15 }}>
          <div>Your references are real.</div>
          <div>But do they say what you claim?</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Source Serif 4", data: serif, weight: 600, style: "normal" }] },
  );
}

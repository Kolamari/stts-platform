import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createQrCredentials, hashQrToken, normalizeScannedToken, qrSvg, rebuildQrToken } from "@/lib/ticket";

describe("cryptographic QR credentials", () => {
  it("creates unique random credentials for every ticket", () => { const a = createQrCredentials(randomUUID()); const b = createQrCredentials(randomUUID()); expect(a.token).not.toBe(b.token); expect(a.hash).toHaveLength(64); expect(a.token.startsWith("STTS1.")).toBe(true); });
  it("reconstructs the owner QR without storing its raw token", () => { const id = randomUUID(); const qr = createQrCredentials(id); expect(rebuildQrToken(id, qr.nonce)).toBe(qr.token); expect(hashQrToken(qr.token)).toBe(qr.hash); });
  it("generates a genuine QR SVG", async () => { const svg = await qrSvg(createQrCredentials(randomUUID()).token); expect(svg).toContain("<svg"); expect(svg).toContain("path"); });
  it("normalizes scanner URL payloads without accepting passenger data", () => { const token = createQrCredentials(randomUUID()).token; expect(normalizeScannedToken(`https://stts.example/scan?token=${encodeURIComponent(token)}`)).toBe(token); });
});

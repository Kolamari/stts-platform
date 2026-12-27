import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import QRCode from "qrcode";

function qrSecret() {
  const secret = process.env.QR_SIGNING_SECRET ?? process.env.AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("QR_SIGNING_SECRET must be configured in production");
  }
  return secret ?? "stts-local-development-qr-secret-change-before-deployment";
}

export function createQrCredentials(ticketId: string) {
  const nonce = randomBytes(24).toString("base64url");
  const signature = createHmac("sha256", qrSecret()).update(`${ticketId}.${nonce}`).digest("base64url");
  const token = `STTS1.${ticketId}.${nonce}.${signature}`;
  return { token, nonce, hash: hashQrToken(token) };
}

export function rebuildQrToken(ticketId: string, nonce: string) {
  const signature = createHmac("sha256", qrSecret()).update(`${ticketId}.${nonce}`).digest("base64url");
  return `STTS1.${ticketId}.${nonce}.${signature}`;
}

export function hashQrToken(token: string) {
  return createHash("sha256").update(token.trim()).digest("hex");
}

export function normalizeScannedToken(input: string) {
  const value = input.trim();
  try {
    const url = new URL(value);
    return url.searchParams.get("token") ?? value;
  } catch {
    return value;
  }
}

export async function qrSvg(token: string) {
  return QRCode.toString(token, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 320,
    color: { dark: "#123B5D", light: "#FFFFFF" },
  });
}

export const reference = (prefix: string) => {
  const stamp = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  return `${prefix}-${stamp}-${randomBytes(4).toString("hex").toUpperCase()}`;
};

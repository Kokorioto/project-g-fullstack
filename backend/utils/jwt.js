import crypto from "crypto";

const base64UrlEncode = (input) =>
  Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

const base64UrlDecode = (input) => {
  const padLength = (4 - (input.length % 4)) % 4;
  const normalized = `${input}${"=".repeat(padLength)}`
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Buffer.from(normalized, "base64").toString("utf8");
};

const parseExpiration = (value) => {
  if (!value) return undefined;
  if (typeof value === "number") return value;

  const match = /^([0-9]+)\s*([smhd])?$/.exec(value.trim());
  if (!match) return undefined;

  const amount = Number(match[1]);
  const unit = match[2] || "s";
  const multipliers = {
    s: 1,
    m: 60,
    h: 60 * 60,
    d: 60 * 60 * 24,
  };

  return amount * (multipliers[unit] || 1);
};

const sign = (payload, secret, options = {}) => {
  if (!secret) {
    throw new Error("Se requiere una clave secreta para firmar tokens");
  }

  const header = {
    alg: "HS256",
    typ: "JWT",
  };

  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresInSeconds = parseExpiration(options.expiresIn);
  const body = {
    ...payload,
    iat: issuedAt,
  };

  if (expiresInSeconds) {
    body.exp = issuedAt + expiresInSeconds;
  }

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(body));
  const data = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  return `${data}.${signature}`;
};

const verify = (token, secret) => {
  if (!token) {
    throw new Error("Token no proporcionado");
  }

  const [encodedHeader, encodedPayload, signature] = token.split(".");
  if (!encodedHeader || !encodedPayload || !signature) {
    throw new Error("Token inválido");
  }

  const data = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  const signaturesMatch =
    signatureBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(signatureBuffer, expectedBuffer);

  if (!signaturesMatch) {
    throw new Error("Firma inválida");
  }

  const payload = JSON.parse(base64UrlDecode(encodedPayload));
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
    throw new Error("Token expirado");
  }

  return payload;
};

export default { sign, verify };

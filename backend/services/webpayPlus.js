import pkg from "transbank-sdk";
const { WebpayPlus, Options, Environment, IntegrationApiKeys, IntegrationCommerceCodes } = pkg;

// Permite usar las credenciales de integraci��n incluso si .env
// tiene un placeholder (por ejemplo "Integracion - ...") que provoca 401.
function resolveApiKey(raw) {
  const val = (raw || "").trim();
  if (!val) return IntegrationApiKeys.WEBPAY;
  const normalized = val.toLowerCase();
  // Si es un texto gen��rico, deja que el SDK use la credencial oficial de sandbox.
  if (normalized.startsWith("integracion")) return IntegrationApiKeys.WEBPAY;
  if (normalized.includes("placeholder")) return IntegrationApiKeys.WEBPAY;
  return val;
}

const envName = (process.env.WEBPAY_ENV || "integration").toLowerCase();
const commerceCode =
  process.env.WEBPAY_COMMERCE_CODE || IntegrationCommerceCodes.WEBPAY_PLUS;
const apiKey = resolveApiKey(process.env.WEBPAY_API_KEY);
const environment =
  envName === "production" ? Environment.Production : Environment.Integration;

const options = new Options(commerceCode, apiKey, environment);
const transaction = new WebpayPlus.Transaction(options);

export const createWebpayTransaction = (buyOrder, sessionId, amount, returnUrl) =>
  transaction.create(buyOrder, sessionId, amount, returnUrl);

export const commitWebpayTransaction = (token) => transaction.commit(token);

export default {
  createWebpayTransaction,
  commitWebpayTransaction,
};

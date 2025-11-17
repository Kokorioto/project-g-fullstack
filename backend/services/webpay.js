import dotenv from "dotenv";
import pkg from "transbank-sdk";

const {
  Environment,
  IntegrationApiKeys,
  IntegrationCommerceCodes,
  Options,
  WebpayPlus,
} = pkg;

dotenv.config();

const resolveEnv = () => {
  const raw = (process.env.WEBPAY_ENV || "").toLowerCase();
  if (raw === "production") return Environment.Production;
  if (raw === "integration" || raw === "sandbox" || raw === "dev") {
    return Environment.Integration;
  }
  return Environment.Integration;
};

const commerceCode =
  process.env.WEBPAY_COMMERCE_CODE || IntegrationCommerceCodes.WEBPAY_PLUS;
const apiKey =
  process.env.WEBPAY_API_KEY || IntegrationApiKeys.WEBPAY;

const webpayOptions = new Options(commerceCode, apiKey, resolveEnv());
const transaction = new WebpayPlus.Transaction(webpayOptions);

export const resolveBackendBaseUrl = () => {
  const fallback = `http://localhost:${process.env.PORT || 3001}`;
  const raw =
    process.env.BACKEND_BASE_URL ||
    process.env.PUBLIC_BACKEND_URL ||
    fallback;
  return raw.replace(/\/$/, "");
};

export const resolveFrontendBaseUrl = () => {
  const raw = process.env.FRONTEND_BASE_URL || "http://localhost:5173";
  return raw.replace(/\/$/, "");
};

export const buildReturnUrl = () => {
  if (process.env.WEBPAY_RETURN_URL) {
    return process.env.WEBPAY_RETURN_URL;
  }
  const backendBase = resolveBackendBaseUrl();
  return `${backendBase}/api/payments/webpay/commit`;
};

export default transaction;

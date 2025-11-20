import pkg from "transbank-sdk";
const { WebpayPlus, Options, Environment, IntegrationApiKeys, IntegrationCommerceCodes } = pkg;

const envName = (process.env.WEBPAY_ENV || "integration").toLowerCase();
const commerceCode =
  process.env.WEBPAY_COMMERCE_CODE || IntegrationCommerceCodes.WEBPAY_PLUS;
const apiKey = process.env.WEBPAY_API_KEY || IntegrationApiKeys.WEBPAY;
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

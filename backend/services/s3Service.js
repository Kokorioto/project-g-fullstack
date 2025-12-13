import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import path from "path";

const STORAGE_DRIVER = (process.env.STORAGE_DRIVER || "local").toLowerCase();
const REGION = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";
const BUCKET = process.env.AWS_S3_BUCKET || "";

let cachedClient = null;

export const isS3Enabled = () => STORAGE_DRIVER === "s3";

const buildClient = () => {
  if (cachedClient) return cachedClient;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  const cfg = { region: REGION };
  if (accessKeyId && secretAccessKey) {
    cfg.credentials = { accessKeyId, secretAccessKey };
  }
  cachedClient = new S3Client(cfg);
  return cachedClient;
};

const pad2 = (num) => String(num).padStart(2, "0");
const sanitizeName = (value) => (value || "upload").replace(/[^a-zA-Z0-9_.-]/g, "_");

/**
 * Construye la key dentro del bucket reflejando la ruta /uploads/<subcarpeta>/YYYY/MM/<ts>-<nombre>
 */
export const buildS3Key = (subfolder, originalName) => {
  const now = new Date();
  const baseName = sanitizeName(path.basename(originalName || "upload"));
  const year = String(now.getUTCFullYear());
  const month = pad2(now.getUTCMonth() + 1);
  const ts = Date.now();
  return `uploads/${subfolder || "misc"}/${year}/${month}/${ts}-${baseName}`;
};

/**
 * Sube un objeto privado a S3 con cifrado en servidor.
 */
export const putObject = async ({ key, body, contentType }) => {
  if (!isS3Enabled()) {
    throw new Error("S3 no está habilitado (STORAGE_DRIVER!=s3)");
  }
  if (!BUCKET) throw new Error("AWS_S3_BUCKET no está definido");
  const client = buildClient();
  const params = {
    Bucket: BUCKET,
    Key: key,
    Body: body,
    ContentType: contentType,
    ServerSideEncryption: "AES256",
  };
  await client.send(new PutObjectCommand(params));
  return { key };
};

/**
 * Obtiene un objeto (o rango) desde S3 para servirlo vía streaming.
 */
export const getObject = async ({ key, range }) => {
  if (!isS3Enabled()) {
    throw new Error("S3 no está habilitado (STORAGE_DRIVER!=s3)");
  }
  if (!BUCKET) throw new Error("AWS_S3_BUCKET no está definido");
  const client = buildClient();
  const params = { Bucket: BUCKET, Key: key };
  if (range) params.Range = range;
  const result = await client.send(new GetObjectCommand(params));
  return {
    stream: result.Body,
    contentType: result.ContentType || null,
    contentLength: result.ContentLength ?? null,
    contentRange: result.ContentRange || null,
    acceptRanges: result.AcceptRanges || null,
  };
};

export const headObject = async ({ key }) => {
  if (!isS3Enabled()) {
    throw new Error("S3 no está habilitado (STORAGE_DRIVER!=s3)");
  }
  if (!BUCKET) throw new Error("AWS_S3_BUCKET no está definido");
  const client = buildClient();
  const result = await client.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
  return {
    contentType: result.ContentType || null,
    contentLength: result.ContentLength ?? null,
    acceptRanges: result.AcceptRanges || null,
  };
};

export default { isS3Enabled, buildS3Key, putObject, getObject, headObject };

import { S3Client, PutObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import "dotenv/config";

const region = process.env.AWS_REGION;
const bucket = process.env.AWS_S3_BUCKET;

if (!region || !bucket) {
  console.error("Faltan AWS_REGION o AWS_S3_BUCKET en env");
  process.exit(1);
}

const client = new S3Client({
  region,
  credentials: process.env.AWS_ACCESS_KEY_ID
    ? {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
      }
    : undefined
});

const key = `uploads/test/ping-${Date.now()}.txt`;

await client.send(
  new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: "ping",
    ContentType: "text/plain",
    ServerSideEncryption: "AES256"
    // NO ACL aquí (bucket owner enforced / ACLs disabled)
  })
);

const list = await client.send(
  new ListObjectsV2Command({
    Bucket: bucket,
    Prefix: "uploads/test/",
    MaxKeys: 5
  })
);

console.log("✅ Subido:", key);
console.log("🔎 Keys recientes:", (list.Contents || []).map((o) => o.Key));

import { BlobServiceClient } from "@azure/storage-blob";
import crypto from "crypto";

const containerName = "sigcache";
let container;

function getContainerClient() {
  if (!container) {
    const blobSvc = BlobServiceClient.fromConnectionString(process.env.AzureWebJobsStorage);
    container = blobSvc.getContainerClient(containerName);
  }
  return container;
}

export async function ensureContainer() {
  const c = getContainerClient();
  await c.createIfNotExists();
}

export function sha256(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

export async function getTemplateETagOrNull(name) {
  const c = getContainerClient();
  const b = c.getBlockBlobClient(`templates/${name}.etag`);
  try {
    const d = await b.downloadToBuffer();
    return d.toString("utf8");
  } catch { return null; }
}

export async function putTemplateETag(name, etag) {
  const c = getContainerClient();
  const b = c.getBlockBlobClient(`templates/${name}.etag`);
  await b.upload(etag, Buffer.byteLength(etag), { overwrite: true });
}

export async function getUserSigHashOrNull(upn) {
  const c = getContainerClient();
  const b = c.getBlockBlobClient(`users/${upn}.hash`);
  try {
    const d = await b.downloadToBuffer();
    return d.toString("utf8");
  } catch { return null; }
}

export async function putUserSigHash(upn, hash) {
  const c = getContainerClient();
  const b = c.getBlockBlobClient(`users/${upn}.hash`);
  await b.upload(hash, Buffer.byteLength(hash), { overwrite: true });
}

export async function deleteUserSigHash(upn) {
  const c = getContainerClient();
  const b = c.getBlockBlobClient(`users/${upn}.hash`);
  try { await b.deleteIfExists(); } catch {}
}
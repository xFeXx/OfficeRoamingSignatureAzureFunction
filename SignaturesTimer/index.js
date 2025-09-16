import fetch from "node-fetch";
import { spawn } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import os from "os";

import { getGraphToken, listAllUsers, getUserGroupIds, getPager } from "../shared/graph.js";
import { ensureContainer, getTemplateETagOrNull, putTemplateETag, getUserSigHashOrNull, putUserSigHash, deleteUserSigHash, sha256 } from "../shared/storage.js";
import { decideTemplateName } from "../shared/decide.js";

const TENANT_ID = process.env.TENANT_ID;
const CLIENT_ID = process.env.GRAPH_CLIENT_ID;
const CLIENT_SECRET = process.env.GRAPH_CLIENT_SECRET;
const AUTOMATION_WEBHOOK_URL = process.env.AUTOMATION_WEBHOOK_URL;

const TPL_URLS = {
  "signature-lesker.html":     "https://static.baupart.de/mail-templates/signature-lesker.html",
  "signature-isserstedt.html": "https://static.baupart.de/mail-templates/signature-isserstedt.html",
  "signature-default.html":    "https://static.baupart.de/mail-templates/signature-default.html"
};

async function fetchTemplateWithETag(name) {
  const url = TPL_URLS[name];
  const head = await fetch(url, { method: "HEAD" });
  if (!head.ok) throw new Error(`Template HEAD failed ${head.status} ${url}`);
  const etag = head.headers.get("etag") || "";
  const body = await (await fetch(url, { cache: "no-store" })).text();
  return { etag, body };
}

async function renderWithLocalRenderer(templateStr, viewObj) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "sig-"));
  const tplPath = path.join(tmp, "tpl.html");
  const dataPath = path.join(tmp, "data.json");
  const outHtml = path.join(tmp, "out.html");
  const outTxt = path.join(tmp, "out.txt");
  await fs.writeFile(tplPath, templateStr, "utf8");
  await fs.writeFile(dataPath, JSON.stringify(viewObj), "utf8");

  const proc = spawn(process.execPath, [
    path.join(process.cwd(), "render.js"),
    "--template", tplPath,
    "--outHtml", outHtml,
    "--outTxt", outTxt,
    "--data", dataPath
  ], { stdio: ["ignore", "pipe", "pipe"] });

  const rc = await new Promise((resolve) => proc.on("close", resolve));
  if (rc !== 0) throw new Error("render.js failed");
  const html = await fs.readFile(outHtml, "utf8");
  const txt = await fs.readFile(outTxt, "utf8");
  return { html, txt };
}

async function callAutomationWebhook(payload) {
  const r = await fetch(AUTOMATION_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!r.ok) throw new Error(`Automation webhook failed ${r.status} ${await r.text()}`);
}

export default async function (context, myTimer) {
  const start = new Date();
  context.log(`Signature sync (beta) started at ${start.toISOString()}`);

  let processed = 0, updated = 0, deleted = 0, skipped = 0;

  try {
    await ensureContainer();

    const token = await getGraphToken(TENANT_ID, CLIENT_ID, CLIENT_SECRET);

    const tplCache = {};
    for (const name of Object.keys(TPL_URLS)) {
      const { etag, body } = await fetchTemplateWithETag(name);
      tplCache[name] = { etag, body };
      const last = await getTemplateETagOrNull(name);
      tplCache[name].changed = (etag && last) ? (etag !== last) : true;
    }

    for await (const u of listAllUsers(token)) {
      processed++;
      const upn = u.mail || u.userPrincipalName;

      let groupIds, templateName;
      try {
        groupIds = await getUserGroupIds(token, u.id);
        templateName = decideTemplateName(groupIds).name;
      } catch (e) {
        await callAutomationWebhook({ upn, delete: true });
        await deleteUserSigHash(upn);
        deleted++;
        continue;
      }

      const view = {
        OfficeLocation: u.officeLocation || "",
        DisplayName: u.displayName || "",
        CompanyName: u.companyName || "",
        Department: u.department || "",
        JobTitle: u.jobTitle || "",
        MobilePhone: u.mobilePhone || "",
        BusinessPhone: (u.businessPhones && u.businessPhones[0]) || "",
        Mail: upn,
        City: u.city || "",
        StreetAddress: u.streetAddress || "",
        PostalCode: u.postalCode || "",
        Pager: getPager(u) || ""
      };

      const tplStr = tplCache[templateName].body;
      const userSigHash = sha256(tplStr + "\n--\n" + JSON.stringify(view));

      const prevHash = await getUserSigHashOrNull(upn);
      const templateChanged = tplCache[templateName].changed;
      const userChanged = prevHash !== userSigHash;

      if (!templateChanged && !userChanged) { skipped++; continue; }

      try {
        const { html, txt } = await renderWithLocalRenderer(tplStr, view);
        await callAutomationWebhook({ upn, signatureHtml: html, signatureText: txt, autoAddSignature: true });
        await putUserSigHash(upn, userSigHash);
        updated++;
      } catch (e) {
        context.log.error(`Update failed for ${upn}: ${e.message}`);
      }

      if (processed % 50 === 0) await new Promise(r => setTimeout(r, 750));
    }

    for (const [name, v] of Object.entries(tplCache)) {
      if (v.etag) await putTemplateETag(name, v.etag);
    }

    context.log(`Done. processed=${processed}, updated=${updated}, deleted=${deleted}, skipped=${skipped}`);
  } catch (e) {
    context.log.error(`Fatal: ${e.message}`);
  }
}
import fetch from "node-fetch";

const tokenEndpoint = (tenant) => `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`;

export async function getGraphToken(tenantId, clientId, clientSecret) {
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials"
  });
  const r = await fetch(tokenEndpoint(tenantId), { method: "POST", body });
  if (!r.ok) throw new Error(`Token error: ${r.status} ${await r.text()}`);
  return (await r.json()).access_token;
}

// beta-Endpunkt für Hybrid/On-Prem Felder
export async function* listAllUsers(token) {
  let url = "https://graph.microsoft.com/beta/users?$select=id,displayName,mail,userPrincipalName,jobTitle,mobilePhone,businessPhones,department,officeLocation,companyName,city,streetAddress,postalCode,pager,onPremisesExtensionAttributes";
  while (url) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`Graph users error: ${r.status} ${await r.text()}`);
    const j = await r.json();
    for (const u of j.value) yield u;
    url = j["@odata.nextLink"];
  }
}

export function getPager(u) {
  if (u.pager) return u.pager;
  const ext = u.onPremisesExtensionAttributes;
  if (ext && ext.extensionAttribute1) return ext.extensionAttribute1;
  return "";
}

export async function getUserGroupIds(token, userId) {
  const url = `https://graph.microsoft.com/beta/users/${userId}/transitiveMemberOf/microsoft.graph.group?$select=id`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Graph groups error: ${r.status} ${await r.text()}`);
  const j = await r.json();
  return new Set((j.value || []).map(g => g.id));
}
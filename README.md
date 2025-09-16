# Outlook Roaming Signatures – Azure Function (Node.js) + Azure Automation

Diese Lösung setzt **Outlook Roaming Signaturen** für **alle Benutzer** in deinem Tenant.
Sie rendert Templates aus eurem CDN und setzt die Signatur via **Exchange Online**.
Es werden **nur Änderungen** ausgerollt (Delta), und bei **Graph-Fehlern** wird die Signatur entfernt.

## Features
- Gruppenbasiertes Mapping:
  - **Lesker** oder **40_Moers** → `signature-lesker.html`
  - **Isserstedt** → `signature-isserstedt.html`
  - Sonst → `signature-default.html`
- Stündlicher Timer (`0 0 * * * *`)
- Delta-Rollout (Template-ETag + Benutzer-Daten-Hash)
- **Pager**-Feld unterstützt (`user.pager` oder `extensionAttribute1`)
- Fehlerfall Graph → Signatur **löschen**
- GitHub Actions für Continuous Deployment
- Azure Automation Runbook (Webhook) setzt/entfernt Signaturen

## Struktur
```
.
├── SignaturesTimer/
│   ├── function.json
│   └── index.js
├── shared/
│   ├── graph.js
│   ├── decide.js
│   └── storage.js
├── automation/
│   └── Set-RoamingSignature.ps1
├── render.js
├── package.json
├── host.json
└── .github/workflows/deploy-function.yml
```

## Voraussetzungen
- Azure Function App (Node 20), Storage Account
- Azure Automation Account mit **ExchangeOnlineManagement**
- Enterprise App mit Berechtigungen:
  - Microsoft Graph **Application permissions**: `User.Read.All`, `Group.Read.All` (+ Admin Consent)
  - Exchange Online: **Exchange.ManageAsApp**
- Automation Variables:
  - `EXO_AppId` – App-ID
  - `EXO_Organization` – `<tenant>.onmicrosoft.com`
  - `EXO_CertThumb` – Zertifikat-Thumbprint
- Function App **App Settings**:
  - `TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`
  - `AUTOMATION_WEBHOOK_URL`
  - `AzureWebJobsStorage` (durch Azure gesetzt)

## Gruppen-IDs setzen
Ersetze in `shared/decide.js` die Platzhalter-GUIDs durch eure echten **Azure AD Gruppen-IDs**:
```js
export const GROUPS = {
  LESKER:     "11111111-1111-1111-1111-111111111111",
  MOERS:      "22222222-2222-2222-2222-222222222222",
  ISSERSTEDT: "33333333-3333-3333-3333-333333333333"
};
```

## Templates
Die Function lädt Templates von:
- `https://static.baupart.de/mail-templates/signature-lesker.html`
- `https://static.baupart.de/mail-templates/signature-isserstedt.html`
- `https://static.baupart.de/mail-templates/signature-default.html`

In den Templates stehen dir diese Platzhalter (Handlebars) zur Verfügung:
- `{{DisplayName}}`, `{{JobTitle}}`, `{{Department}}`, `{{CompanyName}}`
- `{{Mail}}`, `{{BusinessPhone}}`, `{{MobilePhone}}`, `{{Pager}}`
- `{{OfficeLocation}}`, `{{StreetAddress}}`, `{{PostalCode}}`, `{{City}}`

## Deployment (GitHub Actions)
1. Erstelle in GitHub das Secret **`AZURE_CREDENTIALS`** (Service Principal JSON).
2. Erstelle die Secrets **`AZURE_FUNCTIONAPP_NAME`** und optional **`AZURE_FUNCTIONAPP_RESOURCE_GROUP`**.
3. Push auf `main` triggert den Workflow `.github/workflows/deploy-function.yml`.

## Betrieb
- Die Function läuft **stündlich**. Änderungen an Templates/Benutzerdaten erkennt sie automatisch.
- Logs findest du in der Function App (Application Insights).
- Bei Fehlern in Graph-Calls wird die Signatur des Benutzers **entfernt**.

## Manuelles Testen lokal
```bash
npm i
func start
```

> Lokale Settings in `local.settings.json` nur für lokale Tests – nicht committen.
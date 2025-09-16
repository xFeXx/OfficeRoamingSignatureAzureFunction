/**
 * Render-CLI für HTML-Signaturtemplates.
 * Erwartet JSON-View mit Graph-nahen Feldnamen:
 * - OfficeLocation, DisplayName, CompanyName, Department, JobTitle
 * - MobilePhone, BusinessPhone, Mail
 * - City, StreetAddress, PostalCode
 * - Pager
 */
const fs = require('fs');
const path = require('path');

function safeRead(file, json = false) {
  try {
    const txt = fs.readFileSync(file, 'utf8');
    const cleanContent = txt.replace(/^\uFEFF/, '');
    return json ? JSON.parse(cleanContent) : cleanContent;
  } catch (e) {
    return json ? {} : '';
  }
}

function stripHtmlToTxt(html) {
  return html
    .replace(/<br\s*\/?>(?=\s*\n?)/gi, '\n')
    .replace(/<\/(p|div)>/gi, '\n')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function tryHandlebars() {
  try {
    const h = require('handlebars');
    require('handlebars-helpers')({ handlebars: h });
    return h;
  } catch (_) {
    return null;
  }
}

(function main() {
  const args = process.argv.slice(2);
  const getArg = (name, def = null) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : def;
  };

  const tplPath = getArg('template');
  const outHtml = getArg('outHtml');
  const outTxt = getArg('outTxt');
  const dataPath = getArg('data');

  if (!tplPath || !outHtml || !outTxt || !dataPath) {
    console.error('Usage: node render.js --template tpl.html --outHtml out.html --outTxt out.txt --data data.json');
    process.exit(2);
  }

  const tplStr = safeRead(tplPath);
  const view = safeRead(dataPath, true);

  const hbs = tryHandlebars();
  let html = '';
  if (hbs) {
    const tpl = hbs.compile(tplStr, { noEscape: false });
    html = tpl(view);
  } else {
    // Fallback: einfache Platzhalter {{Key}}
    html = tplStr.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (m, k) => (view[k] ?? ''));
  }

  fs.writeFileSync(outHtml, html, { encoding: 'utf8' });
  fs.writeFileSync(outTxt, stripHtmlToTxt(html), { encoding: 'utf8' });

  console.log(`Rendered: ${path.basename(outHtml)} + ${path.basename(outTxt)}`);
})();
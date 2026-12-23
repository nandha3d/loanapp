import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const DL_DIR = path.resolve('client-documentation/downloads');
const SLUGS = [
  'complete-user-manual',
  'administrator-guide',
  'branch-manager-guide',
  'teller-guide',
  'accountant-guide',
  'collection-agent-guide',
  'quick-start-guide',
  'daily-operations-checklist',
  'training-guide',
  'troubleshooting-guide',
];

const browser = await chromium.launch({ headless: true });
let count = 0;
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  for (const slug of SLUGS) {
    const htmlPath = path.join(DL_DIR, `${slug}.html`);
    const pdfPath = path.join(DL_DIR, `${slug}.pdf`);
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '14mm', bottom: '16mm', left: '12mm', right: '12mm' },
      displayHeaderFooter: true,
      headerTemplate: '<div style="font-size:8px;color:#666;width:100%;padding:0 12mm;">NidhiCore Finance — Client User Manual v1.0.0</div>',
      footerTemplate: '<div style="font-size:8px;color:#666;width:100%;padding:0 12mm;display:flex;justify-content:space-between;"><span>DEMO / NOT FOR FINANCIAL USE</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>',
    });
    const sz = fs.statSync(pdfPath).size;
    console.log(`PDF OK: ${slug}.pdf (${Math.round(sz / 1024)} KB)`);
    count++;
  }
} finally {
  await browser.close();
}
console.log(`DONE: ${count}/${SLUGS.length} PDFs generated.`);

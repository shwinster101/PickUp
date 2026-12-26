const { chromium } = require('playwright');
const PORT = process.env.PORT || 8000; // serve the repo root on this port first
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }).catch(async e => { console.log('launch fallback:', e.message.split('\n')[0]); return chromium.launch({ args: ['--no-sandbox'] }); });
  // A Wednesday at noon in Mar Vista, so the walk-on pick has a known answer whenever this runs.
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, permissions: ['geolocation'], geolocation: { latitude: 34.0187, longitude: -118.426 } });
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00-08:00'));
  const logs = [];
  page.on('console', m => logs.push(`[${m.type()}] ${m.text().slice(0, 300)}`));
  page.on('pageerror', e => logs.push(`[pageerror] ${String(e).slice(0, 300)}`));
  page.on('requestfailed', r => logs.push(`[requestfailed] ${r.url().slice(0, 120)} ${r.failure() && r.failure().errorText}`));
  page.on('response', r => { if (r.url().includes('maps.googleapis.com')) logs.push(`[maps response] ${r.status()} ${r.url().slice(0, 100)}`); });
  // This page reads the real backend: nothing here may write to it.
  await page.route(/supabase\.co\/(auth\/v1|rest\/v1\/rpc)\//, r => r.abort());
  // A slow app.js must not lose the map: Google's script has to wait for initMap (v1.4.0; was a blank map on some loads).
  await page.route('**/assets/js/app.js', async r => { await new Promise(ok => setTimeout(ok, 3000)); await r.continue(); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(12000);
  const result = await page.evaluate(() => ({
    mapReady: typeof state !== 'undefined' ? state.mapReady : 'n/a',
    dataReady: typeof state !== 'undefined' ? state.dataReady : 'n/a',
    courts: typeof COURTS !== 'undefined' ? COURTS.length : 'n/a',
    pins: document.querySelectorAll('.gm-pin').length,
    advancedPins: document.querySelectorAll('gmp-advanced-marker').length,
    listRows: document.querySelectorAll('#court-list .court-row, #court-list [data-id]').length,
    keyWarningShown: !!document.querySelector('#key-warning.shown'),
    mapLoadingHidden: !!document.querySelector('#map-loading.hidden'),
    hasGoogle: typeof google !== 'undefined' && !!(google.maps),
    hasAdvanced: typeof google !== 'undefined' && !!(google.maps && google.maps.marker && google.maps.marker.AdvancedMarkerElement),
    theme: document.documentElement.getAttribute('data-theme'), authDialog: !!Array.from(document.querySelectorAll('div')).find(d => d.textContent && d.textContent.includes("can't load Google Maps correctly")), devWatermark: document.body.innerText.includes('For development purposes only'),
  }));
  // Word budget (v1.5.1): what the page says before a tap, without the court rows and the map, and the fullest court's panel.
  const words = (sel) => page.evaluate(q => document.querySelector(q).innerText.split(/\s+/).filter(x => /\w/.test(x)).length, sel);
  result.words = { page: await words('body') - await words('#court-list') - await words('#map') };
  await page.click('#walk-on-now');
  await page.waitForSelector('#court-run .run-name');
  result.run = await page.evaluate(() => ({ card: document.getElementById('court-run').innerText.replace(/\s+/g, ' '), pins: [...document.querySelectorAll('.gm-pin')].map(p => p.textContent).join(), lines: state.runLines.length }));
  result.words.run = await words('#court-run');
  await page.click('#court-run .run-name');
  await page.waitForSelector('#detail-panel.open');
  result.words.panel = await words('#detail-panel');
  await page.evaluate(() => { closeDetail(); setRun(null); });
  await page.clock.setFixedTime(new Date('2026-12-23T18:00:00-08:00'));
  result.unlitOpenAfterDark = await page.evaluate(() => { renderAll(); return COURTS.filter(c => c.lights !== 'yes' && c.lights !== 'some' && state.markers[c.id]._pinEl.classList.contains('open')).length; });
  console.log(JSON.stringify(result, null, 2));
  await page.screenshot({ path: process.argv[2] || '/tmp/oc.png', fullPage: false });
  console.log('--- console/log lines (' + logs.length + ')');
  logs.forEach(l => console.log(l));
  await browser.close();
  if (!(result.pins > 0 && result.pins === result.courts && result.listRows > 0)) { console.error('FAILED: every court needs a pin'); process.exit(1); }
  if (!/^Stop 1 .* mi · .*Got a court\?.*If it’s full: /.test(result.run.card) || result.run.pins !== '1,2' || result.run.lines !== 2) { console.error('FAILED: the court run'); process.exit(1); }
  if (result.unlitOpenAfterDark) { console.error('FAILED: an unlit court shown open after dark'); process.exit(1); }
  if (result.words.page > 90 || result.words.panel > 95 || result.words.run > 50) { console.error('FAILED: over the word budget', result.words); process.exit(1); }
})().catch(e => { console.error('FAILED', e); process.exit(1); });

// Camera page with the views of the Nuke flight as a saved camera path → out/control-camera.png
// (run after "video-cs2.cjs nuke nuke-flight", while CS2 is still on Nuke).
const path = require('path');
const { BASE, OUT, launch } = require('./lib.cjs');

async function main() {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 1150 } });
  await page.goto(`${BASE}/control/camera`);
  await page.getByText('Views & paths').first().click();
  const add = page.getByRole('button', { name: '+ Path' });
  while (await add.count()) await add.first().click();
  await page.getByPlaceholder('Path 1').fill('Outside overview');
  await page.locator('input[type=number]').first().fill('9');
  await page.getByRole('button', { name: 'Save path' }).click();
  await page.waitForTimeout(1500);
  if (await page.getByRole('button', { name: '+ Path' }).count()) { // saving clears the selection
    while (await add.count()) await add.first().click();
  }
  await page.waitForTimeout(6000); // the "saved" message is gone
  await page.screenshot({ path: path.join(OUT, 'control-camera.png') });
  await browser.close();
}

main().catch((error) => { console.error(error); process.exit(1); });

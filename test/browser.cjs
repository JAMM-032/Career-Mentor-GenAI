const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const base = process.env.MENTOR_URL || 'http://127.0.0.1:4173';
const prototype = process.env.PROTOTYPE_URL;
const output = process.env.SCREENSHOT_DIR || 'test-results';
const viewports = [{ width: 1280, height: 800 }, { width: 390, height: 844 }];
const sample = 'I enjoyed creating interactive art for my A-level project.';

async function screenshot(page, name) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.ok(fits, 'Horizontal overflow in ' + name);
  await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true });
}

async function answer(page, text) {
  await page.getByRole('textbox', { name: 'Your answer' }).fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Preparing' }).waitFor({ state: 'hidden' });
}

async function walk(page, suffix) {
  await page.goto(base);
  await page.getByText('Practice mode', { exact: true }).waitFor();
  assert.equal(await page.getByRole('progressbar').getAttribute('value'), '0');
  await page.route('**/api/interview', route => route.fulfill({
    status: 503, json: { error: 'The mentor is temporarily unavailable. Please try again.' },
  }), { times: 1 });
  await answer(page, sample);
  await page.getByRole('alert').getByText('The mentor is temporarily unavailable.').waitFor();
  await page.reload();
  await page.getByText(sample, { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Retry answer' }).click();
  await page.getByRole('progressbar').filter({ hasText: '25%' }).waitFor();
  await screenshot(page, 'mvp-interview-' + suffix);
  await answer(page, 'I enjoy bringing artwork and code together.');
  await answer(page, 'I have used Python and I like visual communication.');
  await answer(page, 'I would like to explore research with practical projects.');
  assert.equal(await page.getByRole('progressbar').getAttribute('value'), '100');
  await page.getByRole('button', { name: 'Skip optional question' }).click();
  await page.getByRole('link', { name: 'Review your experiences' }).click();
  await screenshot(page, 'mvp-experiences-' + suffix);

  await page.getByRole('link', { name: /Interests I enjoyed/ }).click();
  await screenshot(page, 'mvp-experience-detail-' + suffix);
  await page.getByRole('link', { name: 'View source answer' }).click();
  await page.waitForFunction(() => document.activeElement.id.startsWith('message-'));
  await page.getByRole('link', { name: 'Experiences', exact: true }).click();
  await page.getByRole('link', { name: /Passions I enjoy/ }).click();
  await page.getByRole('button', { name: 'Edit detail' }).click();
  await page.getByLabel('Detail in your own words').fill('I enjoy testing art with people, then improving it.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('link', { name: 'All experiences' }).click();
  await page.getByRole('link', { name: /Skills and strengths I have used Python/ }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Remove detail' }).click();
  await page.getByRole('heading', { name: 'Your experiences' }).waitFor();
  assert.equal(await page.getByRole('link', { name: /I have used Python/ }).count(), 0);
  await page.getByRole('button', { name: 'Add an experience' }).click();
  await page.getByLabel('Detail in your own words').fill('Long example ' + 'x'.repeat(550));
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('link', { name: /Long example/ }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Remove detail' }).click();
  await page.getByRole('heading', { name: 'Your experiences' }).waitFor();
  await page.getByRole('button', { name: 'Add an experience' }).click();
  await page.getByLabel('Category').selectOption('constraints');
  await page.getByLabel('Detail in your own words').fill('I need free options.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('link', { name: 'Stored information' }).click();
  await page.getByText('I need free options.', { exact: true }).waitFor();
  await screenshot(page, 'mvp-memory-' + suffix);
  await page.getByRole('link', { name: 'Experiences', exact: false }).last().click();
  await page.getByRole('button', { name: 'Confirm profile and explore options' }).click();

  await page.getByRole('button', { name: 'Suggest career options' }).click();
  const options = page.locator('.option-card');
  await options.nth(2).waitFor();
  assert.equal(await options.count(), 3);
  assert.equal(await page.locator('.option-card blockquote').getByText('I have used Python', { exact: false }).count(), 0);
  const creative = options.filter({ has: page.getByRole('heading', { name: 'Creative technology', exact: true }) });
  await creative.getByRole('blockquote').getByText(sample).waitFor();
  const games = options.filter({ has: page.getByRole('heading', { name: 'Accessible game development' }) });
  await games.getByRole('button', { name: 'Reject option' }).click();
  await page.getByText('Rejected Accessible game development.').waitFor();
  await page.getByRole('button', { name: 'Propose an option' }).click();
  await page.getByLabel('Career direction').fill('Creative computing research');
  await page.getByLabel('What interests you about it?').fill('I want to explore how people use creative software.');
  await page.getByLabel('Qualifications to explore').fill('Computing and research methods');
  await page.getByLabel('Typical roles').fill('Research assistant');
  await page.getByLabel('Possible progression').fill('Explore a small study, then consider further study.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Proposed Creative computing research.').waitFor();

  await creative.getByRole('button', { name: 'Create roadmap' }).click();
  await page.getByRole('heading', { name: 'Your next steps' }).waitFor();
  const kept = page.getByRole('checkbox', { name: /Ask a peer or tutor/ });
  await kept.check();
  await page.getByLabel('What would you like to change?').fill('Add a research exercise.');
  await page.getByRole('button', { name: 'Preview revision' }).click();
  await page.getByRole('heading', { name: 'Proposed revision' }).waitFor();
  assert.equal(await kept.isChecked(), true);
  assert.equal(await page.getByRole('checkbox', { name: /Write one research question/ }).count(), 0);
  await page.getByRole('button', { name: 'Apply revision' }).click();
  await page.getByRole('checkbox', { name: /Write one research question/ }).waitFor();
  assert.equal(await kept.isChecked(), true);
  await page.getByText('Applied a mentor revision.', { exact: true }).waitFor();
  await screenshot(page, 'mvp-roadmap-detail-' + suffix);
  await page.getByRole('link', { name: 'All roadmaps' }).click();
  await page.getByText('25% complete', { exact: true }).waitFor();
  await screenshot(page, 'mvp-roadmaps-' + suffix);

  await page.reload();
  await page.getByText('25% complete', { exact: true }).waitFor();
  const reopened = await page.context().newPage();
  await reopened.goto(base + '/#/roadmaps');
  await reopened.getByText('Choose a career option to create your first roadmap.').waitFor();
  await reopened.close();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('heading', { name: 'Discover your interests & strengths' }).waitFor();
  assert.equal(await page.getByRole('progressbar').getAttribute('value'), '0');
  assert.equal(await page.evaluate(() => sessionStorage.getItem('career-mentor-session-v1')), null);
}

async function reference(page, suffix) {
  for (const [name, route] of Object.entries({
    interview: 'interview', experiences: 'experiences', 'experience-detail': 'experiences/creative', memory: 'memory',
    roadmaps: 'roadmaps', 'roadmap-detail': 'roadmaps/creative-tech',
  })) {
    await page.goto(prototype + '/#/' + route);
    await page.locator('h1').waitFor();
    await screenshot(page, 'prototype-' + name + '-' + suffix);
  }
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--disable-gpu'] });
  try {
    for (const viewport of viewports) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const suffix = viewport.width > 760 ? 'desktop' : 'mobile';
      await walk(page, suffix);
      if (prototype) await reference(page, suffix);
      assert.deepEqual(errors, []);
      await context.close();
      console.log('Passed ' + suffix + ' browser walkthrough.');
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

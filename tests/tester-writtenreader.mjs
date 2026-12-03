/**
 * Tester feedback for The Written Reader.
 * One page, every question optional, blanks serialized as (unanswered).
 *
 * Formspree is never contacted. Chrome resolves formspree.io to
 * 127.0.0.1, and every request to that host is answered locally.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'tester-writtenreader.html'), 'utf8');
const shots = '/opt/cursor/artifacts';
mkdirSync(shots, { recursive: true });

const ENDPOINT = 'https://formspree.io/f/xljbqqzw';
const SUBJECT = 'The Written Reader tester feedback';

const QUESTIONS = [
  {
    title: '1. Who is filling this out?',
    choices: [
      ['radio', 'who', 'Me, I read the paper'],
      ['radio', 'who', "I'm buying it for someone else"],
    ],
    texts: [],
  },
  {
    title: '2. Signing up was:',
    choices: [
      ['radio', 'signup', 'Very easy'],
      ['radio', 'signup', 'Easy enough'],
      ['radio', 'signup', 'Hard'],
    ],
    texts: [['block', 'What got in the way?']],
  },
  {
    title: '3. How did you read your paper?',
    choices: [
      ['checkbox', 'how', 'Phone'],
      ['checkbox', 'how', 'Tablet'],
      ['checkbox', 'how', 'Computer'],
      ['checkbox', 'how', 'Printed at home'],
    ],
    texts: [],
  },
  {
    title: '4. Reading on a screen was:',
    choices: [
      ['radio', 'screen', 'Easy'],
      ['radio', 'screen', 'OK'],
      ['radio', 'screen', 'Hard'],
      ['radio', 'screen', "I didn't read it on a screen"],
    ],
    texts: [],
  },
  {
    title: '5. Printing at home:',
    choices: [
      ['radio', 'print', 'Worked well'],
      ['radio', 'print', 'Worked, with some trouble'],
      ['radio', 'print', "Didn't work"],
      ['radio', 'print', "I didn't print it"],
    ],
    texts: [['happened', 'What happened?']],
  },
  {
    title: '6. Length (24 pages):',
    choices: [
      ['radio', 'length', 'Too short'],
      ['radio', 'length', 'About right'],
      ['radio', 'length', 'Too long'],
    ],
    texts: [],
  },
  {
    title: '7. Type size:',
    choices: [
      ['radio', 'typesize', 'Too small'],
      ['radio', 'typesize', 'About right'],
      ['radio', 'typesize', 'Too large'],
    ],
    texts: [],
  },
  {
    title: '8. The personal pages (chosen topics and city) fit the reader:',
    choices: [
      ['radio', 'fit', 'Very well'],
      ['radio', 'fit', 'Somewhat'],
      ['radio', 'fit', 'Not really'],
    ],
    texts: [['fitbetter', 'What would make them fit better?']],
  },
  {
    title: '9. Did you notice any mistakes, such as wrong facts, typos, missing pages or the wrong city or weather?',
    choices: [
      ['radio', 'mistakes', 'No'],
      ['radio', 'mistakes', 'Yes'],
    ],
    texts: [['where', 'Where?']],
  },
  {
    title: '10. Would you pay for The Written Reader?',
    choices: [
      ['radio', 'pay', 'Yes'],
      ['radio', 'pay', 'Maybe'],
      ['radio', 'pay', 'No'],
    ],
    texts: [],
  },
  {
    title: '11. What monthly price feels fair?',
    choices: [
      ['radio', 'price', 'Under $5'],
      ['radio', 'price', '$5 to $9'],
      ['radio', 'price', '$10 to $14'],
      ['radio', 'price', '$15 to $19'],
      ['radio', 'price', '$20 or more'],
      ['radio', 'price', 'Not sure'],
    ],
    texts: [],
  },
  {
    title: "12. Anything else you'd like us to know?",
    choices: [],
    texts: [['anything', "Anything else you'd like us to know?"]],
  },
];

const BLANK = `THE WRITTEN READER: TESTER FEEDBACK

1. Who is filling this out? (unanswered)
2. Signing up was: (unanswered)
   What got in the way? (unanswered)
3. How did you read your paper? (unanswered)
4. Reading on a screen was: (unanswered)
5. Printing at home: (unanswered)
   What happened? (unanswered)
6. Length (24 pages): (unanswered)
7. Type size: (unanswered)
8. The personal pages (chosen topics and city) fit the reader: (unanswered)
   What would make them fit better? (unanswered)
9. Did you notice any mistakes, such as wrong facts, typos, missing pages or the wrong city or weather? (unanswered)
   Where? (unanswered)
10. Would you pay for The Written Reader? (unanswered)
11. What monthly price feels fair? (unanswered)
12. Anything else you'd like us to know? (unanswered)

Thank you!`;

const FILLED = `THE WRITTEN READER: TESTER FEEDBACK

1. Who is filling this out? Me, I read the paper
2. Signing up was: Hard
   What got in the way? The sign-up code was hard to find.
3. How did you read your paper? Phone; Computer
4. Reading on a screen was: (unanswered)
5. Printing at home: Worked, with some trouble
   What happened? (unanswered)
6. Length (24 pages): About right
7. Type size: Too small
8. The personal pages (chosen topics and city) fit the reader: Not really
   What would make them fit better? More local news.
9. Did you notice any mistakes, such as wrong facts, typos, missing pages or the wrong city or weather? No
   Where? (unanswered)
10. Would you pay for The Written Reader? Maybe
11. What monthly price feels fair? $5 to $9
12. Anything else you'd like us to know? (unanswered)

Thank you!`;

function waitFor(pred) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (pred()) resolve();
      else if (Date.now() - start > 5000) reject(new Error('timed out waiting for mocked request'));
      else setTimeout(tick, 20);
    };
    tick();
  });
}

function listen() {
  const pageHtml = Buffer.from(html);
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      if (req.url === '/tester-writtenreader.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(pageHtml);
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function assertInOrder(hay, parts) {
  let at = 0;
  for (const part of parts) {
    const i = hay.indexOf(part, at);
    assert.notEqual(i, -1, 'missing or out of order: ' + part);
    at = i + part.length;
  }
}

function staticChecks() {
  assert.equal(html.includes('(skipped)'), false, 'blank marker must be (unanswered)');
  assert.match(html, /const A=x=>x\|\|'\(unanswered\)';/);
  assert.match(html, /<title>The Written Reader: Tester feedback<\/title>/);
  assert.match(html, /<h1>The Written Reader: Tester feedback<\/h1>/);
  assert.equal((html.match(/The Written Reader: Tester feedback/g) || []).length, 2);
  assert.equal((html.match(/Thanks for testing The Written Reader\. This takes about 5 minutes\./g) || []).length, 1);
  assert.match(html, /SUBJ="The Written Reader tester feedback"/);
  assert.match(html, /HEAD="THE WRITTEN READER: TESTER FEEDBACK"/);
  const ids = [...html.matchAll(/formspree\.io\/f\/([a-z0-9]+)/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['xljbqqzw']);
  assert.equal((html.match(/https:\/\/formspree\.io\/f\/xljbqqzw/g) || []).length, 1);
  assert.equal(html.includes('mnppdyak'), false);
  assert.match(html, /Your answers are used only to improve The Written Reader and remain private\./);
  assert.match(html, /Thank you, this will help shape your next paper\./);
  assert.match(html, />Thank you, sent\.</);
  assert.match(html, /Your answers were sent\. You can close this page\./);
  assert.match(html, /We could not send your answers\./);
  assert.match(html, /divad\.bot\+journal@mail\.grokbot\.com/);
  assert.equal((html.match(/<h2>/g) || []).length, 12);
  assert.equal((html.match(/>Complete and send</g) || []).length, 1);
  assert.equal((html.match(/id="sendbtn"/g) || []).length, 1);
  assert.doesNotMatch(html, /reading level/i);
  assert.doesNotMatch(html, /Review answers|Print this page|window\.print|@media print/);
  assert.doesNotMatch(html, /type="email"|type="password"|name="email"|name="name"|name="address"/);
  assert.equal(html.includes('required'), false);
  assert.equal((html.match(/<form/g) || []).length, 1);
  assert.doesNotMatch(html, /<form[^>]*action=/);

  const order = [];
  for (const q of QUESTIONS) {
    order.push(q.title);
    for (const [type, name, value] of q.choices) {
      order.push(`type="${type}" name="${name}" value="${value}"`);
    }
    for (const [id, label] of q.texts) {
      order.push(label);
      order.push(`id="${id}"`);
    }
  }
  order.push('Your answers are used only to improve The Written Reader and remain private.');
  order.push('Thank you, this will help shape your next paper.');
  order.push('>Complete and send<');
  assertInOrder(html, order);

  const script = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(script, 'inline script');
  assert.match(script[1], /https:\/\/formspree\.io\/f\/xljbqqzw/);
  assert.equal(script[1].includes('mnppdyak'), false);
  const syntaxFile = join(tmpdir(), 'tester-writtenreader-inline.js');
  writeFileSync(syntaxFile, script[1]);
  try {
    execFileSync(process.execPath, ['--check', syntaxFile], { stdio: 'pipe' });
  } finally {
    unlinkSync(syntaxFile);
  }
  console.log('inline script node --check passed');

  const untouched = execFileSync(
    'git',
    ['status', '--porcelain', '--',
      'feedback-issue1-b7q2k.html',
      'followup-1.html',
      'followup-2.html',
      'followup-3.html',
      'followup-amy-2.html',
      'followup-amy-3.html',
      'index.html',
      'intake-writtenweekly.html'],
    { cwd: root, encoding: 'utf8' },
  );
  assert.equal(untouched, '', 'older pages must stay unchanged');
  console.log('static checks passed');
}

async function readQuestions(page) {
  return page.$$eval('.q', (nodes) => nodes.map((q) => ({
    title: q.querySelector('h2').textContent,
    choices: [...q.querySelectorAll('label.opt input')].map((input) => [
      input.type,
      input.name,
      input.value,
      input.closest('label').querySelector('span').textContent,
    ]),
    texts: [...q.querySelectorAll('textarea')].map((area) => {
      const label = area.closest('label');
      const name = label
        ? label.childNodes[0].textContent.trim()
        : area.getAttribute('aria-label');
      return [area.id, name];
    }),
  })));
}

async function assertTapTargets(page, width) {
  await page.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
  const result = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    const els = [...document.querySelectorAll('#formwrap label.opt, #formwrap textarea, #sendbtn')];
    const small = els.filter((el) => el.getClientRects().length > 0).map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        h: Math.round(rect.height),
        w: Math.round(rect.width),
        text: (el.innerText || el.getAttribute('aria-label') || el.id || '').replace(/\s+/g, ' ').slice(0, 80),
      };
    }).filter((item) => item.h < 44 || item.w < 44);
    const visibleQuestions = [...document.querySelectorAll('.q')].filter((el) => el.getClientRects().length > 0).length;
    return { overflow, small, visibleQuestions };
  });
  assert.equal(result.overflow, false, 'horizontal overflow at ' + width);
  assert.equal(result.visibleQuestions, 12, 'all questions visible at ' + width);
  assert.deepEqual(result.small, [], 'tap targets under 44px at ' + width);
}

async function fill(page) {
  await page.click('input[name="who"][value="I\'m buying it for someone else"]');
  await page.click('input[name="who"][value="Me, I read the paper"]');
  const who = await page.$$eval('input[name="who"]', (els) => els.filter((el) => el.checked).map((el) => el.value));
  assert.deepEqual(who, ['Me, I read the paper']);

  await page.click('input[name="signup"][value="Very easy"]');
  await page.click('input[name="signup"][value="Easy enough"]');
  await page.click('input[name="signup"][value="Hard"]');
  const signup = await page.$$eval('input[name="signup"]', (els) => els.filter((el) => el.checked).map((el) => el.value));
  assert.deepEqual(signup, ['Hard']);
  await page.locator('#block').fill('The sign-up code was hard to find.');

  await page.click('input[name="how"][value="Phone"]');
  await page.click('input[name="how"][value="Tablet"]');
  await page.click('input[name="how"][value="Computer"]');
  await page.click('input[name="how"][value="Printed at home"]');
  await page.click('input[name="how"][value="Tablet"]');
  await page.click('input[name="how"][value="Printed at home"]');
  const how = await page.$$eval('input[name="how"]', (els) => els.filter((el) => el.checked).map((el) => el.value));
  assert.deepEqual(how, ['Phone', 'Computer']);

  await page.click('input[name="print"][value="Didn\'t work"]');
  await page.click('input[name="print"][value="Worked, with some trouble"]');
  await page.click('input[name="length"][value="Too long"]');
  await page.click('input[name="length"][value="About right"]');
  await page.click('input[name="typesize"][value="Too small"]');
  await page.click('input[name="fit"][value="Very well"]');
  await page.click('input[name="fit"][value="Not really"]');
  await page.locator('#fitbetter').fill('More local news.');
  await page.click('input[name="mistakes"][value="Yes"]');
  await page.click('input[name="mistakes"][value="No"]');
  await page.click('input[name="pay"][value="Yes"]');
  await page.click('input[name="pay"][value="Maybe"]');
  await page.click('input[name="price"][value="Under $5"]');
  await page.click('input[name="price"][value="$5 to $9"]');

  const screen = await page.$$eval('input[name="screen"]', (els) => els.filter((el) => el.checked).map((el) => el.value));
  assert.deepEqual(screen, []);
  assert.equal(await page.$eval('#happened', (el) => el.value), '');
  assert.equal(await page.$eval('#where', (el) => el.value), '');
  assert.equal(await page.$eval('#anything', (el) => el.value), '');
}

function arm(page, mode, hits, gate) {
  return page.setRequestInterception(true).then(() => {
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('formspree.io')) {
        if (req.method() === 'OPTIONS') {
          req.respond({
            status: 204,
            headers: {
              'access-control-allow-origin': '*',
              'access-control-allow-methods': 'POST, OPTIONS',
              'access-control-allow-headers': 'accept, content-type',
            },
          });
          return;
        }
        hits.push({
          url,
          method: req.method(),
          headers: req.headers(),
          postData: req.postData(),
        });
        gate.promise.then(() => {
          const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
          if (mode === 'success') {
            req.respond({ status: 200, headers: cors, body: '{"ok":true}' });
          } else if (mode === 'http') {
            req.respond({ status: 422, headers: cors, body: '{"error":"mock"}' });
          } else {
            req.abort('failed');
          }
        });
        return;
      }
      if (url.startsWith('http://127.0.0.1')) {
        req.continue();
        return;
      }
      req.abort('blockedbyclient');
    });
  });
}

function assertPosted(hit) {
  assert.equal(hit.url, ENDPOINT);
  assert.equal(hit.method, 'POST');
  assert.match(hit.headers.accept, /application\/json/);
  assert.match(hit.headers['content-type'], /^application\/json/);
  const body = JSON.parse(hit.postData);
  assert.deepEqual(Object.keys(body).sort(), ['_subject', 'message']);
  assert.equal(body._subject, SUBJECT);
  assert.equal(body.message, FILLED);
  assert.equal(body.message.includes('(skipped)'), false);
  assert.equal((body.message.match(/\(unanswered\)/g) || []).length, 4);
}

async function openPage(browser, port, mode) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const hits = [];
  let release;
  const gate = { promise: new Promise((resolve) => { release = resolve; }) };
  await arm(page, mode, hits, gate);
  await page.goto(`http://127.0.0.1:${port}/tester-writtenreader.html`, { waitUntil: 'load' });
  return { page, hits, release };
}

async function run() {
  staticChecks();
  const server = await listen();
  const { port } = server.address();
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome-stable',
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--host-resolver-rules=MAP formspree.io 127.0.0.1, MAP www.formspree.io 127.0.0.1',
    ],
  });
  try {
    const blankPage = await browser.newPage();
    await blankPage.setRequestInterception(true);
    blankPage.on('request', (req) => {
      if (req.url().includes('formspree.io')) req.abort('failed');
      else req.continue();
    });
    await blankPage.goto(`http://127.0.0.1:${port}/tester-writtenreader.html`, { waitUntil: 'load' });

    const found = await readQuestions(blankPage);
    assert.equal(found.length, 12);
    assert.deepEqual(found, QUESTIONS.map((q) => ({
      title: q.title,
      choices: q.choices.map(([type, name, value]) => [type, name, value, value]),
      texts: q.texts,
    })));
    const buttons = await blankPage.$$eval('button', (els) => els.map((el) => el.textContent));
    assert.deepEqual(buttons, [
      'Complete and send',
      'Send by email instead (email app will open)',
      'Copy answers',
      'Back to the form',
    ]);
    assert.equal(buttons.filter((text) => text === 'Complete and send').length, 1);
    const ending = await blankPage.$eval('#formwrap', (el) => el.innerText);
    const privacyAt = ending.indexOf('Your answers are used only to improve The Written Reader and remain private.');
    const closingAt = ending.indexOf('Thank you, this will help shape your next paper.');
    const buttonAt = ending.indexOf('Complete and send');
    const lastQ = ending.indexOf("12. Anything else you'd like us to know?");
    assert.ok(lastQ !== -1 && lastQ < privacyAt && privacyAt < closingAt && closingAt < buttonAt);

    await assertTapTargets(blankPage, 320);
    await assertTapTargets(blankPage, 390);
    console.log('phone layout passed');
    await blankPage.screenshot({ path: join(shots, 'tester_writtenreader_phone_top.png') });
    await blankPage.evaluate(() => document.getElementById('sendbtn').scrollIntoView({ block: 'end' }));
    await blankPage.screenshot({ path: join(shots, 'tester_writtenreader_phone_end.png') });

    const blank = await blankPage.evaluate(() => build());
    assert.equal(blank, BLANK);
    assert.equal((blank.match(/\(unanswered\)/g) || []).length, 16);
    assert.equal(blank.includes('(skipped)'), false);
    await blankPage.close();
    console.log('blank serialization passed');

    const ok = await openPage(browser, port, 'success');
    await fill(ok.page);
    const message = await ok.page.evaluate(() => build());
    assert.equal(message, FILLED);
    console.log('filled serialization passed');
    await ok.page.evaluate(() => document.getElementById('block').scrollIntoView({ block: 'center' }));
    await ok.page.screenshot({ path: join(shots, 'tester_writtenreader_filled.png') });
    const sendPromise = ok.page.click('#sendbtn');
    await ok.page.waitForFunction(() => document.getElementById('sendbtn').textContent === 'Sending...');
    await waitFor(() => ok.hits.length === 1);
    assert.equal(ok.hits.length, 1);
    assertPosted(ok.hits[0]);
    ok.release();
    await sendPromise;
    await ok.page.waitForFunction(() => document.getElementById('okv').style.display === 'block');
    assert.equal(await ok.page.$eval('#okv h1', (el) => el.textContent), 'Thank you, sent.');
    assert.equal(await ok.page.$eval('#okv p', (el) => el.textContent), 'Your answers were sent. You can close this page.');
    assert.equal(await ok.page.$eval('#failv', (el) => el.style.display), 'none');
    assert.equal(await ok.page.$eval('#formwrap', (el) => el.style.display), 'none');
    await ok.page.screenshot({ path: join(shots, 'tester_writtenreader_success.png') });
    console.log('mock success passed');

    for (const mode of ['http', 'abort']) {
      const fail = await openPage(browser, port, mode);
      await fill(fail.page);
      const pending = fail.page.click('#sendbtn');
      await fail.page.waitForFunction(() => document.getElementById('sendbtn').textContent === 'Sending...');
      await waitFor(() => fail.hits.length === 1);
      assert.equal(fail.hits.length, 1);
      assertPosted(fail.hits[0]);
      fail.release();
      await pending;
      await fail.page.waitForFunction(() => document.getElementById('failv').style.display === 'block');
      assert.equal(await fail.page.$eval('#failv h1', (el) => el.textContent), 'We could not send your answers.');
      assert.equal(await fail.page.$eval('#okv', (el) => el.style.display), 'none');
      const failButtons = await fail.page.$$eval('#failv button', (els) => els.map((el) => el.textContent));
      assert.deepEqual(failButtons, [
        'Send by email instead (email app will open)',
        'Copy answers',
        'Back to the form',
      ]);
      const usesMailto = await fail.page.evaluate(() => document.documentElement.innerHTML.includes("location.href='mailto:'+E"));
      assert.equal(usesMailto, true);
      if (mode === 'http') await fail.page.screenshot({ path: join(shots, 'tester_writtenreader_failure.png') });
      await fail.page.click('button.big.sec[onclick="edit()"]');
      assert.equal(await fail.page.$eval('#formwrap', (el) => el.style.display), 'block');
      assert.equal(await fail.page.$eval('#sendbtn', (el) => el.textContent), 'Complete and send');
      assert.equal(await fail.page.$eval('input[name="signup"]:checked', (el) => el.value), 'Hard');
      assert.equal(await fail.page.$eval('#block', (el) => el.value), 'The sign-up code was hard to find.');
      console.log('mock failure', mode, 'passed');
      await fail.page.close();
    }
    assert.equal(ok.hits.length, 1, 'success path must post once');
    await ok.page.close();
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  console.log('ALL TESTS PASSED');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

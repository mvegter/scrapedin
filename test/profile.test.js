const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const puppeteer = require('puppeteer')
const { extractProfileData } = require('../src/profile/profile')
const scrollProfileCardsIntoView = require('../src/profile/scrollProfileCardsIntoView')
const seeMoreButtons = require('../src/profile/seeMoreButtons')

let browser

before(async () => { browser = await puppeteer.launch() })
after(async () => { await browser.close() })

const extractPositions = async (experienceHtml) => {
  const page = await browser.newPage()
  await page.setContent(`
    <h1>Test Person</h1>
    <section><h2>Experience</h2><div>${experienceHtml}</div></section>
  `)
  const { positions } = await extractProfileData(page)
  await page.close()
  return positions
}

test('single-role entry maps title, company, date and location', async () => {
  const positions = await extractPositions(`
    <div componentkey="entity-collection-1">
      <a href="https://www.linkedin.com/company/12345/">
        <p>Software Engineer</p>
        <p>Acme Corp · Full-time</p>
        <p>Jun 2026 - Present · 6 mos</p>
      </a>
      <p>Present</p>
      <p>Springfield, Oregon, United States</p>
      <div data-testid="expandable-text-box"><p>Building the platform.</p></div>
      <p>Java and +3 skills</p>
    </div>
  `)

  assert.deepEqual(positions, [{
    title: 'Software Engineer',
    companyName: 'Acme Corp',
    link: 'https://www.linkedin.com/company/12345/',
    url: 'https://www.linkedin.com/company/12345/',
    location: 'Springfield, Oregon, United States',
    description: 'Building the platform.',
    date: 'Jun 2026 - Present',
    date1: 'Jun 2026',
    date2: 'Present'
  }])
})

test('single-role entry without location leaves location empty', async () => {
  const positions = await extractPositions(`
    <div componentkey="entity-collection-1">
      <p>Intern</p>
      <p>Example BV</p>
      <p>Feb 2019 - Jun 2019 · 5 mos</p>
      <div data-testid="expandable-text-box"><p>Automation work.</p></div>
    </div>
  `)

  assert.equal(positions[0].title, 'Intern')
  assert.equal(positions[0].companyName, 'Example BV')
  assert.equal(positions[0].date, 'Feb 2019 - Jun 2019')
  assert.equal(positions[0].location, '')
})

test('top card is the section headed by the profile name', async () => {
  const page = await browser.newPage()
  await page.setContent(`
    <title>Test Person | LinkedIn</title>
    <section><h2>People you may know</h2>${'<p>Other Member</p><p>Engineer at Somewhere, Utrecht</p>'.repeat(10)}</section>
    <section><h2>Test Person</h2><p>Software Engineer at Acme Corp</p><p>Springfield, Oregon, United States</p></section>
  `)
  const { profile } = await extractProfileData(page)
  await page.close()

  assert.equal(profile.name, 'Test Person')
  assert.equal(profile.headline, 'Software Engineer at Acme Corp')
  assert.equal(profile.location, 'Springfield, Oregon, United States')
})

test('profile cards rendered lazily inside an inner scroll container get loaded', async () => {
  const page = await browser.newPage()
  await page.setViewport({ width: 800, height: 600 })
  await page.setContent(`
    <style>html, body { margin: 0; height: 100%; overflow: hidden } main { height: 100%; overflow: auto }</style>
    <main>
      <div style="height: 5000px"></div>
      <div id="profileCardsExperienceOnlytest"></div>
    </main>
    <script>
      const card = document.getElementById('profileCardsExperienceOnlytest')
      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) card.innerHTML = '<section><h2>Experience</h2></section>'
      }).observe(card)
    </script>
  `)
  await scrollProfileCardsIntoView(page)
  const headings = await page.evaluate(() => [...document.querySelectorAll('section h2')].map(h => h.textContent))
  await page.close()

  assert.deepEqual(headings, ['Experience'])
})

test('show-more clicks stay inside profile cards and never open activity posts', async () => {
  const page = await browser.newPage()
  await page.setContent(`
    <section><h2>Activity</h2>
      <button data-testid="expandable-text-button" onclick="document.title = 'navigated to post'">more</button>
    </section>
    <div id="profileCardsExperienceOnlytest">
      <section><h2>Experience</h2>
        <button data-testid="expandable-text-button" onclick="this.textContent = 'expanded'">more</button>
      </section>
    </div>
  `)
  await seeMoreButtons.clickAll(page)
  const result = await page.evaluate(() => ({
    title: document.title,
    experienceButton: document.querySelector('#profileCardsExperienceOnlytest button').textContent
  }))
  await page.close()

  assert.deepEqual(result, { title: '', experienceButton: 'expanded' })
})

test('description keeps paragraph breaks', async () => {
  const positions = await extractPositions(`
    <div componentkey="entity-collection-1">
      <p>Software Engineer</p>
      <p>Acme Corp · Full-time</p>
      <p>Jun 2026 - Present · 6 mos</p>
      <p><span data-testid="expandable-text-box">First paragraph.<br><br>Second paragraph.</span></p>
    </div>
  `)

  assert.equal(positions[0].description, 'First paragraph.\n\nSecond paragraph.')
})

test('project description is the text box after the project name', async () => {
  const page = await browser.newPage()
  await page.setContent(`
    <h1>Test Person</h1>
    <section><div><h2>Projects</h2></div><div>
      <div>
        <p><span data-testid="expandable-text-box">Example Project</span></p>
        <p>Feb 2020 – Jun 2020</p>
        <p><span data-testid="expandable-text-box">A project description.</span></p>
      </div>
    </div></section>
  `)
  const { projects } = await extractProfileData(page)
  await page.close()

  assert.equal(projects[0].name, 'Example Project')
  assert.equal(projects[0].description, 'A project description.')
})

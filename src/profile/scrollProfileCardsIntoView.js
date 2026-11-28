const logger = require('../logger')(__filename)

const TIMEOUT_AFTER_SCROLL = 1200

// The profile scrolls inside an inner container, so scrolling the window never triggers the lazily rendered cards.
module.exports = async (page) => {
  const cardIds = await page.evaluate(() => [...document.querySelectorAll('[id^="profileCards"]')].map(e => e.id))
  if (cardIds.length === 0) {
    logger.warn('no profile cards found')
    return
  }

  for (const id of cardIds) {
    await page.evaluate((id) => document.getElementById(id).scrollIntoView({ block: 'center' }), id)
    await new Promise(resolve => setTimeout(resolve, TIMEOUT_AFTER_SCROLL))
  }
  logger.info(`scrolled ${cardIds.length} profile cards into view`)
}

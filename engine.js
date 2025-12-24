// engine.js - The Core Weapon (v2025)

const { chromium } = require('playwright-extra');
const stealth = require('puppeteer-extra-plugin-stealth')();

chromium.use(stealth);

// --- Argument Parsing ---
const args = process.argv.slice(2).reduce((acc, arg, i, arr) => {
    if (arg.startsWith('--')) {
        const key = arg.substring(2);
        const next = arr[i + 1];
        if (next && !next.startsWith('--')) {
            acc[key] = isNaN(next) ? next : Number(next);
        } else {
            acc[key] = true;
        }
    } else if (!arr[i - 1] || !arr[i - 1].startsWith('--')) {
        if (!acc.proxy) acc.proxy = arg;
        else if (!acc.keyword) acc.keyword = arg;
        else if (!acc.targetUrl) acc.targetUrl = arg;
    }
    return acc;
}, {});

// --- Helper Functions ---

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1) + min);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function humanType(page, selector, text) {
    for (const char of text) {
        await page.type(selector, char, { delay: randomInt(50, 200) });
    }
}

async function moveMouseBezier(page, start, end) {
    const control1 = { x: start.x + (end.x - start.x) * 0.2 + randomInt(-50, 50), y: start.y + (end.y - start.y) * 0.8 + randomInt(-50, 50) };
    const control2 = { x: start.x + (end.x - start.x) * 0.8 + randomInt(-50, 50), y: start.y + (end.y - start.y) * 0.2 + randomInt(-50, 50) };
    const steps = 50;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = Math.pow(1 - t, 3) * start.x + 3 * Math.pow(1 - t, 2) * t * control1.x + 3 * (1 - t) * Math.pow(t, 2) * control2.x + Math.pow(t, 3) * end.x;
        const y = Math.pow(1 - t, 3) * start.y + 3 * Math.pow(1 - t, 2) * t * control1.y + 3 * (1 - t) * Math.pow(t, 2) * control2.y + Math.pow(t, 3) * end.y;
        await page.mouse.move(x, y);
        await sleep(randomInt(5, 15));
    }
}

/**
 * Simulates human-like scrolling with micro-scrolls and reading pauses.
 * @param {import('playwright').Page} page
 * @param {number} minInterval - Min ms between scrolls.
 * @param {number} maxInterval - Max ms between scrolls.
 * @param {number} scrollDuration - Total duration of scrolling in seconds.
 */
async function humanScroll(page, minInterval, maxInterval, scrollDuration) {
    const startTime = Date.now();
    while ((Date.now() - startTime) / 1000 < scrollDuration) {
        const scrollAmount = randomInt(50, 250) * (Math.random() > 0.5 ? 1 : -1);
        await page.evaluate(scroll => window.scrollBy(0, scroll), scrollAmount);
        await sleep(randomInt(minInterval, maxInterval)); // Reading pause
    }
}


// --- Main Execution ---

(async () => {
    const { proxy, keyword, targetUrl, minScroll = 500, maxScroll = 2000, minDwell = 60, maxDwell = 120 } = args;

    if (!proxy || !keyword || !targetUrl) {
        console.error('Error: Missing arguments. Usage: node engine.js <proxy> <keyword> <target_url> [--minScroll N] [--maxScroll N] [--minDwell N] [--maxDwell N]');
        process.exit(1);
    }

    const [ip, port, username, password] = proxy.split(':');
    console.log(`[INFO] Session Start | Proxy: ${ip}:${port} | Keyword: ${keyword}`);

    const browser = await chromium.launch({
        headless: "new", // Use the new headless mode
        proxy: { server: `${ip}:${port}`, username, password }
    });

    const context = await browser.newContext({
        viewport: { width: randomInt(1280, 1920), height: randomInt(720, 1080) },
        locale: 'en-US',
        timezoneId: 'America/New_York',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36',
        extraHTTPHeaders: { 'Referer': 'https://www.google.com/' },
    });

    const page = await context.newPage();

    try {
        console.log('[INFO] Navigating to Bing.com');
        await page.goto('https://www.bing.com/', { waitUntil: 'networkidle' });
        await sleep(randomInt(1000, 2000));

        console.log(`[INFO] Typing keyword: "${keyword}"`);
        await humanType(page, '#sb_form_q', keyword);
        await page.keyboard.press('Enter');

        console.log('[INFO] Simulating result scanning...');
        await page.waitForSelector('.b_algo', { timeout: 10000 });
        await humanScroll(page, minScroll, maxScroll, 5); // Scroll for 5 seconds

        console.log(`[INFO] Searching for target URL: ${targetUrl}`);
        // Selector Resilience: Find link by partial href match
        const link = await page.$(`a[href*="${targetUrl}"]`);

        if (!link) {
            throw new Error(`Target URL containing "${targetUrl}" not found.`);
        }

        const linkPosition = await link.boundingBox();
        if (!linkPosition) {
            throw new Error('Could not get bounding box for the target link.');
        }

        console.log('[INFO] Target link found. Executing Bezier mouse movement...');
        await moveMouseBezier(page, { x: randomInt(100, 300), y: randomInt(100, 300) }, { x: linkPosition.x + linkPosition.width / 2, y: linkPosition.y + linkPosition.height / 2 });

        console.log('[INFO] Clicking target link.');
        await link.click();

        const dwellTime = randomInt(minDwell, maxDwell);
        console.log(`[INFO] Dwell phase started. Duration: ${dwellTime} seconds.`);
        await page.waitForLoadState('networkidle');
        
        const dwellStartTime = Date.now();
        // Send dwell time to stdout for the progress bar
        console.log(`DWELL_TIME:${dwellTime}`);

        while ((Date.now() - dwellStartTime) / 1000 < dwellTime) {
            await humanScroll(page, minScroll, maxScroll, 5); // Scroll for 5s intervals
            await page.mouse.move(randomInt(100, 500), randomInt(100, 500), { steps: 10 });
            await sleep(randomInt(2000, 5000));
        }

        console.log('[SUCCESS] Dwell phase complete. Mission accomplished.');

    } catch (error) {
        console.error(`[ERROR] ${error.message}`);
        await page.screenshot({ path: `logs/error_${Date.now()}.png` });
    } finally {
        await browser.close();
        console.log('[INFO] Session closed.');
    }
})();
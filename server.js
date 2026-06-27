const { chromium } = require("playwright");
const express = require('express');
const path = require("path");
const app = express()
const port = 3000
const fs = require("fs");
const TurndownService = require("turndown");

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "_",
  strongDelimiter: "**",
  hr: "---",
});

async function askAI(text) {
  const browser = await chromium.launch({
    headless: true,
  });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "vi-VN",
    timezoneId: "Asia/Seoul",
    colorScheme: "light",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36",
    extraHTTPHeaders: {
      "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
    },
  });

  const page = await context.newPage();
  await page.waitForTimeout(500);

  await page.goto("https://gemini.google.com/app");
  await page.waitForTimeout(500);

  await page.locator('.ql-editor').fill(text);
  await page.waitForTimeout(500);

  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);

  await page.waitForSelector('[id^="model-response-message-content"]');
  await page.waitForTimeout(500);

  let previousText = "";
  let stableCount = 0;

  const MAX_WAIT_MS = 30000;
    const startTime = Date.now();

    while (stableCount < 2) {
    if (Date.now() - startTime > MAX_WAIT_MS) {
        throw new Error("Timeout: Gemini không phản hồi sau 30 giây");
    }
    await page.waitForTimeout(2000);
    const currentText = await page
      .locator('[id^="model-response-message-content"]')
      .last()
      .textContent();

    if (currentText === previousText && currentText.length > 0) {
      stableCount++;
    } else {
      stableCount = 0;
      previousText = currentText;
    }
  }

  const content = await page
    .locator('[id^="model-response-message-content"]')
    .last()
    .textContent();

  const html = await page
      .locator('[id^="model-response-message-content"]')
      .last()
      .innerHTML();
  
    const markdown = turndown.turndown(html);
  
    fs.writeFileSync("output.md", markdown);

  return {
    prompt: text,
    response: content,
    markdown,
    timestamp: new Date().toISOString(),
  };
  } finally {
  await browser.close(); // ✅ Luôn chạy dù có lỗi
}
}

app.use(express.json());
app.use(express.static("public"));

app.post("/ask", async (req, res) => {
  try {
    const { text } = req.body;

    if (!text) {
      return res.status(400).json({ error: "Thiếu field 'prompt'" });
    }

    const result = await askAI(text); // ✅ askAI lo hết, chỉ cần lấy result

    res.json(result); // ✅ Trả về cho frontend
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});


app.listen(port, () => {
  console.log(`http://localhost:3000/`)
})
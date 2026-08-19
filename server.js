const { chromium } = require("playwright");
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

async function askGemini(text) {
  const browser = await chromium.launch({
    headless: false,
  });

  try {
    const context = await browser.newContext({
      viewport: {
        width: 1440,
        height: 900,
      },
      locale: "vi-VN",
      timezoneId: "Asia/Seoul",
      colorScheme: "light",

      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36",

      extraHTTPHeaders: {
        "Accept-Language":
          "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
      },
    });

    const page = await context.newPage();

    await page.goto("https://gemini.google.com/app", {
      waitUntil: "domcontentloaded",
    });

    // chờ ô nhập
    const input = page.locator(".ql-editor");

    await input.waitFor({
      state: "visible",
      timeout: 15000,
    });

    // nhập prompt
    await input.fill(text);

    // gửi
    await page.keyboard.press("Enter");

    // chờ Gemini tạo response đầu tiên
    const responses = page.locator(
      '[id^="model-response-message-content"]'
    );

    await responses.last().waitFor({
      state: "visible",
      timeout: 30000,
    });

    let previousText = "";
    let stableCount = 0;

    const MAX_WAIT_MS = 120000;
    const startTime = Date.now();

    while (stableCount < 3) {
      if (Date.now() - startTime > MAX_WAIT_MS) {
        throw new Error(
          "Timeout: Gemini không phản hồi hoàn chỉnh sau 120 giây"
        );
      }

      await page.waitForTimeout(1500);

      const currentText =
        (await responses.last().textContent()) || "";

      if (
        currentText === previousText &&
        currentText.trim().length > 0
      ) {
        stableCount++;
      } else {
        stableCount = 0;
        previousText = currentText;
      }
    }

    // lấy response text
    const content =
      (await responses.last().textContent()) || "";

    // lấy HTML để giữ markdown/code/list...
    const html = await responses.last().innerHTML();

    const markdown = turndown.turndown(html);

    fs.writeFileSync(
      "output.md",
      markdown,
      "utf8"
    );

    return {
      prompt: text,
      response: content,
      markdown,
      timestamp: new Date().toISOString(),
    };
  } finally {
    await browser.close();
  }
}


// test
(async () => {
  try {
    const result = await askGemini(
      "Viết một function JavaScript tính Fibonacci."
    );

    console.log(result);
  } catch (error) {
    console.error("[ERROR]", error);
  }
})();
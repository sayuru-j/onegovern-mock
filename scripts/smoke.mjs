import puppeteer from "puppeteer-core";
import fs from "node:fs";

const base = "http://127.0.0.1:5173";
const out = "/opt/cursor/artifacts";
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync("docs/screenshots", { recursive: true });

const routes = [
  ["/", "overview"],
  ["/access", "access-risk"],
  ["/access/users", "users"],
  ["/access/users/u-priya-nair", "user-detail"],
  ["/access/groups", "groups"],
  ["/access/groups/g-all-company", "group-detail"],
  ["/access/sites", "sites"],
  ["/access/sites/s-matter", "site-detail"],
  ["/access/mirror", "mirror"],
  ["/access/trail", "trail"],
  ["/access/lens", "lens"],
  ["/access/sweep", "sweep"],
  ["/access/outsider", "outsider"],
  ["/access/exposure", "exposure"],
  ["/data", "content"],
  ["/data/activity", "activity"],
  ["/data/files", "files"],
  ["/data/inactivity", "inactivity"],
  ["/data/storage", "storage"],
  ["/data/policies", "policies"],
  ["/govern/reviews", "reviews"],
  ["/govern/reviews/camp-guests", "review-detail"],
  ["/govern/provisioning", "provisioning"],
  ["/govern/lifecycle", "lifecycle"],
  ["/govern/alerts", "alerts"],
  ["/govern/roles", "roles"],
  ["/reports", "reports"],
  ["/settings", "settings"],
  ["/settings/tenants", "tenants"],
  ["/settings/data-status", "data-status"],
];

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome-stable",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(`PAGE ${error.message}`));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`CONSOLE ${message.text()}`);
});

async function shot(name) {
  const file = `${out}/screenshot_${name}.png`;
  await page.screenshot({ path: file, fullPage: false });
  fs.copyFileSync(file, `docs/screenshots/${name}.png`);
}

async function text(selector) {
  return page.$eval(selector, (node) => node.textContent?.trim() ?? "");
}

const keyShots = new Set(["overview", "users", "user-detail", "lens", "sweep", "files", "data-status", "exposure", "reviews", "sites"]);

for (const [route, name] of routes) {
  await page.goto(base + route, { waitUntil: "networkidle0" });
  await page.waitForFunction(() => !document.querySelector("[aria-busy='true']"), { timeout: 8000 });
  await page.waitForSelector("h1", { timeout: 8000 });
  if (keyShots.has(name)) await shot(name);
}

const coldHome = await (async () => {
  await page.goto(base + "/", { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-testid='metric-cold-value']");
  return text("[data-testid='metric-cold-value']");
})();
await page.goto(base + "/data", { waitUntil: "networkidle0" });
await page.waitForSelector("[data-testid='metric-cold-value']");
const coldContent = await text("[data-testid='metric-cold-value']");
await page.goto(base + "/data/files", { waitUntil: "networkidle0" });
await page.waitForSelector("[data-testid='metric-cold-value']");
const coldFiles = await text("[data-testid='metric-cold-value']");
await page.goto(base + "/access/users", { waitUntil: "networkidle0" });
await page.waitForSelector("[data-testid='table-total']");
const usersTotal = await text("[data-testid='table-total']");
const usersCard = await text("[data-testid='metric-users-value']");
const bodyUsers = await page.evaluate(() => document.body.innerText);
await page.goto(base + "/access/sweep", { waitUntil: "networkidle0" });
await page.waitForSelector("h1");
const sweepText = await page.evaluate(() => document.body.innerText);
await page.click("button[role='tab']::-p-text(Live removal)").catch(async () => {
  const tabs = await page.$$("button[role='tab']");
  for (const tab of tabs) {
    const label = await tab.evaluate((node) => node.textContent);
    if (label?.includes("Live removal")) await tab.click();
  }
});
await page.waitForFunction(() => document.body.innerText.includes("Execute"));
const executeDisabled = await page.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent === "Execute")?.disabled ?? null);

await page.goto(base + "/settings/data-status", { waitUntil: "networkidle0" });
await page.waitForFunction(() => document.body.innerText.includes("Retry"));
await shot("data-status-error");
await page.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent === "Retry")?.click());
await page.waitForFunction(() => !document.body.innerText.includes("Last run failed"), { timeout: 4000 });

await page.goto(base + "/access/users", { waitUntil: "networkidle0" });
await page.waitForSelector("input[placeholder='Search by name, email or department']");
await page.type("input[placeholder='Search by name, email or department']", "zzzz-not-a-person");
await page.waitForFunction(() => document.body.innerText.includes("No matching users"));
await shot("users-empty");

await page.goto(base + "/", { waitUntil: "networkidle0" });
await page.click("button[aria-label^='Account menu']");
await page.waitForFunction(() => document.body.innerText.includes("Use dark theme"));
await page.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent === "Use dark theme")?.click());
await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
await page.waitForSelector("[data-testid='metric-cold-value']");
await shot("overview-dark");

await page.keyboard.down("Control");
await page.keyboard.press("KeyK");
await page.keyboard.up("Control");
await page.waitForSelector("input[placeholder='Search people, sites, groups and pages']");
await page.type("input[placeholder='Search people, sites, groups and pages']", "Helen");
await page.waitForFunction(() => document.body.innerText.includes("helen.cho@fabrikam.com"));
await shot("search-helen");

const checks = {
  coldHome,
  coldContent,
  coldFiles,
  coldMatch: coldHome === coldContent && coldContent === coldFiles,
  usersTotal,
  usersCard,
  usersMatch: usersTotal.startsWith(usersCard),
  noUnknown: !bodyUsers.includes("Unknown file") && !bodyUsers.includes("#EXT#"),
  sweepDisabledCopy: sweepText.includes("Live removal is disabled"),
  executeDisabled,
};
console.log(JSON.stringify({ checks, errors }, null, 2));
if (!checks.coldMatch || !checks.usersMatch || checks.executeDisabled !== true || errors.length) process.exitCode = 1;
await browser.close();

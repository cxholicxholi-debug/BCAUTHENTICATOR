// Run with: npm test   (no database or Discord connection needed)
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.join(__dirname, "..");
let failed = 0;
const check = (name, fn) =>
  Promise.resolve().then(fn).then(
    () => console.log(`  ok   ${name}`),
    (e) => { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
  );

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (f.name === "node_modules" || f.name === "scripts") continue;
    const p = path.join(dir, f.name);
    f.isDirectory() ? walk(p, out) : f.name.endsWith(".js") && out.push(p);
  }
  return out;
}

(async () => {
  console.log("Loading every file");
  for (const file of walk(root).filter((f) => path.basename(f) !== "index.js")) {
    await check(path.relative(root, file), () => require(file));
  }

  console.log("\nPer-server behaviour");
  const GuildSettings = require("../schemas/guildsettings");
  GuildSettings.updateOne = async () => ({});
  const settings = require("../utils/settings");
  const { runWithGuild } = require("../utils/context");
  const { serverName } = require("../utils/brand");
  const secrets = require("../utils/secrets");
  const { getRobloxCreds } = require("../utils/robloxCreds");

  await check("servers do not share settings", async () => {
    await settings.set("A", "tickets", "staffRoleId", "111");
    await settings.set("B", "tickets", "staffRoleId", "222");
    assert.equal(settings.get("tickets", "staffRoleId", "A"), "111");
    assert.equal(settings.get("tickets", "staffRoleId", "B"), "222");
    assert.equal(settings.get("tickets", "staffRoleId", "C"), undefined);
  });

  await check("a new server inherits no IDs", () => {
    assert.deepEqual(settings.section("gameBan", "NEW"), {});
    assert.equal(settings.section("infractions", "NEW").strikeThreshold, 3);
  });

  await check("section() follows the current server automatically", async () => {
    const a = await runWithGuild("A", async () => { await null; return settings.section("tickets").staffRoleId; });
    const b = await runWithGuild("B", async () => { await null; return settings.section("tickets").staffRoleId; });
    assert.equal(a, "111");
    assert.equal(b, "222");
    assert.equal(settings.section("tickets").staffRoleId, undefined); // no server = nothing leaks
  });

  await check("community name defaults to British Columbia, Canada and is editable per server", async () => {
    assert.equal(serverName("X"), "British Columbia, Canada");
    await settings.set("A", "branding", "serverName", "My Server");
    assert.equal(serverName("A"), "My Server");
    assert.equal(serverName("B"), "British Columbia, Canada");
  });

  await check("Roblox credentials are per server", async () => {
    await settings.set("A", "roblox", "universeId", "12345");
    await settings.set("A", "roblox", "apiKey", secrets.encrypt("key-for-A-0000"));
    assert.equal(getRobloxCreds("A").apiKey, "key-for-A-0000");
    assert.equal(getRobloxCreds("A").universeId, "12345");
    assert.deepEqual(getRobloxCreds("B"), { universeId: null, apiKey: null });
  });

  await check("fillMissing never overwrites a server's own choice", async () => {
    await settings.set("D", "moderation", "logChannelId", "mine");
    await settings.fillMissing("D", { moderation: { logChannelId: "legacy", reportChannelId: "r" } });
    assert.equal(settings.get("moderation", "logChannelId", "D"), "mine");
    assert.equal(settings.get("moderation", "reportChannelId", "D"), "r");
  });

  await check("a setting cleared on purpose is not refilled from legacy values", async () => {
    await settings.set("E", "moderation", "logChannelId", null);
    await settings.fillMissing("E", { moderation: { logChannelId: "legacy" } });
    assert.equal(settings.get("moderation", "logChannelId", "E"), null);
  });

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
  process.exit(failed ? 1 : 0);
})();

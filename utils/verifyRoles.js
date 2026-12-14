// Which roles this server uses for "Verified" and "Unverified" (set up with /verify config).
const { getConfig } = require("./verifyCore");

const TTL = 60_000;
const cache = new Map();

async function verifyRoles(guildId) {
  const hit = cache.get(guildId);
  if (hit && hit.expires > Date.now()) return hit.value;

  const config = await getConfig(guildId).lean().catch(() => null);
  const value = {
    enabled: Boolean(config?.Enabled),
    verifiedRoleId: config?.VerifiedRoleId || config?.VerifiedRole || null,
    unverifiedRoleId: config?.UnverifiedRoleId || config?.UnverifiedRole || null,
  };
  cache.set(guildId, { value, expires: Date.now() + TTL });
  return value;
}

module.exports = { verifyRoles };

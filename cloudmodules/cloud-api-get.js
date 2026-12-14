const axios = require('axios');
const { requireRobloxCreds } = require('../utils/robloxCreds');

async function fetchUserRestrictions(nextPageToken = '', guildId) {
  const { universeId, apiKey } = requireRobloxCreds(guildId);
  let url = `https://apis.roblox.com/cloud/v2/universes/${universeId}/user-restrictions?maxPageSize=10`;
  if (nextPageToken) {
      url += `&pageToken=${nextPageToken}`;
  }

  try {
    const response = await axios.get(url, {
      headers: {
          'x-api-key': apiKey
      }})
    return response.data;
  } catch (error) {
    console.error('Error:', error.response ? error.response.data : error.message);
    throw error;
  }
}

module.exports = fetchUserRestrictions;

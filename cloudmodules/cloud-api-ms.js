const axios = require('axios').default
const { requireRobloxCreds } = require('../utils/robloxCreds');

async function messageSend(Message, Topic, guildId) {
    const { universeId, apiKey } = requireRobloxCreds(guildId);

    try {
        const response = await axios.post(
            `https://apis.roblox.com/messaging-service/v1/universes/${universeId}/topics/${Topic}`,
            {
                'message': Message
            },
            {
                headers: {
                    'x-api-key': apiKey,
                    'Content-Type': 'application/json'
                }
            }
        )
        return response.status;

    } catch (error) {
        console.error('Error:', error.response ? error.response.data : error.message);
        throw error;
      }
}

module.exports = messageSend;

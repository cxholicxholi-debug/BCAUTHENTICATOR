const axios = require('axios');
const { requireRobloxCreds } = require('../utils/robloxCreds');

const API_URL = 'https://apis.roblox.com/cloud/v2/universes';

// Uses the Roblox universe and API key of the current server (saved with /set-api-key)
function loadCreds(guildId) {
    try {
        const { universeId, apiKey } = requireRobloxCreds(guildId);
        return { UNIVERSE_ID: universeId, API_KEY: apiKey };
    } catch {
        throw new Error('Roblox API key or universe ID is missing for this server. Run /set-api-key.');
    }
}

function getErrorDetails(error) {
    const errors = error.response?.data?.errors;

    if (Array.isArray(errors) && errors.length > 0) {
        return errors
            .map(item => item.message)
            .filter(Boolean)
            .join(', ');
    }

    return error.response?.data?.message ||
        error.message ||
        'Unknown error';
}

async function updateUserRestriction(
    action,
    userid,
    duration,
    privateReason,
    displayReason,
    excludeAlts,
    guildId
) {
    const { UNIVERSE_ID, API_KEY } = loadCreds(guildId);

    if (!/^\d+$/.test(String(userid))) {
        throw new Error('Roblox user ID must be numeric.');
    }

    const apiKey = API_KEY.trim();

    const url =
        `${API_URL}/${encodeURIComponent(String(UNIVERSE_ID).trim())}` +
        `/user-restrictions/${encodeURIComponent(String(userid))}`;

    const gameJoinRestriction = {
        active: Boolean(action),
        privateReason: String(privateReason ?? ''),
        displayReason: String(displayReason ?? '')
    };

    const durationSeconds = Number(duration);

    if (action && Number.isFinite(durationSeconds) && durationSeconds > 0) {
        gameJoinRestriction.duration = `${durationSeconds}s`;
    }

    if (excludeAlts !== null && excludeAlts !== undefined) {
        gameJoinRestriction.excludeAltAccounts = Boolean(excludeAlts);
    }

    try {
        const response = await axios.patch(
            url,
            { gameJoinRestriction },
            {
                headers: {
                    'x-api-key': apiKey,
                    'Content-Type': 'application/json'
                },
                timeout: 15000
            }
        );

        return response.status;
    } catch (error) {
        const status = error.response?.status;
        const details = getErrorDetails(error);

        if (status === 401) {
            throw new Error(
                `Roblox rejected this server's API key (401 Unauthorized). ` +
                `Check that the key is correct, active, and not revoked. ` +
                `Roblox response: ${details}`
            );
        }

        if (status === 403) {
            throw new Error(
                `Roblox denied this request (403 Forbidden). ` +
                `Check the API key permissions and access to this universe. ` +
                `Roblox response: ${details}`
            );
        }

        throw new Error(
            `Roblox restriction request failed` +
            `${status ? ` (HTTP ${status})` : ''}: ${details}`
        );
    }
}

module.exports = updateUserRestriction;

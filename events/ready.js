const { sweepClosedTickets } = require('../utils/ticketMaintenance');
const { startSessionScheduler } = require('../utils/sessionScheduler');

module.exports = {
    name: 'clientReady',
    once: true,
    async execute(client) {
        client.user.setPresence({
            activities: [{
                name: 'British Columbia, Canada 🇨🇦',
                type: 4 // Custom
            }],
            status: 'online'
        });

        await sweepClosedTickets(client);
        startSessionScheduler(client);
    },
};
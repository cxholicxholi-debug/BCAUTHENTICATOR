const mongoose = require('mongoose');

const commandSettingsSchema = new mongoose.Schema({
    Guild: {
        type: String,
        required: true,
        unique: true
    },
    updateDisabled: {
        type: Boolean,
        default: false
    }
});

module.exports = mongoose.model(
    'CommandSettings',
    commandSettingsSchema
);
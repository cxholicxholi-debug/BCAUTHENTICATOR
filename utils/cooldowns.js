const cooldowns = new Set();

module.exports = {
  has(userId) {
    return cooldowns.has(userId);
  },

  add(userId, time = 5000) {
    cooldowns.add(userId);
    setTimeout(() => cooldowns.delete(userId), time);
  }
};
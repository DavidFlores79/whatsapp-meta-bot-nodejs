/**
 * Hide a phone number in logs, keeping the last 4 digits to tell customers apart.
 */
const maskPhone = (phone) => (phone ? `***${String(phone).slice(-4)}` : 'unknown');

module.exports = { maskPhone };

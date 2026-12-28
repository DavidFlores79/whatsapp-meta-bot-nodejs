const AIUsage = require('../models/AIUsage');

const MAX_REPLIES_PER_HOUR = 30;
const MAX_REPLIES_PER_DAY = 100;
const LIMIT_NOTICE =
  'Recibimos muchos mensajes tuyos en poco tiempo. Quedaron guardados, pero el asistente automático podrá responderte de nuevo más tarde.';

const DAY_MS = 24 * 60 * 60 * 1000;

async function countReply(key) {
  const usage = await AIUsage.findOneAndUpdate(
    { _id: key },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + 2 * DAY_MS) } },
    { upsert: true, returnDocument: 'after' }
  );
  return usage.count;
}

const usageKeys = (userId) => {
  const now = new Date().toISOString();
  return { hour: `${userId}:hour:${now.slice(0, 13)}`, day: `${userId}:day:${now.slice(0, 10)}` };
};

/**
 * Tell whether the customer already used all the AI replies, without counting a new one.
 */
async function isAILimitReached(userId) {
  try {
    const { hour, day } = usageKeys(userId);
    const usages = await AIUsage.find({ _id: { $in: [hour, day] } });
    const countOf = key => usages.find(usage => usage._id === key)?.count || 0;
    return countOf(hour) >= MAX_REPLIES_PER_HOUR || countOf(day) >= MAX_REPLIES_PER_DAY;
  } catch (error) {
    console.error('⚠️ Could not check the AI reply limit:', error.message);
    return false;
  }
}

/**
 * Count one AI reply for the customer and tell whether it can be sent.
 * The notice is returned only the first time a limit is passed in a day.
 * @returns {Promise<{allowed: boolean, notice: string|null}>}
 */
async function registerAIReply(userId) {
  try {
    const { hour, day } = usageKeys(userId);
    const allowed = (await countReply(hour)) <= MAX_REPLIES_PER_HOUR && (await countReply(day)) <= MAX_REPLIES_PER_DAY;
    if (!allowed) {
      const isFirstNotice = (await countReply(`${day}:notice`)) === 1;
      return { allowed: false, notice: isFirstNotice ? LIMIT_NOTICE : null };
    }
  } catch (error) {
    // A database problem must not leave customers without an answer
    console.error('⚠️ Could not check the AI reply limit:', error.message);
  }
  return { allowed: true, notice: null };
}

module.exports = { isAILimitReached, registerAIReply, MAX_REPLIES_PER_HOUR, MAX_REPLIES_PER_DAY, LIMIT_NOTICE };

// Streak math and backup checking. No screen code in here.

export const APPS = {
  reddit: 'Reddit',
  shorts: 'YouTube Shorts',
  reels: 'Instagram Reels',
  other: 'Other',
};

export const REASONS = {
  eating: 'Eating',
  bored: 'Bored',
  bed: 'In bed',
  stressed: 'Stressed',
};

export function newData(now) {
  return { version: 1, startedAt: now.toISOString(), slips: [] };
}

export function addSlip(data, app, now) {
  return { ...data, slips: [...data.slips, { at: now.toISOString(), app }] };
}

export function removeSlip(data, index) {
  return { ...data, slips: data.slips.filter((_, i) => i !== index) };
}

export function removeLastSlip(data) {
  return removeSlip(data, data.slips.length - 1);
}

export function setLastReason(data, why) {
  return { ...data, slips: data.slips.with(-1, { ...data.slips.at(-1), why }) };
}

export function currentStreakMs(data, now) {
  const last = data.slips.at(-1)?.at ?? data.startedAt;
  return Math.max(0, now.getTime() - Date.parse(last));
}

export function bestStreakMs(data, now) {
  const times = [data.startedAt, ...data.slips.map((s) => s.at)].map((t) => Date.parse(t));
  times.push(now.getTime());
  let best = 0;
  for (let i = 1; i < times.length; i++) best = Math.max(best, times[i] - times[i - 1]);
  return best;
}

export function countByApp(data) {
  const counts = Object.fromEntries(Object.keys(APPS).map((key) => [key, 0]));
  for (const slip of data.slips) counts[slip.app] += 1;
  return counts;
}

export function countByReason(data) {
  const counts = Object.fromEntries(Object.keys(REASONS).map((key) => [key, 0]));
  for (const slip of data.slips) if (slip.why) counts[slip.why] += 1;
  return counts;
}

export function splitDuration(ms) {
  const total = Math.floor(ms / 1000);
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor(total / 3600) % 24,
    minutes: Math.floor(total / 60) % 60,
    seconds: total % 60,
  };
}

const isTime = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));

export function parseBackup(text) {
  const bad = new Error("That file isn't a Scroll Free backup. Nothing was changed.");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw bad;
  }
  const ok = data?.version === 1
    && isTime(data.startedAt)
    && Array.isArray(data.slips)
    && data.slips.every((s) => isTime(s?.at) && Object.hasOwn(APPS, s.app)
      && (s.why === undefined || Object.hasOwn(REASONS, s.why)));
  if (!ok) throw bad;
  const slips = data.slips
    .map(({ at, app, why }) => (why ? { at, app, why } : { at, app }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return { version: 1, startedAt: data.startedAt, slips };
}

/**
 * Calendar-day streak and learning progress analytics utilities.
 *
 * Uses local calendar dates (YYYY-MM-DD) instead of fixed 24-hour subtraction
 * so streaks stay exact across midnight, month/year boundaries, time-zone shifts,
 * and DST spring-forward / fall-back transitions.
 */

const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Format a Date as a local calendar key `YYYY-MM-DD`.
 */
export function dayKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return dayKey(new Date());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Validate whether a string is a real Gregorian calendar `YYYY-MM-DD` date key.
 */
export function isValidDayKey(value) {
  if (typeof value !== 'string') return false;
  const m = DAY_KEY_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const check = new Date(y, mo - 1, d);
  return (
    check.getFullYear() === y &&
    check.getMonth() === mo - 1 &&
    check.getDate() === d
  );
}

/**
 * Shift a calendar date key by `deltaDays` whole calendar days (DST-safe).
 */
export function shiftDayKey(keyOrDate, deltaDays) {
  let y;
  let mo;
  let d;
  if (typeof keyOrDate === 'string' && isValidDayKey(keyOrDate)) {
    const [, ys, ms, ds] = DAY_KEY_RE.exec(keyOrDate);
    y = Number(ys);
    mo = Number(ms) - 1;
    d = Number(ds);
  } else {
    const dt = keyOrDate instanceof Date ? keyOrDate : new Date(keyOrDate);
    y = dt.getFullYear();
    mo = dt.getMonth();
    d = dt.getDate();
  }
  // Using noon avoids any midnight DST gap/ambiguity in any IANA time zone.
  const shifted = new Date(y, mo, d + deltaDays, 12, 0, 0, 0);
  return dayKey(shifted);
}

/**
 * Return the exact number of calendar days between two YYYY-MM-DD keys (b - a).
 */
export function calendarDayDiff(fromKey, toKey) {
  if (!isValidDayKey(fromKey) || !isValidDayKey(toKey)) return NaN;
  const [, y1, m1, d1] = DAY_KEY_RE.exec(fromKey);
  const [, y2, m2, d2] = DAY_KEY_RE.exec(toKey);
  const utc1 = Date.UTC(Number(y1), Number(m1) - 1, Number(d1));
  const utc2 = Date.UTC(Number(y2), Number(m2) - 1, Number(d2));
  return Math.round((utc2 - utc1) / 86_400_000);
}

/**
 * Compute active streak given state and an optional injected Date.
 */
export function computeCurrentStreak(lastStudyDay, streak, now = new Date()) {
  const count = Math.max(0, Math.floor(Number(streak) || 0));
  if (!count || !isValidDayKey(lastStudyDay)) return 0;
  const today = dayKey(now);
  const yest = shiftDayKey(today, -1);
  return lastStudyDay === today || lastStudyDay === yest ? count : 0;
}

/**
 * Compute next streak value when activity is recorded on `now`.
 */
export function computeNextStreak(lastStudyDay, prevStreak, now = new Date()) {
  const today = dayKey(now);
  const yest = shiftDayKey(today, -1);
  const prev = Math.max(0, Math.floor(Number(prevStreak) || 0));
  if (lastStudyDay === today) {
    return { streak: Math.max(1, prev), lastStudyDay: today };
  }
  if (lastStudyDay === yest) {
    return { streak: prev + 1, lastStudyDay: today };
  }
  return { streak: 1, lastStudyDay: today };
}

/**
 * Build a 7-day rolling activity summary ending on `now`.
 */
export function getWeeklyActivity(activityMap = {}, now = new Date()) {
  const today = dayKey(now);
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days = [];
  let total = 0;
  for (let offset = -6; offset <= 0; offset++) {
    const k = shiftDayKey(today, offset);
    const [, y, m, d] = DAY_KEY_RE.exec(k);
    const dt = new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0, 0);
    const count = Math.max(0, Math.floor(Number(activityMap?.[k]) || 0));
    total += count;
    days.push({
      day: k,
      label: labels[dt.getDay()],
      count,
      isToday: offset === 0
    });
  }
  return { days, total };
}

/**
 * Compute review accuracy (0..100 or null when no events exist) from reviewHistory.
 */
export function computeReviewAccuracy(reviewHistory = [], windowSize = 200) {
  if (!Array.isArray(reviewHistory) || reviewHistory.length === 0) return null;
  const slice = reviewHistory.slice(-windowSize);
  let correct = 0;
  let total = 0;
  for (const ev of slice) {
    if (!ev || typeof ev.rating !== 'number') continue;
    total++;
    if (ev.rating >= 3) correct++;
  }
  return total ? Math.round((correct / total) * 100) : null;
}

/**
 * Compute first-attempt lesson accuracy metrics clearly separating retries.
 */
export function computeSessionMetrics({
  initialTotal = 0,
  firstAttemptCorrect = 0,
  firstAttemptWrong = 0,
  retryAttempts = 0,
  completedQuestions = 0
} = {}) {
  const attempted = Math.max(0, firstAttemptCorrect + firstAttemptWrong);
  const accuracy = attempted > 0
    ? Math.max(0, Math.min(100, Math.round((100 * firstAttemptCorrect) / attempted)))
    : 100;
  const masteryPct = initialTotal > 0
    ? Math.max(0, Math.min(100, Math.round((100 * Math.min(completedQuestions, initialTotal)) / initialTotal)))
    : 0;
  return {
    initialTotal,
    firstAttemptCorrect,
    firstAttemptWrong,
    retryAttempts,
    completedQuestions,
    finalMastery: masteryPct,
    accuracy
  };
}

/**
 * SM-2 Spaced Repetition Scheduler with canonical review records and event history.
 *
 * Canonical card shape:
 *   { itemId, intervalDays, repetitions, easeFactor, dueAt, lastReviewedAt }
 * Backward-compatible legacy aliases are kept synchronized:
 *   { interval, reps, ease, due }
 *
 * Review event history entry:
 *   { itemId, reviewedAt, rating, exerciseType, responseTimeMs }
 */

export const DAY_MS = 86_400_000;
export const MAX_REVIEW_HISTORY = 500;
export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_EASE = 4.0;

/**
 * Normalize a raw SRS card (legacy or canonical) into a safe, unified record.
 * Returns null if `raw` is not a valid object.
 */
export function normalizeReviewCard(itemId, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rawInterval = raw.intervalDays ?? raw.interval;
  const rawReps = raw.repetitions ?? raw.reps;
  const rawEase = raw.easeFactor ?? raw.ease;
  const rawDue = raw.dueAt ?? raw.due;
  const rawLast = raw.lastReviewedAt;

  const intervalDays = Number.isFinite(Number(rawInterval)) ? Math.max(0, Number(rawInterval)) : 0;
  const repetitions = Number.isFinite(Number(rawReps)) ? Math.max(0, Math.floor(Number(rawReps))) : 0;
  const easeFactor = Number.isFinite(Number(rawEase))
    ? Math.max(MIN_EASE, Math.min(MAX_EASE, +Number(rawEase).toFixed(2)))
    : DEFAULT_EASE;
  const dueAt = Number.isFinite(Number(rawDue)) ? Math.max(0, Number(rawDue)) : 0;
  const lastReviewedAt = Number.isFinite(Number(rawLast)) ? Math.max(0, Number(rawLast)) : 0;

  return {
    itemId: String(raw.itemId || itemId),
    intervalDays,
    repetitions,
    easeFactor,
    dueAt,
    lastReviewedAt,
    // Backward-compatible aliases used by older code/tests/backups
    interval: intervalDays,
    reps: repetitions,
    ease: easeFactor,
    due: dueAt
  };
}

/**
 * Compute the next SM-2 state for `prevCard` and `rating` (1..5) without mutating inputs.
 */
export function computeNextReview(itemId, prevCard, rawRating, nowMs = Date.now()) {
  const quality = Math.max(1, Math.min(5, Math.round(Number(rawRating) || 1)));
  const prev = normalizeReviewCard(itemId, prevCard) || {
    itemId: String(itemId),
    intervalDays: 0,
    repetitions: 0,
    easeFactor: DEFAULT_EASE,
    dueAt: 0,
    lastReviewedAt: 0
  };

  let intervalDays = prev.intervalDays;
  let repetitions = prev.repetitions;
  let easeFactor = prev.easeFactor;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 0.25; // review again in ~6 hours
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = quality === 5 ? 4 : 3;
    else intervalDays = Math.max(1, Math.round(intervalDays * easeFactor * (quality === 5 ? 1.25 : 1)));
    repetitions += 1;
  }

  easeFactor = Math.max(
    MIN_EASE,
    Math.min(MAX_EASE, +(easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2))
  );
  const dueAt = nowMs + intervalDays * DAY_MS;

  return {
    itemId: String(itemId),
    intervalDays,
    repetitions,
    easeFactor,
    dueAt,
    lastReviewedAt: nowMs,
    // Legacy aliases
    interval: intervalDays,
    reps: repetitions,
    ease: easeFactor,
    due: dueAt
  };
}

/**
 * Build a validated review history event entry.
 */
export function createReviewEvent({
  itemId,
  rating,
  exerciseType = 'review',
  responseTimeMs = 0,
  reviewedAt = Date.now()
}) {
  return {
    itemId: String(itemId),
    reviewedAt: Math.max(0, Math.floor(Number(reviewedAt) || Date.now())),
    rating: Math.max(1, Math.min(5, Math.round(Number(rating) || 1))),
    exerciseType: typeof exerciseType === 'string' && exerciseType ? exerciseType.slice(0, 32) : 'review',
    responseTimeMs: Math.max(0, Math.min(600_000, Math.round(Number(responseTimeMs) || 0)))
  };
}

/**
 * Sanitize a raw review event entry from storage or backup.
 */
export function normalizeReviewEvent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.itemId !== 'string' || !raw.itemId) return null;
  const reviewedAt = Number(raw.reviewedAt);
  const rating = Number(raw.rating);
  if (!Number.isFinite(reviewedAt) || reviewedAt <= 0) return null;
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) return null;
  return createReviewEvent({
    itemId: raw.itemId,
    reviewedAt,
    rating,
    exerciseType: typeof raw.exerciseType === 'string' ? raw.exerciseType : 'review',
    responseTimeMs: Number(raw.responseTimeMs) || 0
  });
}

/**
 * Human-readable interval preview (e.g. "~6h", "1d", "4d", "2w", "1mo").
 */
export function formatIntervalLabel(intervalDays) {
  const days = Number(intervalDays) || 0;
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `~${hours}h`;
  }
  if (days < 14) return `${Math.round(days)}d`;
  if (days < 60) return `${Math.round(days / 7)}w`;
  return `${Math.round(days / 30)}mo`;
}

/**
 * Preview next intervals for rating buttons (Again / Good / Easy).
 */
export function previewIntervals(itemId, prevCard, nowMs = Date.now()) {
  return {
    again: formatIntervalLabel(computeNextReview(itemId, prevCard, 1, nowMs).intervalDays),
    good: formatIntervalLabel(computeNextReview(itemId, prevCard, 3, nowMs).intervalDays),
    easy: formatIntervalLabel(computeNextReview(itemId, prevCard, 5, nowMs).intervalDays)
  };
}

/**
 * Classify mastery level using canonical/legacy interval & reps fields.
 */
export function classifyMastery(card, isLearned = false) {
  if (!card && !isLearned) return 'new';
  if (!card) return 'learning';
  const interval = Number(card.intervalDays ?? card.interval) || 0;
  const reps = Number(card.repetitions ?? card.reps) || 0;
  if (interval >= 14 && reps >= 3) return 'mastered';
  if (interval >= 3) return 'familiar';
  return 'learning';
}

/**
 * Prioritize due items: overdue unreviewed items first, then most overdue + weakest.
 */
export function prioritizeDueQueue(itemIds, srsMap = {}, learnedMap = {}, weakMap = {}, nowMs = Date.now()) {
  const due = [];
  for (const id of itemIds) {
    const c = srsMap[id];
    const isDue = c ? (Number(c.dueAt ?? c.due) || 0) <= nowMs : Boolean(learnedMap[id]);
    if (!isDue) continue;
    const dueAt = c ? (Number(c.dueAt ?? c.due) || 0) : 0;
    const weakBoost = (Number(weakMap[id]) || 0) * DAY_MS * 2;
    due.push({ id, score: (nowMs - dueAt) + weakBoost });
  }
  due.sort((a, b) => b.score - a.score);
  return due.map((x) => x.id);
}

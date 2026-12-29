import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};

const stateMod = await import('../www/js/state.js');
const storageMod = await import('../www/js/services/storage.js');
const progressMod = await import('../www/js/domain/progress.js');
const srsMod = await import('../www/js/domain/spaced-repetition.js');
const gradingMod = await import('../www/js/domain/grading.js');
const lessonMod = await import('../www/js/views/lesson.js');
const uiMod = await import('../www/js/ui/helpers.js');

test('matching exercise does NOT award SRS until completely finished and prevents duplicates', () => {
  stateMod.resetState();
  const items = [
    { id: 'm1', fa: 'آب', tr: 'aab', en: 'water' },
    { id: 'm2', fa: 'نان', tr: 'naan', en: 'bread' },
    { id: 'm3', fa: 'کتاب', tr: 'ketaab', en: 'book' },
    { id: 'm4', fa: 'خانه', tr: 'khaane', en: 'house' }
  ];
  const ex = {
    type: 'match',
    items,
    left: [0, 1, 2, 3],
    right: [0, 1, 2, 3],
    done: {},
    pick: null,
    mistakes: 0,
    srsAwarded: false
  };
  const s = lessonMod.createSessionState({ id: 'test-l', title: 'Test', items }, [ex], { practice: true });
  s.current = s.queue.shift();
  lessonMod._setSessionForTest(s);

  // Match pair 0 -> NO SRS yet
  lessonMod.tapMatch('l', 0);
  const r0 = lessonMod.tapMatch('r', 0);
  assert.equal(r0.status, 'matched');
  assert.equal(Object.keys(stateMod.state.srs).length, 0);
  assert.equal(stateMod.state.reviewHistory.length, 0);

  // Repeated tap on already matched pair -> ignored
  assert.equal(lessonMod.tapMatch('l', 0).status, 'already-matched');
  assert.equal(Object.keys(stateMod.state.srs).length, 0);

  // Mismatch pair 1 vs 2 -> records mistake, still NO SRS
  lessonMod.tapMatch('l', 1);
  const mm = lessonMod.tapMatch('r', 2);
  assert.equal(mm.status, 'mismatch');
  assert.equal(ex.mistakes, 1);
  assert.equal(Object.keys(stateMod.state.srs).length, 0);

  // Match pairs 1 and 2 -> still incomplete, NO SRS
  lessonMod.tapMatch('l', 1);
  lessonMod.tapMatch('r', 1);
  lessonMod.tapMatch('l', 2);
  lessonMod.tapMatch('r', 2);
  assert.equal(Object.keys(stateMod.state.srs).length, 0);

  // Match final pair 3 -> awards SRS once per unique item with rating 3 (since 1 mistake occurred)
  lessonMod.tapMatch('l', 3);
  const doneRes = lessonMod.tapMatch('r', 3);
  assert.equal(doneRes.status, 'completed');
  assert.equal(Object.keys(stateMod.state.srs).length, 4);
  assert.equal(stateMod.state.reviewHistory.length, 4);
  assert.ok(stateMod.state.reviewHistory.every((ev) => ev.exerciseType === 'match' && ev.rating === 3));

  // Attempting to finalize or tap again MUST NOT duplicate SRS updates
  const dup = gradingMod.finalizeMatchExercise(ex);
  assert.equal(dup.duplicate, true);
  assert.equal(dup.itemIds.length, 0);
  assert.equal(lessonMod.tapMatch('l', 3).status, 'ignored');
  assert.equal(stateMod.state.reviewHistory.length, 4);

  lessonMod._setSessionForTest(null);
});

test('lesson accuracy calculates strictly from first attempts, separating retries and skips', () => {
  stateMod.resetState();
  const baseItems = Array.from({ length: 10 }, (_, i) => ({
    id: `q${i}`,
    fa: `کلمه${i}`,
    tr: `kalame${i}`,
    en: `word ${i}`
  }));
  const queue = baseItems.map((item) => ({ type: 'mc', dir: 'fa2en', item, opts: [item] }));
  const s = lessonMod.createSessionState({ id: 'acc-l', title: 'Acc Test', items: baseItems }, queue, { practice: true });
  lessonMod._setSessionForTest(s);

  // First 8 answered right on first try
  for (let i = 0; i < 8; i++) {
    s.current = s.queue.shift();
    lessonMod.grade(true, 'ok', { skipSrs: true });
  }
  // 9th wrong on first try (queues retry)
  s.current = s.queue.shift();
  lessonMod.grade(false, 'wrong', { skipSrs: true });
  // 10th wrong on first try (queues retry)
  s.current = s.queue.shift();
  lessonMod.grade(false, 'wrong', { skipSrs: true });
  assert.equal(s.queue.length, 2, 'two retries should be queued');
  assert.equal(s.total, 12, 'queue total grows to 12 with retries');

  // Answer both queued retries correctly
  s.current = s.queue.shift();
  lessonMod.grade(true, 'retry ok', { skipSrs: true });
  s.current = s.queue.shift();
  lessonMod.grade(true, 'retry ok', { skipSrs: true });

  const metrics = lessonMod.getSessionMetrics(s);
  assert.equal(metrics.accuracy, 80); // 8 / 10, NOT (12-2)/12 = 83%!
  assert.equal(metrics.firstAttemptCorrect, 8);
  assert.equal(metrics.firstAttemptWrong, 2);
  assert.equal(metrics.retryAttempts, 2);
  assert.equal(metrics.completedQuestions, 10);
  assert.equal(metrics.finalMastery, 100);

  // Verify skipTyping marks non-retry as first-attempt wrong without inflating accuracy
  const skipQ = [{ type: 'type', item: baseItems[0] }];
  const s2 = lessonMod.createSessionState({ id: 'skip-l', title: 'Skip Test', items: [baseItems[0]] }, skipQ, { practice: true });
  s2.current = s2.queue.shift();
  lessonMod._setSessionForTest(s2);
  lessonMod.skipTyping();
  assert.equal(s2.firstAttemptWrong, 1);
  assert.equal(s2.queue.length, 1);
  assert.equal(lessonMod.getSessionMetrics(s2).accuracy, 0);

  lessonMod._setSessionForTest(null);
});

test('calendar streaks handle midnight, month, leap year, year boundaries, and DST transitions', () => {
  // Midnight boundary (same day vs previous calendar day)
  assert.equal(progressMod.computeCurrentStreak('2026-12-29', 5, new Date(2026, 11, 29, 0, 1)), 5);
  assert.equal(progressMod.computeCurrentStreak('2026-12-28', 5, new Date(2026, 11, 29, 23, 59)), 5);
  assert.equal(progressMod.computeCurrentStreak('2026-12-27', 5, new Date(2026, 11, 29, 0, 1)), 0);

  // Month boundary
  assert.deepEqual(
    progressMod.computeNextStreak('2026-01-31', 3, new Date(2026, 1, 1, 8, 0)),
    { streak: 4, lastStudyDay: '2026-02-01' }
  );

  // Leap year Feb 28 -> Feb 29 -> Mar 1
  assert.deepEqual(
    progressMod.computeNextStreak('2024-02-28', 1, new Date(2024, 1, 29, 10, 0)),
    { streak: 2, lastStudyDay: '2024-02-29' }
  );
  assert.deepEqual(
    progressMod.computeNextStreak('2024-02-29', 2, new Date(2024, 2, 1, 10, 0)),
    { streak: 3, lastStudyDay: '2024-03-01' }
  );

  // Year boundary
  assert.deepEqual(
    progressMod.computeNextStreak('2026-12-31', 10, new Date(2027, 0, 1, 0, 5)),
    { streak: 11, lastStudyDay: '2027-01-01' }
  );

  // DST shiftDayKey checks (no 24h drift!)
  assert.equal(progressMod.shiftDayKey('2026-03-09', -1), '2026-03-08');
  assert.equal(progressMod.shiftDayKey('2026-11-02', -1), '2026-11-01');
  assert.equal(progressMod.calendarDayDiff('2026-03-08', '2026-03-09'), 1);
  assert.equal(progressMod.calendarDayDiff('2026-11-01', '2026-11-02'), 1);

  // Weekly activity rolling window
  const week = progressMod.getWeeklyActivity(
    { '2026-12-23': 4, '2026-12-29': 12 },
    new Date(2026, 11, 29, 15, 0)
  );
  assert.equal(week.days.length, 7);
  assert.equal(week.total, 16);
  assert.equal(week.days[6].isToday, true);
});

test('storage validation sanitizes malformed data, strips prototype pollution, and preserves corrupt backups', async () => {
  // Corrupt JSON in localStorage gets backed up before defaulting
  store.clear();
  store.set('farsiflow_v2', '{not valid json');
  const recovered = storageMod.readStateFromStorage();
  assert.equal(recovered.xp, 0);
  assert.equal(store.get('farsiflow_v2_corrupt_backup'), '{not valid json');

  // Legacy v1 migration
  store.clear();
  store.set('farsiflow_v1', JSON.stringify({
    xp: 55,
    streak: 4,
    last: '2026-12-28',
    done: { u0l0: 1 },
    learned: { u0w0: 1 },
    weak: { u0w0: 2 },
    set: { tr: false, snd: true, theme: 'dark' }
  }));
  const migrated = storageMod.readStateFromStorage();
  assert.equal(migrated.version, 3);
  assert.equal(migrated.xp, 55);
  assert.equal(migrated.streak, 4);
  assert.equal(migrated.lastStudyDay, '2026-12-28');
  assert.equal(migrated.set.tr, false);
  assert.equal(migrated.set.theme, 'dark');
  assert.equal(migrated.onboarded, true);

  // Prototype pollution + invalid nested values sanitized
  const rawJson = JSON.parse(`{
    "xp": -999,
    "streak": "bad",
    "lastStudyDay": "2026-99-99",
    "daily": { "d": "2026-12-29", "count": -5, "goal": 9999 },
    "done": { "u0l0": 2, "badKey;drop": 1, "neg": -3, "__proto__": 1 },
    "srs": {
      "ok": { "interval": 3, "reps": 2, "ease": 100, "due": 1700000000000 },
      "bad": "not-a-card"
    },
    "reviewHistory": [
      { "itemId": "u0w0", "reviewedAt": 1700000000000, "rating": 4, "exerciseType": "mc", "responseTimeMs": 1200 },
      { "itemId": "", "reviewedAt": -1, "rating": 9 }
    ],
    "set": { "speed": 99, "theme": "neon", "geminiKey": "DROP_ME" }
  }`);
  const { next, sanitizedCount } = storageMod.normalizeState(rawJson);
  assert.equal(next.xp, 0);
  assert.equal(next.streak, 0);
  assert.equal(next.lastStudyDay, '');
  assert.equal(next.daily.count, 0);
  assert.equal(next.daily.goal, 200);
  assert.equal(next.done.u0l0, 2);
  assert.equal('neg' in next.done, false);
  assert.equal('badKey;drop' in next.done, false);
  assert.equal(Object.hasOwn(next.done, '__proto__'), false);
  assert.equal(next.srs.ok.easeFactor, 4.0);
  assert.equal('bad' in next.srs, false);
  assert.equal(next.reviewHistory.length, 1);
  assert.equal(next.set.speed, 2.0);
  assert.equal(next.set.theme, 'auto');
  assert.equal('geminiKey' in next.set, false);
  assert.ok(sanitizedCount >= 4);

  // Verified backup integrity rejects tampered payload without overwriting live state
  stateMod.resetState();
  stateMod.state.xp = 123;
  stateMod.saveState();
  const verified = await storageMod.buildVerifiedBackupPayload(stateMod.state);
  if (verified.integrity) {
    const tampered = JSON.parse(JSON.stringify(verified));
    tampered.progress.xp = 999999;
    await assert.rejects(
      () => stateMod.importBackup({ text: async () => JSON.stringify(tampered) }),
      /integrity check failed/i
    );
    assert.equal(stateMod.state.xp, 123, 'Valid live state must stay untouched after rejected import');
  }
});

test('SRS canonical model, interval preview, queue prioritization, and legacy ID migration', () => {
  const card = srsMod.computeNextReview('w1', null, 5, 1_700_000_000_000);
  assert.equal(card.itemId, 'w1');
  assert.equal(card.intervalDays, 1);
  assert.equal(card.repetitions, 1);
  assert.equal(card.easeFactor, 2.6);
  assert.equal(card.lastReviewedAt, 1_700_000_000_000);
  assert.equal(card.dueAt, 1_700_000_000_000 + srsMod.DAY_MS);
  // Legacy aliases synced
  assert.equal(card.interval, card.intervalDays);
  assert.equal(card.reps, card.repetitions);
  assert.equal(card.ease, card.easeFactor);
  assert.equal(card.due, card.dueAt);

  const preview = srsMod.previewIntervals('w1', card, 1_700_000_000_000);
  assert.equal(preview.again, '~6h');
  assert.equal(preview.good, '3d');
  assert.equal(preview.easy, '4d');

  // Weak overdue item prioritized ahead of non-weak item
  const now = 2_000_000_000_000;
  const order = srsMod.prioritizeDueQueue(
    ['a', 'b', 'c'],
    {
      a: { dueAt: now - 10_000 },
      b: { dueAt: now - 10_000 },
      c: { dueAt: now + 50_000 }
    },
    { a: 1, b: 1, c: 1 },
    { b: 3 },
    now
  );
  assert.deepEqual(order, ['b', 'a']);

  // Non-destructive legacy -> stable ID migration
  const migrated = storageMod.migrateLegacyIds(
    {
      done: { u0l0: 2 },
      learned: { u0w0: 1 },
      weak: { u0w0: 1 },
      stars: { u0w0: 1 },
      srs: { u0w0: card },
      reviewHistory: [{ itemId: 'u0w0', reviewedAt: 100, rating: 4, exerciseType: 'mc', responseTimeMs: 500 }]
    },
    { u0l0: 'l-a1-script-w1', u0w0: 'w-a1-script-abc12345' }
  );
  assert.equal(migrated.done['l-a1-script-w1'], 2);
  assert.equal(migrated.learned['w-a1-script-abc12345'], 1);
  assert.equal(migrated.srs['w-a1-script-abc12345'].intervalDays, 1);
  assert.equal(migrated.reviewHistory[0].itemId, 'w-a1-script-abc12345');
});

test('safeExternalUrl rejects dangerous schemes', () => {
  assert.equal(uiMod.safeExternalUrl('https://ganjoor.net/hafez/ghazal/sh1'), 'https://ganjoor.net/hafez/ghazal/sh1');
  assert.equal(uiMod.safeExternalUrl('http://example.com'), 'http://example.com/');
  assert.equal(uiMod.safeExternalUrl('javascript:alert(1)'), '#');
  assert.equal(uiMod.safeExternalUrl('data:text/html,<script>alert(1)</script>'), '#');
  assert.equal(uiMod.safeExternalUrl('not-a-url'), '#');
});

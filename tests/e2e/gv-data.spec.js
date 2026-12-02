import { test, expect } from '@playwright/test';

// Older workout scenarios continue after explicitly skipping the new rest screen.
test.beforeEach(async ({ page }) => { await page.addLocatorHandler(page.locator('#restScreen:not([hidden])'), async () => { await page.waitForFunction(() => document.querySelector('#sessionSaveStatus').hidden); await page.locator('#restScreen [data-act="timerSkip" ]').click(); }); });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__gymverseTestHarness);
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('gymverse-db-v3');
    request.onsuccess = request.onblocked = () => resolve();
    request.onerror = () => reject(request.error);
  }));
});

async function installIndexedDbProfile(page, plans = []) {
  await page.evaluate(plans => {
    localStorage.setItem('gymverse_schema', '4');
    localStorage.setItem('gymverse_plans', JSON.stringify(plans));
    localStorage.setItem('gymverse_profiles_v1', JSON.stringify({ schemaVersion: 1, activeProfileId: 'indexeddb-test-profile', profiles: [{ id: 'indexeddb-test-profile', name: 'IndexedDB test', attributes: { age: 34, trainingGoal: 'fitness', equipment: ['machines', 'dumbbells', 'bench', 'cables'], restrictions: [] }, data: {}, planPrograms: { schemaVersion: 1, assignedProgramId: null, programs: [] } }] }));
  }, plans);
  await page.reload();
  await page.waitForFunction(() => !!window.__gymverseTestHarness);
}

const syntheticSnapshot = () => ({
  gymverse_schema: 2,
  gymverse_history: [{ date: '2026-01-01T12:00:00.000Z', details: [{ exerciseId: 'synthetic', weight: 40, reps: 8 }] }],
  gymverse_plans: [{ id: 'synthetic', title: 'Plan syntetyczny', exercises: [] }],
  gymverse_custom: {},
  gymverse_active: { planId: 'synthetic', startedAt: 1, sets: [] },
  gymverse_draft_v1: { version: 1, items: [{ planId: 'synthetic', sessionId: '1', step: 0, setNumber: 1, weight: '40', reps: '8' }] }
});

const seedEditableState = async page => {
  await page.waitForFunction(() => document.querySelector('#migrateDataButton')?.hidden === false);
  await page.evaluate(() => {
    localStorage.setItem('gymverse_profiles_v1', JSON.stringify({schemaVersion:1,activeProfileId:'synthetic-profile',profiles:[{id:'synthetic-profile',name:'Test',attributes:{},data:{},planPrograms:{schemaVersion:1,assignedProgramId:null,programs:[]}}]}));
    localStorage.setItem('gymverse_plans', JSON.stringify([{ id: 'p_synthetic', title: 'Plan syntetyczny', exercises: [{ key: 'bench_flat', sets: 2, target: '8-10' }] }]));
    localStorage.setItem('gymverse_custom', JSON.stringify({}));
    localStorage.setItem('gymverse_history', JSON.stringify([{ id: 'session-synthetic', date: '2026-02-03T12:00:00.000Z', planId: 'p_synthetic', planTitle: 'Plan syntetyczny', details: [{ id: 'set-synthetic', exerciseId: 'bench_flat', exerciseName: 'Wyciskanie sztangi na ławce płaskiej', setNumber: 1, weight: 40, reps: 8, date: '2026-02-03T12:00:00.000Z' }] }]));
  });
  await page.reload();
  await page.waitForFunction(() => !!window.__gymverseTestHarness);
};

const activateThenFailIndexedDb = page => page.evaluate(async () => {
  const runtime = window.__gymverseTestHarness.getStore();
  const preview = await runtime.previewMigration();
  await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true });
  IDBFactory.prototype.open = () => { throw new DOMException('synthetic transaction failure', 'UnknownError'); };
});

const rejectEmergencyExportAndEnter = page => page.on('dialog', async dialog => {
  if (dialog.type() === 'prompt') await dialog.accept('60x6');
  else if (/Usunąć ten trening/.test(dialog.message())) await dialog.accept();
  else await dialog.dismiss();
});

test('failed IndexedDB edit keeps the committed history set and reports the proposed value as unsaved', async ({ page }) => {
  await seedEditableState(page);
  rejectEmergencyExportAndEnter(page);
  await activateThenFailIndexedDb(page);
  await page.getByRole('button', { name: 'Historia', exact: true }).click();
  await page.locator('[data-act="histToggle"][data-i="0"]').click();
  await page.locator('[data-act="histEditSet"][data-i="0"][data-d="0"]').click();
  await expect(page.locator('#historyList')).toContainText('40×8');
  await expect(page.locator('#toast')).toContainText('Nie zapisano: Zmiana serii');
  const stored = await page.evaluate(() => window.__gymverseTestHarness.getStore().get('gymverse_history'));
  expect(stored[0].details[0]).toMatchObject({ id: 'set-synthetic', weight: 40, reps: 8 });
});

test('failed IndexedDB workout deletion keeps the committed session in history', async ({ page }) => {
  await seedEditableState(page);
  rejectEmergencyExportAndEnter(page);
  await activateThenFailIndexedDb(page);
  await page.getByRole('button', { name: 'Historia', exact: true }).click();
  await page.locator('[data-act="histToggle"][data-i="0"]').click();
  await page.locator('[data-act="histDelete"][data-i="0"]').click();
  await expect(page.locator('#historyList')).toContainText('Plan syntetyczny');
  await expect(page.locator('#toast')).toContainText('Nie zapisano: Usunięcie treningu');
  const stored = await page.evaluate(() => window.__gymverseTestHarness.getStore().get('gymverse_history'));
  expect(stored).toHaveLength(1);
  expect(stored[0].id).toBe('session-synthetic');
});

test('failed IndexedDB plan modification keeps the committed plan and explains the unsaved change', async ({ page }) => {
  await seedEditableState(page);
  rejectEmergencyExportAndEnter(page);
  await activateThenFailIndexedDb(page);
  await page.locator('[data-act="editPlans"]').click();
  await page.locator('[data-act="peOpen"][data-id="p_synthetic"]').click();
  await page.locator('[data-act="peSets"][data-i="0"][data-d="1"]').click();
  await expect(page.locator('#planEditBody')).toContainText('2');
  await expect(page.locator('#toast')).toContainText('Nie zapisano: Zmiana liczby serii');
  const stored = await page.evaluate(() => window.__gymverseTestHarness.getStore().get('gymverse_plans'));
  expect(stored[0].exercises[0].sets).toBe(2);
});

test('failed IndexedDB custom exercise creation preserves both the prior custom catalog and plan', async ({ page }) => {
  await seedEditableState(page);
  rejectEmergencyExportAndEnter(page);
  await activateThenFailIndexedDb(page);
  await page.locator('[data-act="editPlans"]').click();
  await page.locator('[data-act="peOpen"][data-id="p_synthetic"]').click();
  await page.locator('[data-act="peOpenPicker"]').click();
  await page.locator('.exercise-picker__custom summary').click();
  await page.locator('#peCName').fill('Własne syntetyczne');
  await page.locator('[data-act="peCreateCustom"]').click();
  await expect(page.locator('#toast')).toContainText('Nie zapisano: Utworzenie ćwiczenia');
  const stored = await page.evaluate(() => ({ custom: window.__gymverseTestHarness.getStore().get('gymverse_custom'), plans: window.__gymverseTestHarness.getStore().get('gymverse_plans') }));
  expect(stored.custom).toEqual({});
  expect(stored.plans[0].exercises).toEqual([{ key: 'bench_flat', sets: 2, target: '8-10' }]);
  await expect(page.locator('#planEditBody')).toContainText('Barbell Bench Press');
});

test('stages, verifies and activates a synthetic snapshot idempotently without changing the source', async ({ page }) => {
  const result = await page.evaluate(async snapshot => {
    const before = JSON.stringify(snapshot);
    const { stageLegacyMigration } = await import('/src/gv-data.js');
    const first = await stageLegacyMigration(snapshot);
    const second = await stageLegacyMigration(snapshot);
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('gymverse-db-v3', 4);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const pointer = await new Promise((resolve, reject) => {
      const request = db.transaction('meta').objectStore('meta').get('activeSnapshot');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const record = await new Promise((resolve, reject) => {
      const request = db.transaction('snapshotRecords').objectStore('snapshotRecords').get(`${pointer.sha256}:gymverse_history`);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return { first, second, pointer, record, sourceUnchanged: JSON.stringify(snapshot) === before };
  }, syntheticSnapshot());
  expect(result.first.status).toBe('activated');
  expect(result.second.status).toBe('already-active');
  expect(result.pointer.sha256).toBe(result.first.sha256);
  expect(result.record.value).toEqual(syntheticSnapshot().gymverse_history);
  expect(result.sourceUnchanged).toBe(true);
});

test('keeps legacy storage authoritative until verified runtime cutover, then writes only to IndexedDB', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    localStorage.setItem('gymverse_history', JSON.stringify([{ id: 'synthetic', details: [] }]));
    const sourceBefore = localStorage.getItem('gymverse_history');
    const preview = await runtime.previewMigration();
    const beforeCutover = runtime.get('gymverse_history');
    await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true });
    await runtime.set('gymverse_history', [{ id: 'newer-synthetic', details: [] }]);
    const after = await runtime.exportSnapshot();
    const { createRuntimeStore } = await import('./src/gv-data.js');
    const reopened = await createRuntimeStore({ storage: localStorage, locks: navigator.locks, broadcast: false });
    const reopenedMode = reopened.mode;
    const reopenedValue = reopened.get('gymverse_history');
    reopened.close();
    runtime.close();
    return {
      beforeCutover, sourceBefore, sourceAfter: localStorage.getItem('gymverse_history'),
      mode: 'indexeddb', persisted: JSON.parse(after.gymverse_history), reopenedMode, reopenedValue
    };
  });
  expect(result.beforeCutover).toEqual([{ id: 'synthetic', details: [] }]);
  expect(result.mode).toBe('indexeddb');
  expect(result.sourceBefore).toBe(result.sourceAfter);
  expect(result.persisted).toEqual([{ id: 'newer-synthetic', details: [] }]);
  expect(result.reopenedMode).toBe('indexeddb');
  expect(result.reopenedValue).toEqual([{ id: 'newer-synthetic', details: [] }]);
  const restarted = await page.context().newPage();
  await restarted.goto('/');
  await expect.poll(() => restarted.evaluate(() => window.__gymverseTestHarness?.getStore().mode)).toBe('indexeddb');
  const restartedValue = await restarted.evaluate(() => window.__gymverseTestHarness.getStore().get('gymverse_history'));
  expect(restartedValue).toEqual([{ id: 'newer-synthetic', details: [] }]);
  await restarted.close();
});

test('does not activate a partial migration or fall back after IndexedDB becomes unavailable', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    const preview = await runtime.previewMigration();
    try { await runtime.activateMigration(preview, { sourceExportVerified: false, v5ExportVerified: true }); }
    catch (error) { var rejected = error.message; }
    const stillLegacy = runtime.mode;
    const active = await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true });
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase('gymverse-db-v3');
      request.onsuccess = () => resolve(); request.onerror = () => reject(request.error);
    });
    try { await runtime.set('gymverse_history', []); return { rejected, stillLegacy, active, writeError: null }; }
    catch (error) { return { rejected, stillLegacy, active, writeError: error.message }; }
  });
  expect(result.rejected).toBe('SOURCE_EXPORT_NOT_VERIFIED');
  expect(result.stillLegacy).toBe('localStorage');
  expect(result.active.status).toBe('activated');
  expect(result.writeError).toBe('ACTIVE_DATABASE_UNAVAILABLE');
});

test('preserves duplicate-date sessions, all active-workout fields, and v1/v2/v4 keys', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    const sessions = [1, 2].map(id => ({ id: `synthetic-${id}`, date: '2026-01-01T12:00:00.000Z', details: [{ exerciseId: 'bench_flat', weight: 30 + id, reps: 8 }] }));
    const active = { planId: 'push_a1', step: 2, sets: [{ step: 1, key: 'bench_flat', setNumber: 2, weight: 45, reps: 8 }], setCount: { 1: 4 }, timerEndAt: 12345, swaps: {}, rir: { 1: 2 } };
    const drafts = { version: 1, items: [{ planId: 'push_a1', sessionId: 'synthetic-session', step: 1, setNumber: 3, weight: '47.5', reps: '7', updatedAt: 1 }] };
    localStorage.setItem('gymverse_schema', JSON.stringify(1));
    localStorage.setItem('gymverse_history', JSON.stringify(sessions));
    localStorage.setItem('gymverse_last_weights', JSON.stringify({ bench_flat: [{ weight: 32, reps: 8 }] }));
    localStorage.setItem('gymverse_active', JSON.stringify(active));
    localStorage.setItem('gymverse_draft_v1', JSON.stringify(drafts));
    localStorage.setItem('gymverse_rest', JSON.stringify(180));
    const preview = await runtime.previewMigration();
    const result = await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true });
    return { result, sessions: runtime.get('gymverse_history'), active: runtime.get('gymverse_active'), drafts: runtime.get('gymverse_draft_v1'), rest: runtime.get('gymverse_rest') };
  });
  expect(result.result.status).toBe('activated');
  expect(result.sessions).toHaveLength(2);
  expect(result.sessions[0].date).toBe(result.sessions[1].date);
  expect(result.active).toMatchObject({ step: 2, setCount: { 1: 4 }, timerEndAt: 12345, rir: { 1: 2 } });
  expect(result.active.sets[0]).toMatchObject({ setNumber: 2, weight: 45, reps: 8 });
  expect(result.drafts.items[0]).toMatchObject({ setNumber: 3, weight: '47.5', reps: '7' });
  expect(result.rest).toBe(180);
});

test('retries an interrupted v1 migration idempotently without changing source values', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const values = new Map([
      ['gymverse_schema', '1'],
      ['gymverse_history', JSON.stringify([{ date: '2026-01-01T12:00:00.000Z', details: [{ exerciseId: 'bench_flat', weight: 40, reps: 8 }] }])]
    ]);
    const storage = {
      get length() { return values.size; }, key: index => [...values.keys()][index] ?? null,
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key)
    };
    let unavailable = false;
    const { createRuntimeStore } = await import('./src/gv-data.js');
    const runtime = await createRuntimeStore({ storage, locks: navigator.locks, broadcastChannelName: 'synthetic-retry', getIndexedDB: () => unavailable ? { open() { throw new Error('synthetic interrupted migration'); } } : indexedDB });
    const source = storage.getItem('gymverse_history');
    const preview = await runtime.previewMigration();
    unavailable = true;
    let firstFailure;
    try { await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true }); } catch (error) { firstFailure = error.message; }
    unavailable = false;
    const retry = await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true });
    const rows = runtime.get('gymverse_history');
    runtime.close();
    return { firstFailure, retry, sourceBefore: source, sourceAfter: storage.getItem('gymverse_history'), rows };
  });
  expect(result.firstFailure).toBeTruthy();
  expect(result.retry.status).toBe('activated');
  expect(result.sourceAfter).toBe(result.sourceBefore);
  expect(result.rows).toHaveLength(1);
});

test('migrates a legacy v4 storage snapshot without dropping its valid keys', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    const legacy = {
      gymverse_schema: 4,
      gymverse_history: [{ date: '2026-03-04T12:00:00.000Z', details: [{ exerciseId: 'bench_flat', weight: 50, reps: 7 }] }],
      gymverse_last_weights: { bench_flat: [{ weight: 50, reps: 7 }] },
      gymverse_plans: [{ id: 'legacy_v4', title: 'Plan v4', exercises: [{ key: 'bench_flat', sets: 2, target: '5-8' }] }],
      gymverse_custom: {}, gymverse_body: [], gymverse_rest: 120
    };
    Object.entries(legacy).forEach(([key, value]) => localStorage.setItem(key, JSON.stringify(value)));
    const preview = await runtime.previewMigration();
    const result = await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true });
    return { result, schema: runtime.get('gymverse_schema'), history: runtime.get('gymverse_history'), plans: runtime.get('gymverse_plans'), weights: runtime.get('gymverse_last_weights'), rest: runtime.get('gymverse_rest') };
  });
  expect(result.result.status).toBe('activated');
  expect(result.schema).toBe(4);
  expect(result.history[0].details[0].weight).toBe(50);
  expect(result.plans[0].id).toBe('legacy_v4');
  expect(result.weights.bench_flat[0].reps).toBe(7);
  expect(result.rest).toBe(120);
});

test('refuses migration while a second GymVerse tab is open', async ({ page }) => {
  const second = await page.context().newPage();
  await second.goto('/');
  await second.waitForFunction(() => !!window.__gymverseTestHarness);
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    const preview = await runtime.previewMigration();
    try { await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true }); return 'unexpected'; }
    catch (error) { return error.message; }
  });
  await second.close();
  expect(result).toBe('OTHER_TABS_OPEN');
});

test('blocks direct source-storage writes throughout the critical migration window', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    localStorage.setItem('gymverse_active', JSON.stringify({ planId: 'synthetic-original', sets: [] }));
    const before = localStorage.getItem('gymverse_active');
    localStorage.setItem('gymverse_history', JSON.stringify([{ date: 'synthetic-source', details: [] }]));
    const historyBefore = localStorage.getItem('gymverse_history');
    const preview = await runtime.previewMigration();
    const nativeSetItem = Storage.prototype.setItem;
    const rejected = [];
    Storage.prototype.setItem = function (key, value) {
      nativeSetItem.call(this, key, value);
      if (key === 'gymverse_storage_mode' && value === 'indexeddb-pending') {
        try { runtime.storage.setItem('gymverse_active', JSON.stringify({ planId: 'synthetic-raced', sets: [] })); }
        catch (error) { rejected.push(error.message); }
        try { runtime.storage.removeItem('gymverse_history'); }
        catch (error) { rejected.push(error.message); }
      }
    };
    try {
      const migration = await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true });
      return { rejected, before, after: localStorage.getItem('gymverse_active'), historyBefore, historyAfter: localStorage.getItem('gymverse_history'), migration };
    } finally {
      Storage.prototype.setItem = nativeSetItem;
      runtime.close();
    }
  });
  expect(result.rejected).toEqual(['MIGRATION_IN_PROGRESS', 'MIGRATION_IN_PROGRESS']);
  expect(result.after).toBe(result.before);
  expect(result.historyAfter).toBe(result.historyBefore);
  expect(result.migration.status).toBe('activated');
});

test('does not mark a set complete before IndexedDB confirms the write', async ({ page }) => {
  page.on('dialog', dialog => dialog.dismiss());
  await installIndexedDbProfile(page, [{ id: 'push_a1', title: 'Push A1', exercises: [{ key: 'bench_flat', sets: 1, target: '8-12' }] }]);
  await page.locator('[data-act="startPlan"][data-plan="push_a1"]').click();
  await page.locator('#weight_0').fill('40');
  await page.locator('#reps_0').fill('8');
  await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    const preview = await runtime.previewMigration();
    await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true });
    IDBFactory.prototype.open = () => { throw new DOMException('synthetic write failure', 'UnknownError'); };
  });
  await page.locator('#btnDone_0').click();
  await expect(page.locator('#btnDone_0')).toHaveClass(/ready/);
  await expect(page.locator('#btnDone_0')).not.toHaveClass(/completed/);
  await expect(page.locator('#weight_0')).toHaveValue('40');
  await expect(page.locator('#reps_0')).toHaveValue('8');
  await expect(page.locator('#toast')).toContainText('zapis');
  const runtimeActive = await page.evaluate(() => window.__gymverseTestHarness.getStore().get('gymverse_active'));
  expect(runtimeActive.sets).toHaveLength(0);
});

test('does not report a body measurement saved when IndexedDB rejects it', async ({ page }) => {
  page.on('dialog', dialog => dialog.dismiss());
  await installIndexedDbProfile(page);
  await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    const preview = await runtime.previewMigration();
    await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true });
    IDBFactory.prototype.open = () => { throw new DOMException('synthetic measurement write failure', 'UnknownError'); };
  });
  await page.locator('.header-nav [data-act="view"][data-view="view-stats"]').click();
  await page.locator('#bodyInput').fill('80');
  const sourceBefore = await page.evaluate(() => localStorage.getItem('gymverse_body'));
  await page.locator('[data-act="bodySave"]').click();
  await expect(page.locator('#bodyInput')).toHaveValue('80');
  await expect(page.locator('#toast')).toContainText('Nie udało się potwierdzić zapisu');
  expect(await page.evaluate(() => localStorage.getItem('gymverse_body'))).toBe(sourceBefore);
  const available = await page.evaluate(() => window.__gymverseTestHarness.getStore().get('gymverse_body'));
  expect(available).toBeNull();
});

test('keeps the iOS share action inside a second user gesture and explains saving to Files', async ({ page }) => {
  await expect(page.locator('#stage6Welcome')).toBeVisible();
  await page.locator('[data-act="stage6CreateProfile"]').click();
  await page.locator('#newProfileName').fill('Profil syntetyczny');
  for (let step=1;step<4;step++) await page.locator('#profileWizard [data-act="profileNext"]').click();
  await page.locator('#profileWizard [data-act="createProfile"]').click();
  await page.locator('#view-plan-choices [data-act="stage6Skip"]').first().click();
  await page.locator('[data-act="openStorage"]').click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile' });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    window.__shareGestureActive = false;
    Object.defineProperty(navigator, 'share', { configurable: true, value: () => { window.__shareGestureActive = !!navigator.userActivation?.isActive; return Promise.resolve(); } });
  });
  await page.locator('#view-storage [data-act="export"]').click();
  await expect(page.locator('#fileDeliveryPrompt')).toBeVisible();
  await expect(page.locator('#fileDeliveryInstructions')).toContainText('Zapisz w Plikach');
  expect(await page.evaluate(() => window.__shareGestureActive)).toBe(false);
  page.on('dialog', dialog => dialog.accept());
  await page.locator('[data-act="deliverPreparedFile"]').click();
  expect(await page.evaluate(() => window.__shareGestureActive)).toBe(true);
  await expect(page.locator('#fileDeliveryPrompt')).toBeHidden();
  await expect(page.locator('#toast')).toContainText('Zapis kopii ZIP v5 potwierdzony');
});

test('keeps legacy storage active when the selector write fails for lack of space', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const values = new Map([['gymverse_schema', '1'], ['gymverse_history', '[]']]);
    const storage = {
      get length() { return values.size; }, key: index => [...values.keys()][index] ?? null,
      getItem: key => values.get(key) ?? null,
      setItem(key, value) {
        if (key === 'gymverse_storage_mode') { const error = new Error('synthetic quota error'); error.name = 'QuotaExceededError'; throw error; }
        values.set(key, String(value));
      },
      removeItem: key => values.delete(key)
    };
    const { createRuntimeStore } = await import('./src/gv-data.js');
    const runtime = await createRuntimeStore({ storage, locks: navigator.locks, broadcastChannelName: 'synthetic-quota' });
    const preview = await runtime.previewMigration();
    let error;
    try { await runtime.activateMigration(preview, { sourceExportVerified: true, v5ExportVerified: true }); } catch (caught) { error = caught.name; }
    const mode = runtime.mode;
    runtime.close();
    return { error, mode, sourceHistory: storage.getItem('gymverse_history'), latch: storage.getItem('gymverse_storage_mode') };
  });
  expect(result.error).toBe('QuotaExceededError');
  expect(result.mode).toBe('localStorage');
  expect(result.sourceHistory).toBe('[]');
  expect(result.latch).toBeNull();
});

test('restores a synthetic ZIP v5 atomically after cutover and idles the restored timer', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    const initialSource = await runtime.previewMigration();
    await runtime.activateMigration(initialSource, { sourceExportVerified: true, v5ExportVerified: true });
    const original = localStorage.getItem('gymverse_history');
    const { createBackupV5, previewBackupV5, restoreBackupV5 } = await import('./src/gv-data.js');
    const archive = await createBackupV5({
      gymverse_schema: 4,
      gymverse_history: [{ id: 'restored-synthetic', date: '2026-02-03T12:00:00.000Z', details: [{ exerciseId: 'bench_flat', weight: 55, reps: 6 }] }],
      gymverse_last_weights: { bench_flat: [{ weight: 55, reps: 6 }] },
      gymverse_body: [{ date: '2026-02-03', kg: 80 }],
      gymverse_plans: [], gymverse_custom: {}, gymverse_active: { planId: 'synthetic', timerEndAt: 9999999999999, restState: { endsAt: 9999999999999, pausedLeft: null, duration: 60, completedStep: 0, completedSet: 1, completedName: 'Synthetic', targetStep: 0, targetSet: 2 }, sets: [] },
      gymverse_draft_v1: { version: 1, items: [{ planId: 'synthetic', sessionId: 's1', step: 0, setNumber: 1, weight: '55', reps: '6' }] },
      gymverse_rest: 180, gymverse_bar: 15
    }, { createdAt: '2026-02-04T00:00:00.000Z' });
    const preview = await previewBackupV5(archive);
    const restored = await restoreBackupV5(runtime.storage, preview, { confirmed: true, restoreActive: true, restoreDrafts: true });
    return {
      restored, original, sourceAfter: localStorage.getItem('gymverse_history'),
      history: runtime.get('gymverse_history'), weights: runtime.get('gymverse_last_weights'), body: runtime.get('gymverse_body'),
      active: runtime.get('gymverse_active'), drafts: runtime.get('gymverse_draft_v1'), rest: runtime.get('gymverse_rest'), bar: runtime.get('gymverse_bar')
    };
  });
  expect(result.restored.status).toBe('restored');
  expect(result.sourceAfter).toBe(result.original);
  expect(result.history[0].id).toBe('restored-synthetic');
  expect(result.weights.bench_flat[0].weight).toBe(55);
  expect(result.body[0].kg).toBe(80);
  expect(result.active.timerEndAt).toBe(0);
  expect(result.active.restState).toBeUndefined();
  expect(result.drafts.items[0].weight).toBe('55');
  expect(result.rest).toBe(180);
  expect(result.bar).toBe(15);
});

test('restores auxiliary history and media for every non-active profile in ZIP v5', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    const initialSource = await runtime.previewMigration();
    await runtime.activateMigration(initialSource, { sourceExportVerified: true, v5ExportVerified: true });
    const { createBackupV5, previewBackupV5, restoreBackupV5, readLegacyInterpretations, readCustomMedia } = await import('./src/gv-data.js');
    const profileId = 'profile-second-0001';
    const interpretation = { id: 'synthetic-history-rule', exerciseId: 'bench_flat', sessionIds: ['synthetic-session'], ruleVersion: 1, source: 'user_confirmed', confirmedAt: '2026-02-04T00:00:00.000Z', interpretation: { unit: 'user_confirmed' } };
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
    const snapshot = {
      gymverse_schema: 4, gymverse_history: [], gymverse_last_weights: {}, gymverse_body: [], gymverse_plans: [], gymverse_custom: {},
      gymverse_profiles_v1: { schemaVersion: 1, activeProfileId: 'legacy-default-profile', profiles: [
        { id: 'legacy-default-profile', name: 'Profil syntetyczny', createdAt: '2026-02-01T00:00:00.000Z', attributes: { age: null, sex: null, heightCm: null, weightKg: null, experience: null, equipment: [], restrictions: [] }, data: {} },
        { id: profileId, name: 'Drugi profil syntetyczny', createdAt: '2026-02-02T00:00:00.000Z', attributes: { age: null, sex: null, heightCm: null, weightKg: null, experience: null, equipment: [], restrictions: [] }, data: {} }
      ] }
    };
    const archive = await createBackupV5(snapshot, { profileAuxiliaries: [{ profileId, interpretations: [interpretation], media: [{ name: 'custom-media/synthetic.png', bytes }] }] });
    const preview = await previewBackupV5(archive);
    const restored = await restoreBackupV5(runtime.storage, preview, { confirmed: true, restoreActive: false, restoreDrafts: false });
    const interpretations = await readLegacyInterpretations({ profileId });
    const media = await readCustomMedia({ profileId });
    return { restored, interpretations, media: media.map(item => ({ name: item.name, bytes: Array.from(item.bytes) })) };
  });
  expect(result.restored.status).toBe('restored');
  expect(result.restored.profileAuxiliaries).toBe(2);
  expect(result.interpretations.map(item => item.id)).toContain('synthetic-history-rule');
  expect(result.media).toEqual([{ name: 'custom-media/synthetic.png', bytes: [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0] }]);
});

test('exports ZIP v5 from the active IndexedDB snapshot after cutover', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    const seeded = {
      gymverse_schema: 4,
      gymverse_history: [{ id: 'active-source-synthetic', date: '2026-04-05T12:00:00.000Z', details: [{ exerciseId: 'bench_flat', weight: 42, reps: 9 }] }],
      gymverse_last_weights: { bench_flat: [{ weight: 42, reps: 9 }] },
      gymverse_body: [{ date: '2026-04-05', kg: 79 }],
      gymverse_plans: [{ id: 'backup-synthetic', title: 'Synthetic', exercises: [{ key: 'bench_flat', sets: 3, target: '5-8' }] }],
      gymverse_custom: {}, gymverse_rest: 90, gymverse_bar: 20
    };
    Object.entries(seeded).forEach(([key, value]) => localStorage.setItem(key, JSON.stringify(value)));
    const sourceBefore = localStorage.getItem('gymverse_history');
    const before = await runtime.previewMigration();
    await runtime.activateMigration(before, { sourceExportVerified: true, v5ExportVerified: true });
    const raw = await runtime.exportSnapshot();
    const snapshot = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, JSON.parse(value)]));
    const { createBackupV5, previewBackupV5 } = await import('./src/gv-data.js');
    const archive = await createBackupV5(snapshot, { createdAt: '2026-04-06T00:00:00.000Z' });
    const inspected = await previewBackupV5(archive);
    return { mode: runtime.mode, archiveSize: archive.size, inspected: { ok: inspected.ok, counts: inspected.counts, history: inspected.snapshot.gymverse_history, plans: inspected.snapshot.gymverse_plans, rest: inspected.snapshot.gymverse_rest }, sourceBefore, sourceAfter: localStorage.getItem('gymverse_history') };
  });
  expect(result.mode).toBe('indexeddb');
  expect(result.archiveSize).toBeGreaterThan(0);
  expect(result.inspected.ok).toBe(true);
  expect(result.inspected.counts).toMatchObject({ sessions: 1, sets: 1, plans: 1 });
  expect(result.inspected.history[0].id).toBe('active-source-synthetic');
  expect(result.inspected.plans[0].id).toBe('backup-synthetic');
  expect(result.inspected.rest).toBe(90);
  expect(result.sourceAfter).toBe(result.sourceBefore);
});

test('restores synthetic JSON v4 into IndexedDB while retaining app settings and idling its timer', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const runtime = window.__gymverseTestHarness.getStore();
    localStorage.setItem('gymverse_schema', '2');
    localStorage.setItem('gymverse_history', '[]');
    localStorage.setItem('gymverse_rest', '240');
    const sourceBefore = localStorage.getItem('gymverse_history');
    const migration = await runtime.previewMigration();
    await runtime.activateMigration(migration, { sourceExportVerified: true, v5ExportVerified: true });
    const { restoreLegacyV4 } = await import('./src/gv-data.js');
    const restored = await restoreLegacyV4(runtime.storage, {
      app: 'gymverse', version: 4, exportedAt: '2026-05-06T00:00:00.000Z',
      history: [{ date: '2026-05-05T12:00:00.000Z', details: [{ exerciseId: 'bench_flat', weight: 60, reps: 5 }] }],
      lastWeights: { bench_flat: [{ weight: 60, reps: 5 }] }, body: [{ date: '2026-05-05', kg: 78 }],
      plans: [{ id: 'v4-synthetic', title: 'v4', exercises: [{ key: 'bench_flat', sets: 2, target: '5-8' }] }],
      custom: {},
      activeWorkout: { planId: 'v4-synthetic', timerEndAt: 9999999999999, sets: [] },
      drafts: { version: 1, items: [{ planId: 'v4-synthetic', sessionId: 'v4-session', step: 0, setNumber: 1, weight: '60', reps: '5' }] }
    }, { confirmed: true, restoreActive: true, restoreDrafts: true });
    return {
      restored, sourceBefore, sourceAfter: localStorage.getItem('gymverse_history'),
      history: runtime.get('gymverse_history'), lastWeights: runtime.get('gymverse_last_weights'),
      body: runtime.get('gymverse_body'), plans: runtime.get('gymverse_plans'),
      active: runtime.get('gymverse_active'), drafts: runtime.get('gymverse_draft_v1'), rest: runtime.get('gymverse_rest')
    };
  });
  expect(result.restored.status).toBe('restored');
  expect(result.sourceAfter).toBe(result.sourceBefore);
  expect(result.history[0].details[0].weight).toBe(60);
  expect(result.lastWeights.bench_flat[0].reps).toBe(5);
  expect(result.body[0].kg).toBe(78);
  expect(result.plans[0].id).toBe('v4-synthetic');
  expect(result.active.timerEndAt).toBe(0);
  expect(result.drafts.items[0].weight).toBe('60');
  expect(result.rest).toBe(240);
});

test('rejects malformed input before creating or activating a database snapshot', async ({ page }) => {
  const result = await page.evaluate(async snapshot => {
    const { stageLegacyMigration } = await import('/src/gv-data.js');
    try { await stageLegacyMigration(snapshot); return 'unexpected-success'; }
    catch (error) { return error.message; }
  }, { gymverse_schema: 2, gymverse_history: [{ details: [{ exerciseId: 'synthetic', weight: -1, reps: 0 }] }] });
  expect(result).toBe('LEGACY_SNAPSHOT_INVALID');
  const dbExists = await page.evaluate(() => new Promise(resolve => {
    const request = indexedDB.open('gymverse-db-v3');
    request.onsuccess = () => { request.result.close(); resolve(true); };
    request.onerror = () => resolve(false);
    request.onupgradeneeded = () => { request.transaction.abort(); resolve(false); };
  }));
  expect(dbExists).toBe(false);
});

test('stages a synthetic legacy v4 export into canonical keys without mutating the export', async ({ page }) => {
  const result = await page.evaluate(async legacy => {
    const before = JSON.stringify(legacy);
    const { stageLegacyMigration } = await import('./src/gv-data.js');
    const migration = await stageLegacyMigration(legacy);
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('gymverse-db-v3', 4);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const pointer = await new Promise((resolve, reject) => {
      const request = db.transaction('meta').objectStore('meta').get('activeSnapshot');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return { status: migration.status, keys: pointer.keys, unchanged: before === JSON.stringify(legacy) };
  }, {
    app: 'gymverse', version: 4, exportedAt: '2026-01-02T00:00:00.000Z',
    history: [{ date: '2026-01-01T12:00:00.000Z', details: [{ exerciseId: 'synthetic', weight: 20, reps: 5 }] }],
    lastWeights: {}, body: [], plans: [], custom: {}
  });
  expect(result.status).toBe('activated');
  expect(result.keys).toContain('gymverse_history');
  expect(result.keys).not.toContain('history');
  expect(result.unchanged).toBe(true);
});

test('creates and previews a synthetic ZIP v5 through the browser served module', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { createBackupV5, previewBackupV5 } = await import('./src/gv-data.js');
    const snapshot = {
      gymverse_schema: 4,
      gymverse_history: [{ date: '2026-01-01T12:00:00.000Z', details: [{ exerciseId: 'synthetic', weight: 25, reps: 10 }] }],
      gymverse_plans: [], gymverse_custom: {}, gymverse_body: [], gymverse_last_weights: {},
      gymverse_active: { planId: 'synthetic', startedAt: 1, sets: [] },
      gymverse_draft_v1: { version: 1, items: [] }
    };
    const archive = await createBackupV5(snapshot, { createdAt: '2026-01-02T00:00:00.000Z' });
    const preview = await previewBackupV5(archive);
    return { type: archive.type, size: archive.size, counts: preview.counts, activePresent: !!preview.snapshot.gymverse_active };
  });
  expect(result.type).toBe('application/zip');
  expect(result.size).toBeGreaterThan(0);
  expect(result.counts).toMatchObject({ sessions: 1, sets: 1 });
  expect(result.activePresent).toBe(true);
});

test('restores a synthetic ZIP v5 through the application confirmation flow', async ({ page }) => {
  const archiveBytes = await page.evaluate(async () => {
    const { createBackupV5 } = await import('./src/gv-data.js');
    const archive = await createBackupV5({
      gymverse_schema: 4,
      gymverse_history: [{ date: '2026-02-03T12:00:00.000Z', details: [{ exerciseId: 'bench_flat', weight: 20, reps: 5 }] }],
      gymverse_plans: [], gymverse_custom: {}, gymverse_body: [], gymverse_last_weights: {},
      gymverse_active: { planId: 'synthetic', startedAt: 2, sets: [] },
      gymverse_draft_v1: { version: 1, items: [{ planId: 'synthetic', sessionId: '2', step: 0, setNumber: 1, weight: '20', reps: '5', updatedAt: 1 }] }
    }, {
      createdAt: '2026-02-04T00:00:00.000Z',
      customMedia: [{ name: 'custom-media/synthetic.png', bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]) }],
      legacyInterpretations: [{ id: 'rule-synthetic', exerciseId: 'synthetic', sessionIds: ['session-synthetic'], ruleVersion: 1, source: 'user_confirmed', confirmedAt: '2026-02-04T00:00:00.000Z', interpretation: { unit: 'user_confirmed' } }]
    });
    return Array.from(new Uint8Array(await archive.arrayBuffer()));
  });
  await page.evaluate(() => localStorage.setItem('gymverse_history', JSON.stringify([{ date: 'old synthetic state', details: [] }])));
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#importFile').setInputFiles({ name: 'gymverse_backup_synthetic.zip', mimeType: 'application/zip', buffer: Buffer.from(archiveBytes) });
  await page.locator('[data-backup-choice="restore"]') .click();
  await page.waitForFunction(() => {
    try { return JSON.parse(localStorage.getItem('gymverse_history') || '[]')[0]?.date === '2026-02-03T12:00:00.000Z'; }
    catch { return false; }
  });
  const restored = await page.evaluate(() => ({
    active: JSON.parse(localStorage.getItem('gymverse_active') || 'null'),
    drafts: JSON.parse(localStorage.getItem('gymverse_draft_v1') || 'null')
  }));
  expect(restored.active.startedAt).toBe(2);
  expect(restored.drafts.items).toHaveLength(1);
  const interpretations = await page.evaluate(async () => {
    const store = window.__gymverseTestHarness.getStore();
    const profileId = store.get('gymverse_profiles_v1')?.activeProfileId;
    const { readLegacyInterpretations, readCustomMedia } = await import('./src/gv-data.js');
    return { interpretations: await readLegacyInterpretations({ profileId }), media: await readCustomMedia({ profileId }) };
  });
  expect(interpretations.interpretations).toHaveLength(1);
  expect(interpretations.interpretations[0]).toMatchObject({ source: 'user_confirmed', exerciseId: 'synthetic' });
  expect(interpretations.media).toHaveLength(1);
  expect(interpretations.media[0].name).toBe('custom-media/synthetic.png');
});

test('offers a confirmed full restore for legacy JSON v4 while preserving unrelated app settings', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('gymverse_history', JSON.stringify([{ date: 'old synthetic state', details: [] }]));
    localStorage.setItem('gymverse_rest', '75');
  });
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#importFile').setInputFiles({
    name: 'synthetic-full-restore-v4.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      app: 'gymverse', version: 4, exportedAt: '2026-03-01T00:00:00.000Z',
      history: [{ date: '2026-02-28T12:00:00.000Z', details: [{ exerciseId: 'bench_flat', weight: 10, reps: 5 }] }],
      lastWeights: {}, body: [], plans: [], custom: {}
    }))
  });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('gymverse_history') || '[]')[0]?.date === '2026-02-28T12:00:00.000Z');
  expect(await page.evaluate(() => localStorage.getItem('gymverse_rest'))).toBe('75');
});

test('stores confirmed legacy interpretations separately from source history', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const rawHistory = JSON.stringify([{ date: 'synthetic-date', details: [] }]);
    localStorage.setItem('gymverse_history', rawHistory);
    const { saveLegacyInterpretation, readLegacyInterpretations } = await import('./src/gv-data.js');
    const saved = await saveLegacyInterpretation({
      id: 'rule-synthetic', exerciseId: 'bench_flat', sessionIds: ['session-synthetic'], ruleVersion: 1,
      source: 'user_confirmed', confirmedAt: '2026-01-02T00:00:00.000Z', interpretation: { load: 'per_dumbbell' }
    });
    return { saved, rows: await readLegacyInterpretations(), unchanged: localStorage.getItem('gymverse_history') === rawHistory };
  });
  expect(result.rows).toHaveLength(1);
  expect(result.saved.source).toBe('user_confirmed');
  expect(result.unchanged).toBe(true);
});

test('service worker installs and serves the backup module and ZIP codec offline', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const cached = await page.evaluate(async () => {
    const cache = await caches.open('gymverse-v56');
    return {
      module: !!await cache.match(new URL('src/gv-data.js', location.href).href),
      codec: !!await cache.match(new URL('src/vendor/zip.min.js', location.href).href)
    };
  });
  expect(cached).toEqual({ module: true, codec: true });
  await context.setOffline(true);
  const offline = await page.evaluate(async () => {
    const response = await fetch('src/gv-data.js');
    return { ok: response.ok, status: response.status, content: (await response.text()).includes('createBackupV5') };
  });
  expect(offline).toEqual({ ok: true, status: 200, content: true });
});

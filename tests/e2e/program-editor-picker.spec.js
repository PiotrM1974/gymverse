import {test, expect} from '@playwright/test';
const programId='pg_'+'a'.repeat(32);
const snapshot=page=>page.evaluate(()=>window.__gymverseTestHarness.getStore().refreshSnapshot());
async function boot(page,extraDay=false){
 page.on('dialog',dialog=>dialog.accept());
 await page.addInitScript(({id,extraDay})=>{
  const exercise={key:'bench_flat',sets:2,target:'8',variantId:'default'};
  const plans=[{id:'one',title:'Dzień pierwszy',exercises:[exercise]},{id:'two',title:'Dzień drugi',exercises:[exercise]}];
  if(extraDay)plans.push({id:'extra',title:'Samodzielny',exercises:[exercise]});
  localStorage.setItem('gymverse_schema','4');localStorage.setItem('gymverse_plans',JSON.stringify(plans));localStorage.setItem('gymverse_history','[]');
  localStorage.setItem('gymverse_profiles_v1',JSON.stringify({schemaVersion:1,activeProfileId:'test-profile',profiles:[{id:'test-profile',name:'Test',attributes:{},data:{},planPrograms:{schemaVersion:1,assignedProgramId:id,programs:[{id,title:'Program testowy',dayPlanIds:['one','two']}]}}]}));
 },{id:programId,extraDay});
 await page.goto('/');await expect.poll(()=>page.evaluate(()=>!!window.__gymverseTestHarness)).toBe(true);
 await page.locator('[data-act="editPlans"]').click();await page.locator('[data-act="programEdit"]').click();
}
const action=(page,name)=>page.locator(`[data-program-action="${name}"]`);
test('shows custom exercise validation inside the open picker',async({page})=>{
 await boot(page);await action(page,'edit').click();await page.locator('[data-act="peOpenPicker"]').click();
 const dialog=page.locator('dialog.exercise-picker');await dialog.locator('summary').click();await dialog.locator('[data-act="peCreateCustom"]').click();
 await expect(dialog.locator('.exercise-picker__status')).toContainText('Podaj nazwę ćwiczenia');
});
test('deletes a standalone day attached in the same edit',async({page})=>{
 await boot(page,true);await page.locator('#programAttach').selectOption('extra');await action(page,'attach').click();
 await action(page,'deleteDay').click();await action(page,'save').click();
 await expect(page.locator('#view-program-preview')).toBeVisible();const profile=JSON.parse((await snapshot(page)).gymverse_profiles_v1).profiles[0];
 expect(profile.planPrograms.archivedDayPlanIds).toContain('extra');
});
test('adds a searched exercise with its thumbnail, and removes it from the draft',async({page})=>{
 await boot(page);await action(page,'edit').click();await page.locator('[data-act="peOpenPicker"]').click();
 const dialog=page.locator('dialog.exercise-picker');await expect(dialog).toBeVisible();
 await page.locator('#exercisePickerSearch').fill('bieznia');await expect(dialog.locator('[data-pick]')).toHaveCount(3);
 await expect(dialog.locator('[data-pick="treadmill_walk"] img')).toBeVisible();
 for(const theme of ['light','dark']){await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.setViewportSize({width:320,height:760});expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);}
 await dialog.locator('[data-pick="treadmill_walk"]').click();await expect(dialog).toHaveCount(0);
 await expect(page.locator('#planEditBody')).toContainText('Bieżnia – marsz po płaskim');await page.locator('[data-act="peDel"]').last().click();await expect(page.locator('#planEditBody')).not.toContainText('Bieżnia – marsz po płaskim');
});
test('removes a day only on saving and keeps historical day data',async({page})=>{
 await boot(page);const before=await snapshot(page);await action(page,'deleteDay').click();
 expect((await snapshot(page)).gymverse_plans).toBe(before.gymverse_plans);await expect(action(page,'select')).toHaveCount(1);
 await action(page,'save').click();await expect(page.locator('#view-program-preview')).toBeVisible();const after=await snapshot(page);const profile=JSON.parse(after.gymverse_profiles_v1).profiles[0];
 expect(profile.planPrograms.programs[0].dayPlanIds).toEqual(['two']);expect(profile.planPrograms.archivedDayPlanIds).toContain('one');expect(after.gymverse_history).toBe(before.gymverse_history);expect(after.gymverse_plans).toBe(before.gymverse_plans);
});
test('removes the saved program while editing without removing history or day records',async({page})=>{
 await boot(page);const before=await snapshot(page);await action(page,'edit').click();await page.getByRole('button',{name:'Usuń cały program',exact:true}).click();
 await expect(page.locator('#view-plan-library')).toHaveClass(/active/);const after=await snapshot(page),profile=JSON.parse(after.gymverse_profiles_v1).profiles[0];
 expect(profile.planPrograms.programs).toEqual([]);expect(profile.planPrograms.archivedDayPlanIds).toEqual(expect.arrayContaining(['one','two']));expect(after.gymverse_history).toBe(before.gymverse_history);expect(after.gymverse_plans).toBe(before.gymverse_plans);
});
test('failed program deletion keeps the saved program and the editable draft',async({page})=>{
 await boot(page);await expect(page.locator('#view-program-editor [data-working-status]')).toHaveText('Szkic zachowany na tym urządzeniu.');const before=await snapshot(page);
 await page.evaluate(()=>{const store=window.__gymverseTestHarness.getStore(),old=store.transact.bind(store);store.transact=updates=>updates.gymverse_profiles_v1?Promise.reject(Error('synthetic refusal')):old(updates);});
 await action(page,'deleteProgram').click();await expect(page.locator('#toast')).toContainText('Nie usunięto programu');const after=await snapshot(page);
 expect(after.gymverse_profiles_v1).toBe(before.gymverse_profiles_v1);expect(after.gymverse_plans).toBe(before.gymverse_plans);expect(after.gymverse_history).toBe(before.gymverse_history);await expect(page.locator('#view-program-editor')).toHaveClass(/active/);
});
test('opens the picker and its thumbnails after an offline reload',async({page,context})=>{
 await boot(page);await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();await expect.poll(()=>page.evaluate(()=>!!window.__gymverseTestHarness)).toBe(true);
 await page.locator('[data-act="editPlans"]').click();await page.locator('[data-act="programEdit"]').click();await page.locator('[data-recover="resume"]').click();await action(page,'edit').click();await page.locator('[data-act="peOpenPicker"]').click();
 await page.locator('#exercisePickerSearch').fill('bieznia');const img=page.locator('[data-pick="treadmill_walk"] img');await expect(img).toBeVisible();await expect.poll(()=>img.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
});

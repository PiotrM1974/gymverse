import { CARDIO_EXERCISES, MOBILITY_EXERCISES } from './catalog-expansion.js';
const ids = new Set([...CARDIO_EXERCISES, ...MOBILITY_EXERCISES].map(item => item.id));
const sexes = ['male', 'female'];
const sha = /^[a-f0-9]{64}$/;
export function validateCardioPresentations(registry) {
  if (registry?.version !== 1 || registry.status !== 'local-candidate' || !Array.isArray(registry.records) || registry.records.length !== ids.size) return false;
  const seen = new Set();
  for (const record of registry.records) {
    if (!ids.has(record.exerciseId) || seen.has(record.exerciseId) || record.variantId !== 'default' || record.status !== 'local-candidate') return false;
    seen.add(record.exerciseId);
    if (record.positions?.lower !== 'left' || record.positions?.raised !== 'right' || !['lower','raised'].every(k => typeof record.labels?.[k] === 'string' && record.labels[k].trim()) || !['lower','raised','details','thumbnail'].every(k => typeof record.copy?.[k] === 'string' && record.copy[k].trim())) return false;
    for (const sex of sexes) {
      const views = record.bySex?.[sex];
      if (!sha.test(views?.source?.sha256 || '') || !/^libfile_[a-zA-Z0-9_-]+$/.test(views?.source?.libraryId || '')) return false;
      for (const [view, folder, width, height] of [['technique','technique',768,512],['thumbnail','thumbnails',256,256]]) {
        const asset = views?.[view];
        if (asset?.path !== `src/data/exercise-images/selected/${folder}/${record.exerciseId}__default-${sex}.webp` || asset.mimeType !== 'image/webp' || asset.width !== width || asset.height !== height || !Number.isInteger(asset.sizeBytes) || asset.sizeBytes < 1 || !sha.test(asset.sha256 || '') || typeof asset.altText !== 'string' || !asset.altText.trim() || asset.status !== 'local-candidate') return false;
      }
    }
  }
  return true;
}
export function resolveCardioPresentation(registry, exerciseId, sex = 'male') {
  if (!validateCardioPresentations(registry)) return {status:'error',code:'CARDIO_PRESENTATION_REGISTRY_INVALID'};
  const record=registry.records.find(item => item.exerciseId===exerciseId);
  if (!record) return {status:'legacy',exerciseId};
  if (!sexes.includes(sex)) return {status:'error',code:'PRESENTATION_SEX_INVALID'};
  return {status:'local-candidate',exerciseId,sex,technique:record.bySex[sex].technique,thumbnail:record.bySex[sex].thumbnail};
}

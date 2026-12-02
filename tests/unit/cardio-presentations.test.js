import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { validateCardioPresentations, resolveCardioPresentation } from '../../src/exercise/cardio-presentations.js';
import registry from '../../src/data/exercise-presentations/cardio-registry.json' with {type:'json'};
import { CARDIO_EXERCISES, MOBILITY_EXERCISES } from '../../src/exercise/catalog-expansion.js';

describe('approved cardio presentations', () => {
  it('covers both silhouettes of every timed activity and preserves the source and converted image hashes', () => {
    expect(validateCardioPresentations(registry)).toBe(true);
    expect(registry.records.map(r=>r.exerciseId).sort()).toEqual([...CARDIO_EXERCISES,...MOBILITY_EXERCISES].map(r=>r.id).sort());
    for (const record of registry.records) for (const sex of ['male','female']) {
      const result=resolveCardioPresentation(registry,record.exerciseId,sex);
      expect(result.status).toBe('local-candidate');
      for (const asset of [result.technique,result.thumbnail]) {
        expect(existsSync(asset.path)).toBe(true);
        expect(createHash('sha256').update(readFileSync(asset.path)).digest('hex')).toBe(asset.sha256);
      }
    }
  });
  it('rejects unknown sex, damaged records and an absent exercise without substitution', () => {
    expect(resolveCardioPresentation(registry,'treadmill_walk','other').status).toBe('error');
    expect(resolveCardioPresentation(registry,'missing','male').status).toBe('legacy');
    expect(validateCardioPresentations({...registry,records:registry.records.slice(1)})).toBe(false);
  });
});

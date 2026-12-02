import {describe,it,expect} from 'vitest';
import { EXERCISE_ATLAS_MAP } from '../../src/data/anatomy/atlas-data.js';
describe('cardio muscle maps',()=>{
 it('shows indicative leg regions for walking, running and stairs without classifying stretching as active muscle work',()=>{
  for(const id of ['treadmill_walk','treadmill_incline','treadmill_run','outdoor_walk','outdoor_run','outdoor_stairs','stair_climber']) {
   const entry=EXERCISE_ATLAS_MAP[id];expect(entry?.cardio).toBe(true);expect(entry.primary.length).toBeGreaterThan(0);expect(entry.note).toMatch(/orientacyj/i);
  }
  expect(EXERCISE_ATLAS_MAP.stretching_static).toBeUndefined();
 });
});

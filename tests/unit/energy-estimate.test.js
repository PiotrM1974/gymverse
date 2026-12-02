import { expect, it } from 'vitest';
import { getRuntimeExerciseCatalog } from '../../src/exercise/catalog.js';
import { CARDIO_EXERCISES, MOBILITY_EXERCISES, exerciseDuration, isCardioExercise } from '../../src/exercise/catalog-expansion.js';
import { estimateExerciseEnergy } from '../../src/exercise/energy-estimate.js';

it('uses actual or planned duration as appropriate, and distinguishes cardio, timed strength and reps', () => {
  const treadmill = { key: 'treadmill_incline', sets: 1, target: '20-40', reps: 15 };
  expect(estimateExerciseEnergy(treadmill, 80)).toBeCloseTo(252);
  expect(estimateExerciseEnergy(treadmill, 80, { logged: true })).toBeCloseTo(126);
  expect(estimateExerciseEnergy({ key: 'plank', sets: 2, target: '30' }, 80, { bodyweight: true })).toBeCloseTo(2.8);
  expect(estimateExerciseEnergy({ key: 'bench_flat', sets: 3 }, 80)).toBeCloseTo(7);
  expect(estimateExerciseEnergy(treadmill, null)).toBeNull();
});

it('keeps treadmill walking/running and stretching in the right timed catalog groups', () => {
  const catalog = getRuntimeExerciseCatalog();
  expect(CARDIO_EXERCISES.map(item => item.id)).toContain('treadmill_walk');
  expect(CARDIO_EXERCISES.map(item => item.id)).toContain('treadmill_run');
  expect(catalog.find(item => item.id === 'treadmill_walk')?.group).toBe('Cardio');
  expect(catalog.find(item => item.id === 'treadmill_run')?.group).toBe('Cardio');
  expect(MOBILITY_EXERCISES).toHaveLength(1);
  expect(catalog.find(item => item.id === 'stretching_static')?.group).toBe('Rozciąganie');
  expect(exerciseDuration('stretching_static')).toMatchObject({ unit: 'min', target: '20' });
  expect(isCardioExercise('stretching_static')).toBe(false);
});

it('estimates active calories for representative treadmill pace and mild stretching MET values', () => {
  expect(estimateExerciseEnergy({ key: 'treadmill_walk', sets: 1, target: '20' }, 80)).toBeCloseTo(70);
  expect(estimateExerciseEnergy({ key: 'treadmill_run', sets: 1, target: '20' }, 80)).toBeCloseTo(210);
  expect(estimateExerciseEnergy({ key: 'stretching_static', sets: 1, target: '20' }, 80)).toBeCloseTo(36.4);
  expect(estimateExerciseEnergy({ key: 'stretching_static', reps: 10 }, 80, { logged: true })).toBeCloseTo(18.2);
  expect(estimateExerciseEnergy({ key: 'stretching_static', reps: 0 }, 80, { logged: true })).toBeNull();
  expect(estimateExerciseEnergy({ key: 'stretching_static', sets: 1, target: '20' }, null)).toBeNull();
});

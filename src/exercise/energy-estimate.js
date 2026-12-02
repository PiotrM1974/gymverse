import { exerciseDuration } from './catalog-expansion.js';

// Reference activities: 2024 Adult Compendium. Treadmill values are representative
// paces (walk code 17352: 3.5 MET; running code 12030: 8.5 MET); the app does not
// collect pace/grade, so these are estimates. Incline/other machine mappings use
// the closest comparable Compendium activity. Stretching uses mild code 02101.
export const CARDIO_MET = Object.freeze({
  treadmill_walk: 3.5, treadmill_incline: 7, treadmill_run: 8.5,
  stair_climber: 9.3, stepper: 5.5, stationary_bike: 6, spin_bike: 9,
  elliptical: 5, rowing_ergometer: 5, outdoor_walk: 3.8,
  outdoor_run: 8.5, outdoor_cycling: 7, outdoor_stairs: 6.8, jump_rope: 11,
  stretching_static: 2.3
});
export const STRENGTH_SET_SECONDS = 40;
export function durationTarget(exercise) {
  const spec = exerciseDuration(exercise.key);
  if (!spec) return null;
  const [first, last = first] = String(exercise.target ?? spec.target).split('-').map(Number);
  return first > 0 && last >= first && last <= spec.max ? (first + last) / 2 : Number(spec.target);
}

export function estimateExerciseEnergy(exercise, weightKg, { logged = false, bodyweight = false } = {}) {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return null;
  const duration = exerciseDuration(exercise.key);
  const amount = logged ? Number(exercise.reps) : durationTarget(exercise);
  const minutes = duration
    ? amount / (duration.unit === 's' ? 60 : 1)
    : STRENGTH_SET_SECONDS / 60;
  const sets = logged ? 1 : Number(exercise.sets);
  if (!(minutes > 0) || !(sets > 0)) return null;
  const met = CARDIO_MET[exercise.key] ?? (bodyweight ? 3 : 3.5);
  // Active energy above resting expenditure. Exclude rest between sets.
  return (met - 1) * 3.5 * weightKg / 200 * minutes * sets;
}

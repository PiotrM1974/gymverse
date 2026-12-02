const strength = (id, name, group, equipment, groups, pattern, primaryMuscles, secondaryMuscles, options = {}) => ({
  id, name, group, equipment, primaryMuscles, secondaryMuscles,
  generator: { groups, equipment: [equipment], pattern, ...(options.floor ? { floor: true } : {}) },
  ...(options.bodyweight ? { bodyweight: true } : {}),
  ...(options.duration ? { duration: options.duration } : {}),
  metadata: options.metadata || {
    loadUnit: options.bodyweight ? 'additional_weight' : equipment === 'dumbbells' ? 'per_dumbbell' : 'displayed_load',
    executionMode: options.bodyweight ? 'bodyweight' : equipment === 'barbell' ? 'barbell' : equipment === 'dumbbells' ? 'simultaneous' : 'machine_or_cable',
    repsUnit: 'per_set', implementCount: equipment === 'dumbbells' ? 2 : 1, trainedSides: 2
  }
});

const minutes = Object.freeze({ unit: 'min', target: '20', max: 600 });
const seconds = Object.freeze({ unit: 's', target: '30', max: 600 });
const cardio = (id, name, equipment) => ({
  id, name, equipment, group: 'Cardio', primaryMuscles: [], secondaryMuscles: [],
  duration: minutes, defaultVariant: null
});

export const STRENGTH_ADDITIONS = Object.freeze([
  strength('rdl_dumbbells', 'Rumuński martwy ciąg z hantlami', 'Nogi', 'dumbbells', ['hamstrings', 'glutes'], 'hip_hinge', ['kulszowo-goleniowe'], ['pośladkowe wielkie']),
  strength('rdl_barbell', 'Rumuński martwy ciąg ze sztangą', 'Nogi', 'barbell', ['hamstrings', 'glutes'], 'hip_hinge', ['kulszowo-goleniowe'], ['pośladkowe wielkie']),
  strength('cable_pull_through', 'Przeciąganie linki wyciągu między nogami', 'Nogi', 'cables', ['glutes', 'hamstrings'], 'hip_hinge', ['pośladkowe wielkie'], ['kulszowo-goleniowe']),
  strength('calf_raise_standing', 'Wspięcia na palce stojąc', 'Nogi', 'bodyweight', ['calves'], 'calves', ['łydki'], [], { bodyweight: true }),
  strength('calf_raise_dumbbells', 'Wspięcia na palce stojąc z hantlami', 'Nogi', 'dumbbells', ['calves'], 'calves', ['łydki'], []),
  strength('calf_raise_seated', 'Wspięcia na palce siedząc na maszynie', 'Nogi', 'machines', ['calves'], 'calves', ['łydki'], []),
  strength('cable_crunch', 'Spięcia brzucha na wyciągu (Allahy)', 'Brzuch', 'cables', ['core'], 'core', ['mięśnie brzucha'], []),
  strength('dead_bug', 'Martwy robak (dead bug)', 'Brzuch', 'bodyweight', ['core'], 'core', ['mięśnie brzucha'], [], { bodyweight: true, floor: true }),
  strength('plank', 'Deska (plank)', 'Brzuch', 'bodyweight', ['core'], 'core', ['mięśnie brzucha'], [], { bodyweight: true, floor: true, duration: seconds })
]);

export const CARDIO_EXERCISES = Object.freeze([
  cardio('treadmill_walk', 'Bieżnia – marsz po płaskim', 'Bieżnia'),
  cardio('treadmill_incline', 'Bieżnia – marsz pod górę', 'Bieżnia'),
  cardio('treadmill_run', 'Bieżnia – bieg', 'Bieżnia'),
  cardio('stair_climber', 'Schody treningowe', 'Maszyna schodowa'),
  cardio('stepper', 'Stepper', 'Stepper'),
  cardio('stationary_bike', 'Rower stacjonarny', 'Rower stacjonarny'),
  cardio('spin_bike', 'Rower spinningowy', 'Rower spinningowy'),
  cardio('elliptical', 'Orbitrek', 'Orbitrek'),
  cardio('rowing_ergometer', 'Ergometr wioślarski', 'Ergometr wioślarski'),
  cardio('outdoor_walk', 'Marsz na zewnątrz', 'Bez sprzętu'),
  cardio('outdoor_run', 'Bieg na zewnątrz', 'Bez sprzętu'),
  cardio('outdoor_cycling', 'Jazda na rowerze', 'Rower'),
  cardio('outdoor_stairs', 'Wchodzenie po schodach', 'Schody'),
  cardio('jump_rope', 'Skakanie na skakance', 'Skakanka')
]);

export const MOBILITY_EXERCISES = Object.freeze([
  {
    id: 'stretching_static', name: 'Rozciąganie statyczne', group: 'Rozciąganie',
    equipment: 'Bez sprzętu', primaryMuscles: [], secondaryMuscles: [],
    duration: minutes, defaultVariant: null
  }
]);

const additions = new Map([...STRENGTH_ADDITIONS, ...CARDIO_EXERCISES, ...MOBILITY_EXERCISES].map(exercise => [exercise.id, exercise]));
export const exerciseDuration = id => additions.get(id)?.duration;
export const isCardioExercise = id => additions.get(id)?.group === 'Cardio';

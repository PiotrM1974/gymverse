import {describe,it,expect} from 'vitest';
import {groupExerciseChoices} from '../../src/features/plans/exercise-picker.js';
describe('exercise picker search',()=>{
 const choices=[{id:'one',name:'Wyciskanie hantli',group:'Klatka'},{id:'two',name:'Bieżnia – marsz',group:'Cardio'},{id:'three',name:'Własne ćwiczenie',group:'Inne'}];
 it('filters names without case or Polish accent sensitivity and preserves group order',()=>{
  expect(groupExerciseChoices(choices,['Klatka','Cardio','Inne'],'BIEZNIA')).toEqual([{name:'Cardio',items:[choices[1]]}]);
  expect(groupExerciseChoices(choices,['Klatka','Cardio','Inne'],'  ')).toHaveLength(3);
  expect(groupExerciseChoices(choices,['Klatka','Cardio','Inne'],'missing')).toEqual([]);
 });
});

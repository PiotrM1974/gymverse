const normalize = value => String(value ?? '').toLocaleLowerCase('pl-PL').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').trim();
export function groupExerciseChoices(choices, groups, query = '') {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  return groups.map(name => ({name, items: choices.filter(item => item.group === name && terms.every(term => normalize(`${item.name} ${item.searchText || ''}`).includes(term)))})).filter(group => group.items.length);
}

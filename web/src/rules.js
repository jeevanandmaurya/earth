// The numbers of the rules that turn what is measured of a place (ground under roofs, height, workplaces, usual houses) into plots. tools/fit-houses.mjs
// looks for better ones at measured places and judges them on others; what wins there goes to data/facts/house_rules.json and is handed over by Terrain. On 28 December 2026 nothing won: these stay.
export const START = {
  full: .92, fullness: .7,  // how much fuller than its pattern a quarter gets where satellites see more ground under roofs
  empty: 1,                 // least of that: under 1, quarters with few roofs get emptier than their pattern
  block: 1.9, block_at: 1,  // closed street fronts: how much fuller, and from which height (1: 3 to 5.5 floors)
  used: 3,                  // how fast free lots and gaps vanish in full quarters
  deep: .3,                 // how much deeper houses get there
  home: 0,                  // how far the usual size of a home in this part of the world moves the plots
  plot: .9, tall_at: 1,     // plots of tall houses: size against the buildings that stand there, and from which height (1: 5.5 to 9 floors)
  wide: 1,                  // plots of offices and halls: size against homes, as a power
  office: 3.5               // how fast offices take over from halls with height
};
export const R = { ...START };
export const use = rules => Object.assign(R, START, rules);

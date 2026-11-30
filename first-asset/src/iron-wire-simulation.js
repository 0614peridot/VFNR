// Translated from the supplied BP_SamplePaddle Blueprint graphs.
// Half-life values are copied verbatim from Class Defaults, not corrected from
// outside reference data. Activity is the original dimensionless level, not Bq.
export const HALF_LIVES = Object.freeze({ 'Mn-54':727, 'Fe-59':1080, 'Mn-56':2.58, 'Na-24':14.96 });
export function simulationHours(seconds, timeScale) { return seconds * timeScale / 60 / 60; }
export function irradiatedLevel(hours, halfLife) { return 1 - Math.exp(-Math.log(2) / halfLife * hours); }
export function cooledLevel(startingActivity, hours, halfLife) { return startingActivity * Math.exp(-Math.log(2) / halfLife * hours); }
export function activityLevels(hours, startingLevels = null) {
  return Object.fromEntries(Object.entries(HALF_LIVES).map(([isotope, halfLife]) => [isotope,
    startingLevels ? cooledLevel(startingLevels[isotope], hours, halfLife) : irradiatedLevel(hours, halfLife)]));
}
export const STAGES = ['intro','q1','q2','q3','q4','q5','q6','bridge','insert','inserted','q7','irradiation','coolingIntro','coolingPlace','q8','coolingReady','cooling','complete'];
export function nextStage(stage) { const i=STAGES.indexOf(stage); if(i<0)throw new Error('Unknown experiment stage'); return STAGES[Math.min(i+1, STAGES.length-1)]; }

let modulePromise;
let schedulerPromise;
export async function getScheduler() {
  if (!schedulerPromise) schedulerPromise = (async () => {
    modulePromise ||= import('https://esm.sh/ts-fsrs@6.0.1?bundle');
    const lib = await modulePromise;
    const scheduler = await lib.DefaultScheduler({ version: 'FSRS-7', desiredRetention: 0.9, enableShortTerm: true, learningSteps: ['1m', '10m'], relearningSteps: ['10m'], enableFuzz: true, maximumInterval: 36500 });
    return { scheduler, Rating: lib.Rating };
  })();
  return schedulerPromise;
}
export async function newSchedule(id, now = new Date()) {
  const { scheduler } = await getScheduler();
  return scheduler.newCard({ cardId: id, now });
}
export async function previews(card, now = new Date()) {
  const { scheduler } = await getScheduler();
  return [...scheduler.preview({ card: card.srs, now })];
}
export async function review(card, grade, now = new Date()) {
  const { scheduler, Rating } = await getScheduler();
  const result = await scheduler.review({ card: card.srs, grade: Rating[grade], now });
  const next = result.card || result;
  return { schedule: next, due: new Date(next.due).getTime(), log: result.log || null };
}
export const GRADE_ORDER = ['Again', 'Hard', 'Good', 'Easy'];


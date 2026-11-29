export const createSession = (items, mode) => ({ mode, items: items.map((i) => ({ ...i })), index: 0, results: [] });

export const isFinished = (s) => s.index >= s.items.length;

export const currentItem = (s) => (isFinished(s) ? null : s.items[s.index]);

export const answerCurrent = (s, correct) =>
  isFinished(s) ? s : { ...s, index: s.index + 1, results: [...s.results, Boolean(correct)] };

const topicOf = (ref) => ref.slice(ref.indexOf(":") + 1, ref.indexOf("/"));

export function summarize(s) {
  const topics = [];
  let correct = 0;
  s.results.forEach((ok, i) => {
    const topicId = topicOf(s.items[i].ref);
    let t = topics.find((x) => x.topicId === topicId);
    if (!t) topics.push((t = { topicId, total: 0, correct: 0 }));
    t.total++;
    if (ok) {
      t.correct++;
      correct++;
    }
  });
  return { total: s.results.length, correct, topics };
}

export function finishedBlocks(s) {
  const all = new Set();
  const open = new Set();
  s.items.forEach((item, i) => {
    if (item.block === undefined) return;
    all.add(item.block);
    if (i >= s.results.length) open.add(item.block);
  });
  return [...all].filter((b) => !open.has(b)).sort((a, b) => a - b);
}

export function planItems(blocks, done, { dueRefs, pick }) {
  const items = [];
  let next = 0;
  blocks.forEach((block, index) => {
    if (done.includes(index)) return;
    const refs = block.kind === "review" ? dueRefs.slice(next, (next += block.count)) : pick(block.topicId, block.count, block.kind);
    for (const ref of refs) items.push({ ref, block: index });
  });
  return items;
}

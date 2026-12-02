// Whether the promise finished (well or badly) within the time. Never throws.
export function settledWithin(promise, ms) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(resolve, ms, false);
  });
  const done = promise.then(() => true, () => true);
  return Promise.race([done, late]).finally(() => clearTimeout(timer));
}

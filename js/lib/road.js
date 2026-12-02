// The road over a question: one stop for each question of the session.

export const ROAD_WIDTH = 260;
const END = 10;

export function roadStops(count, current) {
  const step = count > 1 ? (ROAD_WIDTH - 2 * END) / (count - 1) : 0;
  const small = Math.min(5, step ? step * 0.38 : 5);
  const here = Math.min(8, step ? step * 0.6 : 8);
  const stops = Array.from({ length: count }, (_, i) => ({
    x: count > 1 ? END + i * step : ROAD_WIDTH / 2,
    r: i === current ? here : small,
    state: i < current ? "done" : i === current ? "here" : "next",
  }));
  return { stops, progress: stops[current]?.x ?? END };
}

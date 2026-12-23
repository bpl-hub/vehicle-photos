/**
 * Other screens go round by themselves: whole palace 25 s, then each orange/red room 10 s (most urgent first)
 * with a sight after every second room. Nothing urgent: three sights and a visit to a room.
 */
export const WIDE_MS = 25_000;
export const ROOM_MS = 10_000;

export interface TourStops {
  wide: () => void;
  open: (key: string) => void;
  hot: () => string[];
  /** Starts the next sight and says how long it takes (ms). */
  scenic: () => number;
  /** Looks into a room that has nothing urgent. */
  visit: () => void;
}

export function startTour(o: TourStops): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const wide = () => {
    o.wide();
    timer = setTimeout(() => {
      const hot = o.hot();
      if (hot.length) room(hot, 0);
      else sights(3, true);
    }, WIDE_MS);
  };
  const room = (left: string[], done: number) => {
    const still = left.filter((k) => o.hot().includes(k));
    if (!still.length) return sights(2, false);
    o.open(still[0]);
    const rest = still.slice(1);
    timer = setTimeout(() => {
      if (done % 2 && rest.some((k) => o.hot().includes(k))) timer = setTimeout(() => room(rest, done + 1), o.scenic());
      else room(rest, done + 1);
    }, ROOM_MS);
  };
  const sights = (n: number, visit: boolean) => {
    if (n) timer = setTimeout(() => sights(n - 1, visit), o.scenic());
    else if (visit) {
      o.visit();
      timer = setTimeout(wide, ROOM_MS);
    } else wide();
  };
  wide();
  return () => clearTimeout(timer);
}

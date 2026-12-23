/** Other screens go round by themselves: whole palace 25 s, then 10 s in each orange/red room (most urgent first). */
export const WIDE_MS = 25_000;
export const ROOM_MS = 10_000;

export function startTour(o: { wide: () => void; open: (key: string) => void; hot: () => string[] }): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const wide = () => {
    o.wide();
    timer = setTimeout(() => room(o.hot()), WIDE_MS);
  };
  const room = (left: string[]) => {
    const still = left.filter((k) => o.hot().includes(k));
    if (!still.length) return wide();
    o.open(still[0]);
    timer = setTimeout(() => room(still.slice(1)), ROOM_MS);
  };
  wide();
  return () => clearTimeout(timer);
}

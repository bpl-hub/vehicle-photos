import { Hono } from 'hono';
import type { AppBindings } from '../env';
import type { PalaceScreenView } from '../../shared/palace';
import { ApiError, clientIp, readJson } from '../util';
import { getRest, loginScreen, palaceBacklog, palaceLight, requireScreen } from '../services/palace';

/** Other screens (/palace): a view-only code, its own cookie, totals only. Not a user account. */
export const palace = new Hono<AppBindings>();

palace.post('/login', async (c) => {
  if (c.req.header('X-VP-Client') !== '1') throw new ApiError(403, 'csrf', 'Missing client header.');
  const { code } = await readJson<{ code: unknown }>(c);
  return c.json({ screen: await loginScreen(c, code, clientIp(c)) });
});

palace.get('/', async (c) => {
  const screen = await requireScreen(c);
  const [rest, light] = await Promise.all([getRest(c.env), palaceLight(c.env)]);
  return c.json({ screen, rest, light } satisfies PalaceScreenView);
});

palace.get('/backlog', async (c) => {
  await requireScreen(c);
  return c.json(await palaceBacklog(c.env));
});

// Einstieg: liefert die Seite aus (macht Cloudflare selbst), legt Inseln an und reicht Verbindungen weiter.
import { HOME, ISLAND } from '../src/protocol.js';
export { Island } from './island.js';

const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32 Zeichen, ohne die leicht verwechselbaren
/** Nicht zu erraten: 60 Bit Zufall. Wer den Link hat, darf auf die Insel. */
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => LETTERS[b & 31]).join('');
const say = (status, error, headers) => Response.json({ error }, { status, headers });

export default {
  async fetch(request, env) {
    const url = new URL(request.url), [, api, what, id] = url.pathname.split('/');
    if (api !== 'api' || what !== 'insel') return say(404, 'Gibt es nicht');
    const origin = request.headers.get('Origin');
    if (origin !== url.origin && origin !== HOME) return say(403, 'Nur von der eigenen Seite aus'); // fremde Seiten sollen niemanden heimlich verbinden
    const { success } = await env.LIMIT.limit({ key: `${id ? 'rein' : 'neu'}:${request.headers.get('CF-Connecting-IP') ?? ''}` });
    if (!success) return say(429, 'Zu viele Versuche, bitte kurz warten', { 'Access-Control-Allow-Origin': origin });

    if (!id) {
      if (request.method !== 'POST') return say(405, 'Nur POST');
      const seed = Number(new URLSearchParams(url.search).get('seed'));
      if (!Number.isInteger(seed) || seed < 1 || seed > 999999) return say(400, 'Ungültige Insel');
      const name = newId();
      await env.ISLANDS.getByName(name).create(seed);
      return Response.json({ id: name }, { headers: { 'Access-Control-Allow-Origin': origin } });
    }
    if (!ISLAND.test(id)) return say(404, 'Gibt es nicht');
    if (request.headers.get('Upgrade') !== 'websocket') return say(426, 'Hier geht es nur per WebSocket');
    return env.ISLANDS.getByName(id).fetch(request);
  },
};

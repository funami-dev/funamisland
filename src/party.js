// Dialog zum Einladen: Link, wer da ist, und was schiefging.
import { MAX_PLAYERS } from './protocol.js';

const ENDS = {
  unknown: ['Diese Insel gibt es nicht', 'Der Link ist unvollständig oder vertippt. Lass ihn dir am besten noch einmal schicken.'],
  full: ['Die Insel ist voll', `Es sind schon ${MAX_PLAYERS} Leute hier. Sobald jemand geht, kannst du es noch einmal versuchen.`],
  replaced: ['Woanders weitergespielt', 'Diese Figur ist mit einer anderen Verbindung unterwegs.'],
  refused: ['Verbindung beendet', 'Der Server hat etwas Unerwartetes empfangen. Lade die Seite neu, dann geht es weiter.'],
};

/** share() legt die gemeinsame Insel an und darf scheitern. */
export function party(dialog, { share }) {
  const $ = (name) => dialog.querySelector(`[data-${name}]`), link = $('link'), copy = $('copy');
  const show = (part) => { for (const p of ['invite', 'here', 'over']) $(p).hidden = p !== part; if (!dialog.open) dialog.showModal(); };
  const title = (text) => { dialog.querySelector('h1').textContent = text; };
  let over = false;

  $('share').onclick = async () => {
    $('share').disabled = true; $('error').textContent = '';
    try { await share(); } catch (e) { $('error').textContent = e.message; }
    $('share').disabled = false;
  };
  copy.onclick = async () => {
    link.select();
    try { await navigator.clipboard.writeText(link.value); } catch { document.execCommand('copy'); }
    copy.textContent = 'Kopiert';
    setTimeout(() => { copy.textContent = 'Kopieren'; }, 1800);
  };
  $('leave').onclick = $('solo').onclick = () => location.assign(location.pathname);
  $('again').onclick = () => location.reload();
  dialog.addEventListener('cancel', (e) => { if (over) e.preventDefault(); }); // ohne Verbindung gibt es nichts, wohin man zurückkönnte

  return {
    invite() { title('Zusammen spielen'); $('error').textContent = ''; show('invite'); },
    here() { title('Gemeinsame Insel'); link.value = location.href; show('here'); },
    names(names) {
      $('count').textContent = `Auf der Insel: ${names.length} von ${MAX_PLAYERS}`;
      $('names').replaceChildren(...names.map((n, i) => Object.assign(document.createElement('li'), { textContent: (n || 'Ohne Namen') + (i ? '' : ' (du)') })));
    },
    end(reason) { over = true; title(ENDS[reason][0]); $('why').textContent = ENDS[reason][1]; show('over'); },
  };
}

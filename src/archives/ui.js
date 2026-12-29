import { ZONES, DAWN } from './data.js';

const $ = (id) => document.getElementById(id);

/** Build the card, prompt, counter and dawn panel. All text goes in via textContent. */
export function createHuntUI() {
  const counter = $('counter');
  const prompt = $('prompt');
  const card = $('card');
  const dawn = $('dawn');

  function fillDawn() {
    $('dawn-title').textContent = DAWN.title;
    $('dawn-thesis').textContent = DAWN.thesis;
    $('dawn-today').textContent = DAWN.today;
    $('dawn-points').replaceChildren(...DAWN.points.flatMap(([term, text]) => {
      const dt = document.createElement('dt'); dt.textContent = term;
      const dd = document.createElement('dd'); dd.textContent = text;
      return [dt, dd];
    }));
    $('dawn-sources').replaceChildren(...DAWN.sources.map((s) => {
      const li = document.createElement('li'); li.textContent = s; return li;
    }));
  }
  fillDawn();

  return {
    get cardOpen() { return !card.hidden; },
    get dawnOpen() { return !dawn.hidden; },
    showCounter() { counter.hidden = false; },
    progress(found, total) {
      $('counter-found').textContent = String(found);
      $('counter-total').textContent = String(total);
      counter.classList.remove('bump');
      void counter.offsetWidth; // restart the animation
      if (found > 0) counter.classList.add('bump');
    },
    near(archive) {
      prompt.hidden = !archive;
      if (archive) $('prompt-title').textContent = archive.found ? `${archive.title} (read)` : '';
    },
    openCard(archive, image) {
      const zone = ZONES.find((z) => z.id === archive.zone);
      $('card-image').src = image;
      $('card-image').alt = `${archive.kind}: ${archive.title}`;
      $('card-zone').textContent = zone ? `${zone.time} · ${zone.name}` : '';
      $('card-lens').textContent = archive.lens;
      $('card-title').textContent = archive.title;
      $('card-date').textContent = archive.date;
      $('card-body').replaceChildren(...archive.body.map((text) => {
        const p = document.createElement('p'); p.textContent = text; return p;
      }));
      $('card-quote').hidden = !archive.quote;
      $('card-quote-text').textContent = archive.quote?.text ?? '';
      $('card-quote-who').textContent = archive.quote ? `— ${archive.quote.who}` : '';
      $('card-source').textContent = archive.source;
      prompt.hidden = true;
      card.hidden = false;
      $('card-close').focus();
    },
    closeCard() { card.hidden = true; },
    openDawn() { dawn.hidden = false; $('dawn-close').focus(); },
    closeDawn() { dawn.hidden = true; },
  };
}

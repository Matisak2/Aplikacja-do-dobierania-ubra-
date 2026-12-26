/* Most Szafa ↔ Sprzedaż. Wczytywany od startu, bo przycisk „🏷️ Sprzedaj” jest w karcie ubrania w Szafie.
   W items (Szafa) dopisujemy tylko nowe, opcjonalne pola:
     forSale (true, gdy ubranie jest w Sprzedaży: znaczek i brak w propozycjach), saleId (id w dom_sales),
     soldHidden (true: sprzedane albo oddane i ukryte w Szafie; można przywrócić).
   Niczego w Szafie nie kasujemy: historia noszenia zostaje.
   start.js wczytuje ten plik dopiero po stuknięciu „Sprzedaj”; dom-sprzedaz.js wczytuje go razem z pokojem Dom. */
import {esc, on, live, one, add, patch, getDb, toast, closeSheet, sheet, success, ask, blob, pickFiles, me} from './wspolne.js';

const CONDS = [['nowy', 'Nowy z metką'], ['jaknowy', 'Jak nowy'], ['dobry', 'Dobry'], ['slady', 'Widoczne ślady'], ['naprawa', 'Do naprawy']];
export const szafaSet = async (id, data) => { const db = await getDb(); if (!db) throw {code: 'nodb'}; await db.doc('items/' + id).update(data); };
const loaded = path => new Promise(res => { const off = on(path, st => { if (st.loaded) { queueMicrotask(() => off()); res(); } }); setTimeout(res, 6000); });
const saleFor = id => live('dom_sales').find(s => s.fromItem === id || (s.itemIds || []).some(x => one('dom_items', x)?.fromItem === id));

/* „🏷️ Sprzedaj” (albo „🎁 Oddaj”) z karty ubrania; give = do oddania */
export async function sellFromSzafa(id, {give = false, after} = {}) {
  await Promise.all(['items', 'dom_sales', 'dom_items'].map(loaded));
  const ex = saleFor(id);
  if (ex) { window.domGo?.('dom'); setTimeout(async () => { window.domOpen?.('sprzedaz'); (await import('./dom-sprzedaz.js')).saleSheet(ex.id); }, 300); return; }
  const it = one('items', id); if (!it) { toast('Nie widzę tego ubrania. Spróbuj za chwilę.', {bad: true}); return; }
  const L = {...(it.label || {})};
  const body = () => `
    <div class="dom-card" style="flex-direction:row;align-items:center">${it.assetId ? `<img src="${blob(it.thumbId || it.assetId)}" alt="" style="width:64px;height:84px;object-fit:contain;border-radius:10px;background:#f8fafc">` : ''}
      <div style="flex:1;min-width:0"><b>${esc(it.name || 'Ubranie')}</b><div class="dom-mini">${esc([L.brand, L.size && 'rozm. ' + L.size, L.model, L.materials].filter(Boolean).join(' · ') || 'brak danych z metki')}</div>${it.price ? `<div class="dom-mini">Cena zakupu: ${esc(String(it.price).replace('.', ','))} zł</div>` : ''}</div></div>
    ${!give && !L.brand && !L.size ? `<div class="dom-card warn"><b>Brak metki</b><span class="dom-mini">Marka i rozmiar bardzo pomagają sprzedać. Zrób zdjęcie metki, AI Szafy je odczyta.</span>${typeof window.domReadLabel === 'function' ? '<button type="button" class="dom-btn sm" data-tag>📷 Zdjęcie metki</button>' : ''}</div>` : ''}
    <label class="dom-fld"><span>Stan</span><select data-f="condition"><option value="">— wybierz —</option>${CONDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
    <label class="dom-fld"><span>Wady (uczciwie; puste = bez wad)</span><textarea data-f="flaws" rows="2" placeholder="np. mała plama na rękawie"></textarea></label>
    <p class="dom-mini" style="margin:0">${give ? 'Ubranie trafi do Sprzedaży jako „do oddania”.' : 'Ubranie zostaje w Szafie ze znaczkiem „na sprzedaż” i nie będzie w propozycjach strojów.'} Zdjęcie nie jest wgrywane drugi raz.</p>`;
  const el = sheet({title: give ? '🎁 Oddaj' : '🏷️ Sprzedaj', body: `<div data-b style="display:flex;flex-direction:column;gap:12px">${body()}</div>`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>${give ? 'Dodaj do oddania' : 'Dodaj do sprzedaży'}</button>`});
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-tag]')) {
      const [f] = await pickFiles({camera: true}); if (!f) return;
      const keep = [el.querySelector('[data-f=condition]').value, el.querySelector('[data-f=flaws]').value];
      try { toast('AI czyta metkę…'); const r = await window.domReadLabel(id, f, m => toast(m)); Object.assign(L, r.label || {}); toast(r.readable ? 'Metka odczytana. Sprawdź dane w karcie rzeczy.' : 'Metka zapisana, ale nieczytelna. Uzupełnisz ręcznie.'); }
      catch { toast('Nie udało się odczytać metki.', {bad: true}); }
      el.querySelector('[data-b]').innerHTML = body(); el.querySelector('[data-f=condition]').value = keep[0]; el.querySelector('[data-f=flaws]').value = keep[1];
      return;
    }
    if (!e.target.closest('[data-ok]')) return;
    const cond = el.querySelector('[data-f=condition]').value, flaws = el.querySelector('[data-f=flaws]').value.trim();
    if (!cond) { toast('Wybierz stan.', {bad: true}); return; }
    e.target.closest('[data-ok]').disabled = true;
    try {
      const photos = it.assetId ? [{assetId: it.assetId, thumbId: it.thumbId || it.assetId}] : [];
      const itemId = await add('dom_items', {name: it.name || 'Ubranie', photos, kind: it.slot === 'shoes' ? 'buty' : 'ubranie', brand: L.brand || '', size: L.size || '', model: L.model || '', materials: L.materials || '',
        colors: it.colors || [], pattern: it.pattern || null, owner: it.owner || me() || null, condition: cond, flaws, buyPrice: it.price ? Math.round(it.price * 100) : null, boxId: null, fromItem: id});
      const saleId = await add('dom_sales', {itemIds: [itemId], stage: give ? 'pomysl' : photos.length ? 'gotowe' : 'zdjecia', portal: 'vinted', likes: 0, priceHistory: [], shots: {}, taxKind: 'private', source: 'szafa', fromItem: id, ...(give ? {giveAway: true} : {})});
      await szafaSet(id, {forSale: true, saleId});
      closeSheet();
      toast(`${it.name || 'Ubranie'}: ${give ? 'do oddania' : 'w Sprzedaży'}`, {undo: async () => { await patch('dom_sales', saleId, {deleted: true}); await patch('dom_items', itemId, {deleted: true}); await szafaSet(id, {forSale: false, saleId: null}); }});
      after?.(saleId);
    } catch { e.target.closest('[data-ok]').disabled = false; toast('Nie udało się dodać.', {bad: true}); }
  });
}

/* po sprzedaży albo oddaniu: zapytaj, czy ukryć ubranie w Szafie; nigdy nie kasuj */
async function afterSold(s) {
  const ids = [...new Set([s?.fromItem, ...(s?.itemIds || []).map(x => one('dom_items', x)?.fromItem)].filter(Boolean))].filter(id => one('items', id));
  if (!ids.length) return;
  const names = ids.map(id => one('items', id).name || 'ubranie').join(', ');
  const yes = await ask('Ukryć w Szafie?', `${names}: ${s.stage === 'oddane' ? 'oddane' : 'sprzedane'}. Ukryć w Szafie? Historia noszenia zostaje, a w Sprzedaży › Znajdź można je przywrócić.`, 'Ukryj', 'Zostaw');
  for (const id of ids) { try { await szafaSet(id, yes ? {soldHidden: true, forSale: false} : {forSale: false}); } catch {} }
  if (yes) success('Ukryte w Szafie');
}
export async function unhide(id) { try { await szafaSet(id, {soldHidden: false}); toast('Wróciło do Szafy.'); } catch { toast('Nie udało się.', {bad: true}); } }

/* sprzedaż usunięta, a ubranie wciąż ma znaczek → zdejmij znaczek (np. „Usuń z tablicy” w Sprzedaży) */
const fixing = new Set();
let salesReady = false;
function sync() {
  if (!salesReady) return;
  for (const it of live('items')) {
    if (!it.forSale || !it.saleId || fixing.has(it.id)) continue;
    const s = one('dom_sales', it.saleId);
    if (!s || s.deleted) { fixing.add(it.id); szafaSet(it.id, {forSale: false, saleId: null}).catch(() => {}).finally(() => fixing.delete(it.id)); }
  }
}
on('dom_sales', s => { if (s.loaded && !s.err && !s.slow) { salesReady = true; setTimeout(sync, 1200); } });
on('items', () => setTimeout(sync, 1200));

window.domAfterSold = afterSold;

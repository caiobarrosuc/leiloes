// Extrator genérico de lotes de leilão.
// Corre DENTRO da página (no navegador). Procura "cartões" repetidos que tenham
// um link e um valor em R$ ou uma data, e tira deles título, valores, datas, local, foto.
// Opcional: opts.card = seletor CSS dos cartões, para sites onde a deteção automática falha.
function extrairLotes(opts) {
  opts = opts || {};
  const RE_PRECO = /R\$\s?\d/;
  const RE_DATA = /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/;
  const txt = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();

  function assinatura(el) {
    const cls = [...el.classList].filter(c => !/active|selected|hover|show|odd|even|first|last|\d{2,}/i.test(c)).sort().join('.');
    return el.tagName + '|' + cls;
  }
  function temLink(el) {
    if (el.tagName === 'A' && el.getAttribute('href')) return true;
    return !!el.querySelector('a[href]');
  }

  let cartoes = [];
  if (opts.card) {
    cartoes = [...document.querySelectorAll(opts.card)];
  } else {
    const cand = new Set();
    for (const pai of document.querySelectorAll('body *')) {
      const filhos = pai.children;
      if (filhos.length < 2) continue;
      const grupos = {};
      for (const f of filhos) (grupos[assinatura(f)] = grupos[assinatura(f)] || []).push(f);
      for (const g of Object.values(grupos)) {
        if (g.length < 2) continue;
        const bons = g.filter(f => {
          const t = txt(f);
          return t.length > 15 && t.length < 3000 && (RE_PRECO.test(t) || RE_DATA.test(t)) && temLink(f);
        });
        if (bons.length >= 2 && bons.length >= g.length * 0.5) bons.forEach(b => cand.add(b));
      }
    }
    let lista = [...cand];
    // tirar contentores (que têm 2+ candidatos dentro) e depois partes (dentro de outro candidato)
    lista = lista.filter(a => lista.filter(b => b !== a && a.contains(b)).length < 2);
    lista = lista.filter(a => !lista.some(b => b !== a && b.contains(a)));
    cartoes = lista;
  }

  const MAU_LINK = /^(#|javascript:|mailto:|tel:)|whatsapp|wa\.me|facebook|instagram|twitter|\.pdf(\?|$)/i;
  const lotes = [];
  for (const c of cartoes) {
    const t = txt(c);
    // link: o mais repetido dentro do cartão
    const links = (c.tagName === 'A' ? [c] : []).concat([...c.querySelectorAll('a[href]')])
      .map(a => a.href).filter(h => h && !MAU_LINK.test(h));
    if (!links.length) continue;
    const cont = {};
    links.forEach(h => cont[h] = (cont[h] || 0) + 1);
    const link = Object.keys(cont).sort((a, b) => cont[b] - cont[a])[0];

    // título
    let titulo = '';
    const h = c.querySelector('h1,h2,h3,h4,h5,h6,[class*="titulo" i],[class*="title" i],[class*="nome" i],[class*="descricao" i]');
    if (h) titulo = txt(h);
    if (!titulo || titulo.length < 4) {
      const a = [...c.querySelectorAll('a[href]')].map(txt).sort((x, y) => y.length - x.length)[0];
      titulo = a || t;
    }
    titulo = titulo.slice(0, 200);

    // valores em R$
    const valores = [...t.matchAll(/R\$\s?([\d.]+(?:,\d{2})?)/g)]
      .map(m => parseFloat(m[1].replace(/\./g, '').replace(',', '.'))).filter(v => v > 0);

    // datas
    const datas = [...t.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\D{1,6}(\d{1,2})[:h](\d{2}))?/g)].map(m => {
      let ano = +m[3]; if (ano < 100) ano += 2000;
      const d = `${ano}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
      return m[4] ? `${d}T${String(m[4]).padStart(2, '0')}:${m[5]}` : d;
    }).filter(d => /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])/.test(d));

    // foto
    let foto = '';
    const img = c.querySelector('img');
    if (img) foto = img.currentSrc || img.src || img.getAttribute('data-src') || img.getAttribute('data-lazy') || '';
    if (!foto || foto.startsWith('data:')) {
      const bg = c.querySelector('[style*="background"]');
      const m = bg && bg.getAttribute('style').match(/url\(["']?([^"')]+)/);
      if (m) foto = new URL(m[1], location.href).href;
    }
    if (foto.startsWith('data:')) foto = '';

    lotes.push({ titulo, link, valores, datas, foto, texto: t.slice(0, 800) });
  }
  return lotes;
}
if (typeof module !== 'undefined') module.exports = { extrairLotes };

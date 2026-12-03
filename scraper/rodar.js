// Lê todos os sites de sites.json, extrai os lotes e grava data/leiloes.json + data/estado.json
// Uso: node scraper/rodar.js
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const { organizar } = require('./organizar');

const RAIZ = path.join(__dirname, '..');
const EXTRATOR = path.join(__dirname, 'extrator.js');
const SAIDA = path.join(RAIZ, 'data', 'leiloes.json');
const ESTADO = path.join(RAIZ, 'data', 'estado.json');
const SIMULTANEOS = 3;
const MAX_LOTES_POR_SITE = 600;

function lerJSON(f, padrao) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return padrao; } }

// "https://x.com/lista?pag={pag}" com paginas: 5 -> 5 links
function linksDoSite(s) {
  const base = Array.isArray(s.url) ? s.url : [s.url];
  const out = [];
  for (const u of base) {
    if (u.includes('{pag}')) for (let p = 1; p <= (s.paginas || 3); p++) out.push(u.replace('{pag}', p));
    else out.push(u);
  }
  return out;
}

async function lerPagina(ctx, url, s) {
  const page = await ctx.newPage();
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const status = resp ? resp.status() : 0;
    await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
    const titulo = await page.title().catch(() => '');
    if (status === 403 || /just a moment|attention required|cloudflare/i.test(titulo)) {
      throw new Error('O site bloqueou a leitura automática (proteção anti-robô)');
    }
    // descer a página (fotos/lotes que só carregam ao rolar) e carregar mais
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 2500);
      await page.waitForTimeout(700);
    }
    for (let i = 0; i < (s.maisCliques ?? 4); i++) {
      const botao = page.locator('button, a').filter({ hasText: /^\s*(carregar|ver|mostrar)\s+mais/i }).first();
      if (!(await botao.isVisible().catch(() => false))) break;
      await botao.click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(2000);
    }
    await page.addScriptTag({ path: EXTRATOR });
    return await page.evaluate((opts) => extrairLotes(opts), { card: s.card || null });
  } finally {
    await page.close().catch(() => {});
  }
}

async function lerSite(ctx, s) {
  const inicio = Date.now();
  const brutos = [];
  const erros = [];
  for (const url of linksDoSite(s)) {
    try {
      const r = await lerPagina(ctx, url, s);
      brutos.push(...r);
      if (!r.length && url.includes('pag=')) break; // acabou a paginação
    } catch (e) {
      const m = e.message.split('\n')[0];
      erros.push(/net::|ERR_|Timeout/i.test(m) ? 'O site não abriu (fora do ar, lento ou endereço errado)' : m);
    }
    if (brutos.length >= MAX_LOTES_POR_SITE) break;
  }
  const lotes = organizar(brutos, s);
  return { lotes, erro: lotes.length ? null : (erros[0] || 'Nenhum lote encontrado nesta página'), segundos: Math.round((Date.now() - inicio) / 1000) };
}

(async () => {
  const sites = lerJSON(process.env.SITES_FILE || path.join(RAIZ, 'sites.json'), []).filter(s => s.ativo !== false && s.url);
  const anterior = lerJSON(SAIDA, { lotes: [] });
  const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
  const ctx = await browser.newContext({
    locale: 'pt-BR',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    viewport: { width: 1366, height: 900 },
  });

  const todos = [];
  const estado = [];
  const fila = [...sites];
  async function trabalhador() {
    while (fila.length) {
      const s = fila.shift();
      process.stdout.write(`→ ${s.nome}... `);
      let r;
      try { r = await lerSite(ctx, s); } catch (e) { r = { lotes: [], erro: e.message, segundos: 0 }; }
      let lotes = r.lotes;
      let obs = null;
      if (!lotes.length) {
        // se falhou agora, mantém os lotes da última leitura que ainda não passaram
        const hoje = new Date().toISOString().slice(0, 10);
        lotes = anterior.lotes.filter(l => l.site === s.nome && (!l.data || l.data.slice(0, 10) >= hoje));
        if (lotes.length) obs = 'mostrando lotes da leitura anterior';
      }
      console.log(`${r.lotes.length} lotes${r.erro ? ' — ' + r.erro : ''}`);
      todos.push(...lotes);
      estado.push({ nome: s.nome, url: linksDoSite(s)[0], lotes: r.lotes.length, erro: r.erro, obs, segundos: r.segundos });
    }
  }
  await Promise.all(Array.from({ length: SIMULTANEOS }, trabalhador));
  await browser.close();

  // sem repetidos (o mesmo link em dois sites/páginas)
  const vistos = new Set();
  const unicos = todos.filter(l => !vistos.has(l.link) && vistos.add(l.link));

  const agora = new Date().toISOString();
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, JSON.stringify({ atualizado: agora, total: unicos.length, lotes: unicos }));
  fs.writeFileSync(ESTADO, JSON.stringify({ atualizado: agora, sites: estado }, null, 1));
  console.log(`\nTotal: ${unicos.length} lotes de ${sites.length} sites.`);
})();

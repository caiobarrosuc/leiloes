// Transforma os lotes "brutos" do extrator em lotes organizados:
// título limpo, valor, avaliação, desconto, data do leilão, cidade/UF, categoria, tipo, modalidade.
const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const ESTADOS = {
  'ACRE':'AC','ALAGOAS':'AL','AMAPA':'AP','AMAZONAS':'AM','BAHIA':'BA','CEARA':'CE','DISTRITO FEDERAL':'DF','ESPIRITO SANTO':'ES',
  'GOIAS':'GO','MARANHAO':'MA','MATO GROSSO DO SUL':'MS','MATO GROSSO':'MT','MINAS GERAIS':'MG','PARA':'PA','PARAIBA':'PB','PARANA':'PR',
  'PERNAMBUCO':'PE','PIAUI':'PI','RIO DE JANEIRO':'RJ','RIO GRANDE DO NORTE':'RN','RIO GRANDE DO SUL':'RS','RONDONIA':'RO','RORAIMA':'RR',
  'SANTA CATARINA':'SC','SAO PAULO':'SP','SERGIPE':'SE','TOCANTINS':'TO'
};
const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

// ordem importa: o primeiro que bater ganha
const TIPOS = [
  ['Veículos', 'Moto', /\b(moto|motocicleta|motoneta|scooter|honda cg|yamaha|biz)\b/],
  ['Veículos', 'Caminhão/Ônibus', /\b(caminhao|caminhoes|onibus|carreta|reboque|semirreboque|cavalo mecanico|micro-?onibus)\b/],
  ['Veículos', 'Carro', /\b(carro|automovel|veiculo|veiculos|sedan|hatch|pick-?up|caminhonete|utilitario|suv|sucata|sucatas|fiat|volkswagen|vw|chevrolet|gm|ford|toyota|hyundai|renault|nissan|jeep|peugeot|citroen)\b/],
  ['Imóveis', 'Apartamento', /\b(apartamento|apto\.?|apart|cobertura|flat|kitnet|studio|duplex)\b/],
  ['Imóveis', 'Casa', /\b(casa|casas|sobrado|residencia|residencial)\b/],
  ['Imóveis', 'Rural', /\b(fazenda|sitio|chacara|rural|gleba|hectares?|ha\b)/],
  ['Imóveis', 'Comercial', /\b(sala comercial|salas|loja|galpao|predio|comercial|industrial|hotel|posto|armazem|edificio)\b/],
  ['Imóveis', 'Terreno', /\b(terreno|terrenos|lote urbano|lote de terreno|area de terra|area)\b/],
  ['Imóveis', 'Imóvel (outro)', /\b(imovel|imoveis|vaga de garagem|box|matricula|cri)\b/],
  ['Outros', 'Máquinas/Equipamentos', /\b(maquina|maquinas|trator|retroescavadeira|escavadeira|empilhadeira|equipamento|equipamentos|gerador|compressor)\b/],
  ['Outros', 'Diversos', /\b(moveis|eletrodomesticos|sucata de|lote c\/|mercadorias|bens diversos|informatica|cadeiras|mesas)\b/],
];

function limparLink(h) {
  try {
    const u = new URL(h);
    [...u.searchParams.keys()].filter(k => /^utm_|^fbclid|^gclid/.test(k)).forEach(k => u.searchParams.delete(k));
    return u.toString();
  } catch { return h; }
}

const RUIDO = [
  /R\$\s?[\d.]+(?:,\d{2})?/g, /\b\d{1,3}\s?%\s*(abaixo[^\d]{0,15}\d[ªº]\s*pra[çc]a|abaixo|de desconto|off)?/gi,
  /\b\d{1,2}\/\d{1,2}\/\d{2,4}(\s*(às|as|-)?\s*\d{1,2}[:h]\d{2})?/gi, /\b\d{1,2}:\d{2}\b/g,
  /prevnext|aberto para lances|encerrado|em breve|ver detalhes|dar lance|saiba mais/gi,
  /data de encerramento:?|encerra em:?|\d[ºªo]\s*(leil[ãa]o|pra[çc]a|ciclo|encerramento):?/gi,
  /\b\d+\s*lotes?\b/gi, /\b(lance( inicial| atual| m[íi]nimo)?|ver lote|ver mais|ver detalhes)\s*:?/gi, /(\b\d{1,6}\b\s+){3,}/g, /valor (inicial|da avalia[çc][ãa]o|m[íi]nimo):?/gi,
];
function limparTexto(s) {
  let t = s || '';
  for (const r of RUIDO) t = t.replace(r, ' ');
  return t.replace(/^[\s\d|·•:,.-]+(?=\S)/, '').replace(/\s+/g, ' ').trim();
}
function limparTitulo(titulo, texto) {
  let t = limparTexto(titulo);
  if (t.length < 20) {
    const resto = limparTexto(texto);
    t = !t || semAcento(resto).toLowerCase().includes(semAcento(t).toLowerCase().slice(0, 8)) ? resto : (t + ' ' + resto).trim();
  }
  return t.length > 140 ? t.slice(0, 137).replace(/\s\S*$/, '') + '…' : t;
}

function valores(texto) {
  const lances = [], avaliacoes = [];
  const re = /R\$\s?([\d.]+(?:,\d{2})?)/g;
  let m;
  while ((m = re.exec(texto))) {
    const v = parseFloat(m[1].replace(/\./g, '').replace(',', '.'));
    if (!(v > 0)) continue;
    const antes = semAcento(texto.slice(Math.max(0, m.index - 35), m.index)).toLowerCase();
    if (/avalia|mercado|de r\$|antes/.test(antes)) avaliacoes.push(v); else lances.push(v);
  }
  let valor = lances.length ? Math.min(...lances) : null;
  let avaliacao = avaliacoes.length ? Math.max(...avaliacoes) : null;
  // padrão "R$ 344.149 R$ 540.000 36%": dois valores e um % — o maior é a avaliação
  if (!avaliacao && lances.length >= 2 && /\d{1,2}\s?%/.test(texto)) avaliacao = Math.max(...lances);
  if (avaliacao && valor && avaliacao <= valor) avaliacao = null;
  const desconto = avaliacao && valor ? Math.round((1 - valor / avaliacao) * 100) : null;
  return { valor, avaliacao, desconto };
}

function escolherData(datas) {
  const hoje = new Date().toISOString().slice(0, 10);
  const ord = [...new Set(datas)].sort();
  const futuras = ord.filter(d => d.slice(0, 10) >= hoje);
  return { data: futuras[0] || ord[ord.length - 1] || null, datas: ord };
}

function local(texto, regiaoSite) {
  const T = semAcento(texto);
  // "Salvador/BA", "Salvador - BA", "Salvador, BA", "Salvador / BA"
  const re = new RegExp(`([A-Za-zÀ-ú' .]{3,40}?)\\s*(?:/|-|,|–)\\s*(${UFS.join('|')})\\b`, 'g');
  let m;
  while ((m = re.exec(texto))) {
    let cidade = m[1].replace(/.*\b(em|no|na|lote|cep:?)\s+/i, '').replace(PALAVRAS_TIPO, ' ').replace(/^[\s\d.-]+/, '').replace(/\s+/g, ' ').trim();
    if (cidade.split(' ').length > 4) cidade = cidade.split(' ').slice(-3).join(' ');
    cidade = cidade.replace(/^(de|da|do|dos|das)\s+/i, '');
    if (cidade.length >= 3) return { cidade: titulo(cidade), uf: m[2] };
  }
  // "LAURO DE FREITAS - BAHIA"
  const up = T.toUpperCase();
  for (const [nome, uf] of Object.entries(ESTADOS)) {
    if (nome === 'PARA') continue;
    const r = new RegExp(`([A-Z' ]{3,30})\\s*[-,/]\\s*${nome}\\b`);
    const mm = up.match(r);
    if (mm) return { cidade: titulo(mm[1].trim()), uf };
  }
  for (const [nome, uf] of Object.entries(ESTADOS)) {
    // "PARA" sem acento é a palavra "para" (ex.: "aberto para lances"), não o estado
    if (nome === 'PARA' ? /(^|[^\p{L}])PARÁ(?!\p{L})/u.test(texto.toUpperCase()) : new RegExp(`\\b${nome}\\b`).test(up)) return { cidade: null, uf };
  }
  return { cidade: null, uf: regiaoSite && regiaoSite.length === 2 ? regiaoSite : null };
}
const PALAVRAS_TIPO = /(?<!\p{L})(apartamento|apto|casa|terreno|lote|im[óo]vel|sala|loja|galp[ãa]o|pr[ée]dio|fazenda|s[íi]tio|ch[áa]cara|[áa]rea|rural|comercial|residencial|caixa|leil[ãa]o|desocupado|ocupado)(?!\p{L})/giu;
function titulo(s) {
  return s.toLowerCase().replace(/(^|\s)(\S)/g, (a, b, c) => b + c.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, w => w.toLowerCase());
}

function classificar(texto) {
  const t = ' ' + semAcento(texto).toLowerCase() + ' ';
  for (const [categoria, tipo, re] of TIPOS) if (re.test(t)) return { categoria, tipo };
  return { categoria: 'Outros', tipo: 'Diversos' };
}

function modalidade(texto) {
  const t = semAcento(texto).toLowerCase();
  if (/extrajudicial|alienacao fiduciaria/.test(t)) return 'Extrajudicial';
  if (/judicial|vara |processo|penhora|tjba|trt|justica/.test(t)) return 'Judicial';
  if (/venda direta|venda online|compra direta/.test(t)) return 'Venda direta';
  return null;
}

// Praça (1º/2º leilão) e data de encerramento.
// Procura "1ª Praça: 25/11/2026", "2º Leilão 11/12/2026", "2º Ciclo: 03/12/2026", "1º Encerramento: ..."
function pracas(texto, datas) {
  const hoje = new Date().toISOString().slice(0, 10);
  const re = /\b([1-4])\s*[ºªo°]?\s*(?:pra[çc]a|leil[ãa]o|ciclo|encerramento|data)\b[^0-9]{0,25}(?:R\$\s?[\d.,]+[^0-9]{0,10})?(\d{1,2})\/(\d{1,2})\/(\d{2,4})/gi;
  const p = {};
  let m;
  while ((m = re.exec(texto))) {
    let ano = +m[4]; if (ano < 100) ano += 2000;
    const d = `${ano}-${m[3].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    if (!p[m[1]]) p[m[1]] = d;
  }
  const ns = Object.keys(p).map(Number).sort();
  const t = semAcento(texto).toLowerCase();
  let praca = null;
  if (ns.length) {
    const atual = ns.find(n => p[n] >= hoje);
    praca = atual || ns[ns.length - 1];
  } else if (/pra[cç]a unica|leilao unico|unica pra[cç]a/.test(t)) praca = 1;
  // encerramento = a última data do lote (fim da última praça / do leilão)
  const ord = [...new Set(datas)].sort();
  const encerramento = ord.length ? ord[ord.length - 1] : null;
  return { praca, pracas: ns.length > 1 ? ns.length : (praca ? 1 : null), encerramento };
}

function organizar(brutos, site) {
  const out = [];
  for (const b of brutos) {
    if (!b.link || !(b.valores.length || b.datas.length)) continue;
    const texto = b.texto || '';
    const quando = escolherData(b.datas);
    const ontem = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    if (quando.data && quando.data.slice(0, 10) < ontem) continue; // leilão já passou
    const tit = limparTitulo(b.titulo, texto);
    const { categoria, tipo } = classificar(tit + ' ' + texto);
    out.push({
      site: site.nome,
      titulo: tit,
      link: limparLink(b.link),
      foto: b.foto || null,
      ...valores(texto),
      ...quando,
      ...pracas(texto, b.datas),
      ...local(tit + ' ' + texto, site.regiao),
      categoria, tipo,
      modalidade: modalidade(texto),
      texto: texto.slice(0, 400),
    });
  }
  return out;
}

module.exports = { organizar, classificar, local, valores };

/** Coleta completa antes de qualquer escrita. Uso: node scraper-lojas-dezembro.js bean|garrincha|colecionismo|museu [--dry-run] */
import { pathToFileURL } from 'node:url'
import * as cheerio from 'cheerio'
import { chromium } from 'playwright'
import { abrirChromium } from './scraper-playwright-utils.js'
import { criarSupabase, carregarClubesMap, identificarClube, extrairAno, sleep } from './scraper-utils.js'
import { sincronizarCatalogo } from './scraper-lojas-core.js'

export const LOJAS = {
  museu: { nome: 'Museu da Bola', url: 'https://omuseudabola.com.br', plataforma: 'shopify', incluirCamisetas: true },
  bean: { nome: 'Bean Camisas', url: 'https://beancamisas.com.br' },
  garrincha: { nome: 'Garrincha Shirts', url: 'https://www.garrinchashirts.com', plataforma: 'shopify' },
  colecionismo: { nome: 'Colecionismo FC', url: 'https://www.colecionismofc.com.br' },
}
export async function buscar(url, { requisitar = fetch, esperar = sleep } = {}) {
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    let pausa = 2000 * tentativa
    try {
      const r = await requisitar(url, { signal: AbortSignal.timeout(30000) })
      if (r.status === 429) {
        const valor = r.headers.get('retry-after')?.trim() || ''
        const solicitado = /^\d+$/.test(valor) ? Number(valor) * 1000 : Date.parse(valor) - Date.now()
        pausa = Math.max(60000 * tentativa, solicitado || 0)
        await r.body?.cancel()
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const charset = /charset=([^;]+)/i.exec(r.headers.get('content-type') || '')?.[1] || 'utf-8'
      return new TextDecoder(charset).decode(await r.arrayBuffer())
    } catch (e) {
      if (tentativa === 3 || pausa > 300000) throw new Error(`${url}: ${e.message}`)
      console.warn(`${url}: ${e.message}. Nova tentativa em ${Math.ceil(pausa / 1000)}s`)
      await esperar(pausa)
    }
  }
}
function linkSeguro(href, base) {
  const u = new URL(href, base)
  if (u.origin !== base) throw new Error('Link fora da loja')
  u.search = ''; u.hash = ''
  return u.href
}
function validar(p) {
  if (!p.titulo || !p.link_original || (p.imagem_url !== null && !/^https?:/.test(p.imagem_url || '')) || !Number.isFinite(p.preco) || p.preco <= 0) throw new Error(`Produto inválido: ${p.titulo}`)
  return p
}
export function extrairShopify(raw, loja = LOJAS.garrincha) {
  const { products } = JSON.parse(raw)
  if (!Array.isArray(products)) throw new Error('Catálogo Shopify inválido')
  const produtos = []
  for (const p of products) {
    const camisa = loja.incluirCamisetas ? /\b(camisas?|camisetas?)\b/i : /\bcamisas?\b/i
    if (!camisa.test(p.title) || /\b(basquete|nba)\b/i.test(p.title)) continue
    if (!Array.isArray(p.variants) || p.variants.some(v => typeof v.available !== 'boolean')) throw new Error('Estoque Shopify inválido')
    const disponiveis = p.variants.filter(v => v.available)
    if (!disponiveis.length) continue
    produtos.push(validar({ titulo: p.title, preco: Math.min(...disponiveis.map(v => Number(v.price))), imagem_url: p.images?.[0]?.src, link_original: `${loja.url}/products/${p.handle}` }))
  }
  return { ids: products.map(p => p.id), produtos }
}
export function extrairWbuy(html) {
  const $ = cheerio.load(html)
  const total = Number($('body').text().match(/(\d+) produtos encontrados/)?.[1])
  if (!Number.isInteger(total) || total <= 0) throw new Error('Total Wbuy ausente')
  const produtos = [], ids = []
  $('.item[data-id]').each((_, el) => {
    const card = $(el), titulo = card.find('h3.produto').text().trim()
    if (!titulo) return
    ids.push(card.attr('data-id'))
    const estoque = card.find('h3.produto').attr('data-canbuy')
    if (!['0', '1'].includes(estoque)) throw new Error('Estoque Wbuy ausente')
    if (estoque !== '1') return
    if (!/\bcamisa\b/i.test(titulo) || /\b(basquete|nba)\b/i.test(titulo)) return
    const preco = Number(card.find('.valor_final').text().replace(/[^\d,]/g, '').replace(',', '.'))
    produtos.push(validar({ titulo, preco, imagem_url: card.find('img').first().attr('src'), link_original: linkSeguro(card.find('a[href]').first().attr('href'), LOJAS.colecionismo.url) }))
  })
  const next = $('a[href]').filter((_, el) => /Próxima página/.test($(el).text())).first().attr('href')
  return { ids, produtos, total, next }
}
export function extrairBeanPagina(html) {
  const $ = cheerio.load(html)
  $('script, style').remove()
  const total = Number($('body').text().match(/(\d+) peças/)?.[1])
  if (!Number.isInteger(total) || total <= 0) throw new Error('Total Bean ausente')
  const links = [...new Set($('article a[href^="/produto/"]').map((_, el) => linkSeguro($(el).attr('href'), LOJAS.bean.url)).get())]
  const next = $('a[href]').filter((_, el) => $(el).text().trim() === 'Próxima').first().attr('href')
  return { links, total, next }
}
export function extrairBeanProduto(html, url) {
  const $ = cheerio.load(html)
  const jsons = $('script[type="application/ld+json"]').map((_, el) => JSON.parse($(el).text())).get()
  const p = jsons.find(p => p['@type'] === 'Product')
  if (!p?.offers?.availability) throw new Error(`Estoque Bean ausente: ${url}`)
  if (!p.offers.availability.endsWith('/InStock')) return null
  return validar({ titulo: `Camisa ${p.name}`, preco: Number(p.offers.price), imagem_url: p.image?.[0] || null, link_original: url })
}
export async function coletar(id, ler = buscar) {
  const loja = LOJAS[id], vistos = new Set(), produtos = []
  let totalEsperado, url = loja.url + (id === 'bean' ? '/acervo' : '/camisas-de-futebol/')
  for (let page = 1; page <= 1000; page++) {
    if (loja.plataforma === 'shopify') url = `${loja.url}/products.json?limit=250&page=${page}`
    const html = await ler(url)
    const r = loja.plataforma === 'shopify' ? extrairShopify(html, loja) : id === 'bean' ? extrairBeanPagina(html) : extrairWbuy(html)
    const ids = r.ids || r.links
    if (r.total !== undefined) { totalEsperado ??= r.total; if (totalEsperado !== r.total) throw new Error('Total mudou durante coleta') }
    if (ids.some(x => vistos.has(x))) throw new Error('Paginação duplicada; catálogo preservado')
    ids.forEach(x => vistos.add(x))
    produtos.push(...(r.produtos || []))
    console.log(`${loja.nome}: página ${page}, ${ids.length} itens, ${vistos.size} no total`)
    if (loja.plataforma === 'shopify' ? !ids.length : !r.next) {
      if (totalEsperado !== undefined && vistos.size !== totalEsperado) throw new Error(`Coleta incompleta: ${vistos.size}/${totalEsperado}`)
      if (id === 'bean') {
        const links = [...vistos]
        for (let i = 0; i < links.length; i += 3) {
          const lote = await Promise.all(links.slice(i, i + 3).map(async link => extrairBeanProduto(await buscar(link), link)))
          produtos.push(...lote.filter(Boolean))
          console.log(`Bean: estoque conferido ${Math.min(i + 3, links.length)}/${links.length}`)
          await sleep(200)
        }
      }
      if (!produtos.length) throw new Error('Nenhum produto disponível; catálogo preservado')
      return produtos
    }
    if (!ids.length) throw new Error('Página inesperadamente vazia')
    if (r.next) {
      const next = new URL(r.next, loja.url)
      if (next.origin !== loja.url || Number(next.searchParams.get('page')) !== page + 1) throw new Error('Próxima página inválida')
      url = next.href
    }
    await sleep(id === 'colecionismo' ? 10000 : 500)
  }
  throw new Error('Limite de páginas atingido; catálogo preservado')
}
export async function lerWbuy(url, abrirPagina, ler = buscar, esperar = sleep) {
  // A loja alterna entre HTML completo e uma página intermediária com JavaScript.
  if (ler) {
    const html = await ler(url)
    if (cheerio.load(html)('.item[data-id] h3.produto').length) return html
    await esperar(10000)
  }
  const page = await abrirPagina()
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    let resposta
    try {
      resposta = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
      await page.locator('.item[data-id] h3.produto').first().waitFor({ state: 'attached', timeout: 20000 })
      return await page.content()
    } catch (erro) {
      const titulo = await page.title().catch(() => '')
      const detalhe = `${url} HTTP ${resposta?.status() ?? '-'} "${titulo.slice(0, 90)}" (${erro.name})`
      if (tentativa === 3) throw new Error('Catálogo Wbuy indisponível: ' + detalhe, { cause: erro })
      console.warn('Aguardando catálogo Wbuy:', detalhe)
      await esperar(10000)
    }
  }
}

// Uma atualização parcial deixa produtos com last_seen_at antigo ou nulo.
// Só dispensa a segunda coleta se todos os anúncios ativos foram vistos hoje.
export async function catalogoAtualizadoHoje(db, nome, agora = new Date()) {
  const { data, error } = await db.from('produtos').select('last_seen_at')
    .eq('fonte_nome', nome).eq('ativo', true)
    .order('last_seen_at', { ascending: true, nullsFirst: true }).limit(1)
  if (error) throw error
  const primeiro = data?.[0]?.last_seen_at
  if (!primeiro) return false
  const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' })
  return dia.format(new Date(primeiro)) === dia.format(agora)
}

async function main() {
  const id = process.argv[2], loja = LOJAS[id]
  if (!loja) throw new Error('Informe bean, garrincha, colecionismo ou museu')
  const dry = process.argv.includes('--dry-run')
  const db = dry ? null : criarSupabase()
  if (db) {
    const { data, error } = await db.from('fontes').select('ativa').eq('nome', loja.nome).maybeSingle()
    if (error) throw error
    if (data?.ativa === false) return console.log('Fonte pausada no CMS')
    if (id === 'colecionismo' && (process.env.GITHUB_EVENT_NAME === 'schedule' || process.argv.includes('--se-pendente'))
        && await catalogoAtualizadoHoje(db, loja.nome)) {
      return console.log('Colecionismo FC: todos os anúncios ativos já foram atualizados hoje.')
    }
  }
  let browser
  let produtos
  try {
    if (id === 'colecionismo') {
      let page
      const abrirPagina = async () => {
        if (!page) {
          const comTela = Boolean(process.env.DISPLAY && process.env.GITHUB_ACTIONS)
          browser = comTela
            ? await chromium.launch({ headless: false, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE })
            : await abrirChromium(chromium)
          page = await browser.newPage({ locale: 'pt-BR', userAgent: comTela ? undefined : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' })
        }
        return page
      }
      produtos = await coletar(id, url => lerWbuy(url, abrirPagina, page ? null : buscar))
    } else produtos = await coletar(id)
  } finally { await browser?.close() }
  const clubes = db ? await carregarClubesMap(db) : undefined
  const convertidos = produtos.map(p => ({ ...p, clube: identificarClube(p.titulo, clubes), ano: extrairAno(p.titulo), fonte_nome: loja.nome, fonte_url: loja.url, tags: [], novidade: false, alta_procura: false }))
  console.log(`${loja.nome}: ${convertidos.length} camisas disponíveis`)
  if (!dry) await sincronizarCatalogo(db, convertidos, loja)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e); process.exitCode = 1 })

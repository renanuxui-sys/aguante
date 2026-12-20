import * as cheerio from 'cheerio'
import { sleep } from './scraper-utils.js'
import { buscar } from './scraper-lojas-dezembro.js'

function linkOriginal(href, base) {
  const url = new URL(href, base)
  if (url.origin.replace('://www.', '://') !== base.replace('://www.', '://') ||
      !/^\/produtos\/[^/]+\/?$/.test(url.pathname)) throw new Error('Link de produto inválido')
  return base + url.pathname
}

export function extrairPagina(html, base, aceitarProduto) {
  const $ = cheerio.load(html)
  const total = Number(html.match(/LS\.productsCount\s*=\s*(\d+)/)?.[1])
  const porPagina = Number(html.match(/productsPerPage:\s*(\d+)/)?.[1])
  // O JSON-LD pode estar dentro do cartão ou como irmão dele.
  const cards = $('.js-product-table .js-item-product')
  const dados = $('.js-product-table script[type="application/ld+json"]')
  if (!total || !cards.length || cards.length !== dados.length) throw new Error('Catálogo ou paginação incompleta em ' + base)
  const itens = dados.toArray().map(el => {
    const raw = $(el).text()
    const p = JSON.parse(raw)
    const oferta = p.offers
    if (p['@type'] !== 'Product' || !p.name?.trim() || !oferta?.url) throw new Error('Anúncio incompleto')
    const link = linkOriginal(oferta.url, base)
    if (!/^https?:\/\/schema\.org\/(InStock|OutOfStock|SoldOut)$/.test(oferta.availability)) {
      throw new Error('Estoque desconhecido em ' + link)
    }
    const titulo = p.name.trim()
    if (!oferta.availability.endsWith('/InStock') ||
        (aceitarProduto && !aceitarProduto(titulo, p.description || '')) ||
        /\b(jaqueta|agasalho|calça|calção|bermuda|moletom|boné|cachecol|shorts?|corta[- ]vento)\b/i.test(titulo)) {
      return { link, produto: null }
    }
    // Há anúncios sob consulta publicados como InStock com valor zero.
    if (/^0+(\.0+)?$/.test(String(oferta.price))) return { link, produto: null }
    const preco = Number(oferta.price)
    const imagem = Array.isArray(p.image) ? p.image[0] : p.image
    if (oferta.priceCurrency !== 'BRL' || !Number.isFinite(preco) || preco <= 0 || !/^https?:\/\//.test(imagem)) {
      throw new Error('Preço ou imagem inválida em ' + link)
    }
    return { link, produto: { titulo, link_original: link, imagem_url: imagem, preco } }
  })
  return { total, porPagina, itens }
}

export async function coletarColecao(base, slug, { ler = buscar, esperar = sleep, intervalo = 400, aceitarProduto } = {}) {
  const vistos = new Set()
  const produtos = []
  let total, porPagina
  for (let pagina = 1; pagina <= 1000; pagina++) {
    const url = base + '/' + slug + '/?sort_by=created-descending&page=' + pagina
    const dados = extrairPagina(await ler(url), base, aceitarProduto)
    total ??= dados.total
    // O tema só configura a rolagem infinita na primeira página.
    porPagina ??= dados.porPagina || dados.itens.length
    if (dados.total !== total ||
        dados.itens.length !== Math.min(porPagina, total - vistos.size)) {
      throw new Error('Catálogo incompleto ou alterado em ' + url)
    }
    for (const { link, produto } of dados.itens) {
      if (vistos.has(link)) throw new Error('Paginação repetida em ' + url)
      vistos.add(link)
      if (produto) produtos.push(produto)
    }
    if (vistos.size === total) {
      if (!produtos.length) throw new Error('Nenhuma camisa disponível em ' + slug)
      console.log(slug, pagina, 'páginas,', total, 'itens,', produtos.length, 'camisas disponíveis')
      return produtos
    }
    await esperar(intervalo)
  }
  throw new Error('Limite de páginas excedido em ' + slug)
}

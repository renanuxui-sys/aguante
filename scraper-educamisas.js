/** Edu Camisas (Yampi). node scraper-educamisas.js [--dry-run] */
import { pathToFileURL } from 'node:url'
import * as cheerio from 'cheerio'
import { buscar } from './scraper-lojas-dezembro.js'
import { sincronizarCatalogo } from './scraper-lojas-core.js'
import { criarSupabase, carregarClubesMap, identificarClube, extrairAno, sleep } from './scraper-utils.js'

const LOJA = { nome: 'Edu Camisas', url: 'https://educamisas.com.br' }
const API = 'https://api.dooki.com.br/v2/edu-camisas/public/search/products'
function urlBusca(page, count = false) {
  return `${API}${count ? '/count' : ''}?context=search&q=camisa&limit=100&page=${page}`
}
export function linkProduto(href) {
  const url = new URL(href)
  if (!['educamisas.com.br', 'www.educamisas.com.br'].includes(url.hostname) || url.protocol !== 'https:' || !url.pathname.endsWith('/p')) throw new Error('Link de produto inválido')
  url.hostname = 'www.educamisas.com.br'
  url.search = ''; url.hash = ''
  return url.href
}
export function extrairProduto(html, link) {
  const $ = cheerio.load(html)
  const dados = $('script[type="application/ld+json"]').map((_, el) => JSON.parse($(el).text())).get()
  const p = dados.find(p => p['@type'] === 'Product')
  if (!p?.name || !Array.isArray(p.offers) || !p.offers.length) throw new Error(`Produto sem dados de estoque: ${link}`)
  if (p.offers.some(o => !['https://schema.org/InStock', 'https://schema.org/OutOfStock', 'http://schema.org/InStock', 'http://schema.org/OutOfStock'].includes(o.availability))) throw new Error(`Estoque desconhecido: ${link}`)
  const disponiveis = p.offers.filter(o => o.availability.endsWith('/InStock'))
  if (!disponiveis.length) return null
  if (disponiveis.some(o => o.priceCurrency !== 'BRL' || !Number.isFinite(Number(o.price)) || Number(o.price) <= 0)) throw new Error(`Preço inválido: ${link}`)
  const imagem = Array.isArray(p.image) ? p.image[0] : p.image
  if (!/^https?:\/\//.test(imagem || '')) throw new Error(`Imagem ausente: ${link}`)
  return { titulo: p.name, preco: Math.min(...disponiveis.map(o => Number(o.price))), imagem_url: imagem, link_original: linkProduto(link) }
}
export async function coletar({ ler = buscar, esperar = sleep } = {}) {
  const contar = async () => {
    const resposta = JSON.parse(await ler(urlBusca(1, true)))
    const data = { total: Number(resposta.data?.total), total_pages: Number(resposta.data?.total_pages) }
    if (!Number.isInteger(data?.total) || data.total < 1 || !Number.isInteger(data.total_pages) || data.total_pages < 1 || data.total_pages > 1000) throw new Error('Contagem inválida ou vazia; catálogo preservado')
    return data
  }
  const total = await contar(), vistos = new Set(), ofertas = new Map()
  for (let pagina = 1; pagina <= total.total_pages; pagina++) {
    const { data } = JSON.parse(await ler(urlBusca(pagina)))
    if (!Array.isArray(data) || !data.length) throw new Error('Página vazia ou inválida')
    for (const p of data) {
      if (!p.id || vistos.has(p.id)) throw new Error('Produto repetido; coleta interrompida')
      vistos.add(p.id)
      if (typeof p.blocked_sale !== 'boolean') throw new Error('Status de venda ausente')
      if (typeof p.name !== 'string' || !p.name.trim()) throw new Error('Nome de produto ausente')
      if (p.blocked_sale || !/\bcamis(?:a|eta)s?\b/i.test(p.name)) continue
      const link = linkProduto(p.url)
      if (ofertas.has(link)) throw new Error('Link de produto repetido')
      ofertas.set(link, p)
    }
    console.log(`Página ${pagina}/${total.total_pages}: ${data.length} produtos`)
    await esperar(500)
  }
  if (vistos.size !== total.total) throw new Error(`Coleta incompleta: ${vistos.size}/${total.total}`)
  const produtos = []
  for (const [link, item] of ofertas) {
    // A busca pública da Yampi já informa venda bloqueada, preço integral e foto.
    const valor = item.prices?.data
    const preco = Number(valor?.price)
    const imagem = item.images?.data?.[0]?.url
    if (valor?.currency === 'R$' && Number.isFinite(preco) && preco > 0 && /^https:\/\//.test(imagem)) {
      produtos.push({ titulo: item.name.trim(), preco, imagem_url: imagem, link_original: link })
    } else {
      // Só depende da página individual se a oferta da busca estiver incompleta.
      const p = extrairProduto(await ler(link), link)
      if (p) produtos.push(p)
      await esperar(2000)
    }
  }
  if ((await contar()).total !== total.total) throw new Error('Catálogo mudou durante a coleta')
  if (!produtos.length) throw new Error('Nenhuma camisa disponível; catálogo preservado')
  console.log(`Edu Camisas: ${vistos.size} itens conferidos, ${produtos.length} camisas disponíveis`)
  return produtos
}
async function main() {
  const dry = process.argv.includes('--dry-run'), db = dry ? null : criarSupabase()
  if (db) {
    const { data, error } = await db.from('fontes').select('ativa').eq('nome', LOJA.nome).maybeSingle()
    if (error) throw error
    if (data?.ativa === false) return console.log('Fonte pausada no CMS')
  }
  const produtos = await coletar()
  if (dry) return
  const clubes = await carregarClubesMap(db)
  await sincronizarCatalogo(db, produtos.map(p => ({ ...p, clube: identificarClube(p.titulo, clubes), ano: extrairAno(p.titulo), fonte_nome: LOJA.nome, fonte_url: LOJA.url, tags: [], novidade: false, alta_procura: false })), LOJA)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e.message); process.exitCode = 1 })

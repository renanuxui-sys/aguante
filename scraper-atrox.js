/** Atrox Casual Club — node scraper-atrox.js [--dry-run] */
import { pathToFileURL } from 'node:url'
import { criarSupabase, extrairAno, identificarClube, carregarClubesMapPorCategoria, combinarClubesMap } from './scraper-utils.js'
import { sincronizarCatalogo } from './scraper-lojas-core.js'
import { coletarColecao } from './scraper-nuvemshop-catalogo.js'

const LOJA = { nome: 'Atrox Casual Club', url: 'https://www.atroxcasualclub.com' }
// A categoria sul-americana já inclui a subcategoria de clubes brasileiros.
const COLECOES = [
  { slug: 'clubes/sulamericanos', categorias: ['Clubes Brasileiros', 'Clubes Sulamericanos'] },
  { slug: 'clubes/europeus', categorias: ['Clubes Europeus'] },
  { slug: 'selecoes1', categorias: ['Seleções'] },
]

async function main() {
  const db = process.argv.includes('--dry-run') ? null : criarSupabase()
  if (db) {
    const { data, error } = await db.from('fontes').select('ativa').eq('nome', LOJA.nome).maybeSingle()
    if (error) throw error
    if (data?.ativa === false) return console.log('Atrox pausada no CMS')
  }
  const clubes = db ? await carregarClubesMapPorCategoria(db) : new Map()
  const catalogo = new Map()
  for (const { slug, categorias } of COLECOES) {
    const mapa = combinarClubesMap(...categorias.map(c => clubes.get(c) || []))
    for (const p of await coletarColecao(LOJA.url, slug)) {
      if (catalogo.has(p.link_original)) continue
      catalogo.set(p.link_original, {
        ...p, clube: identificarClube(p.titulo, mapa), ano: extrairAno(p.titulo),
        fonte_nome: LOJA.nome, fonte_url: LOJA.url, tags: [], novidade: false, alta_procura: false,
      })
    }
  }
  console.log('Atrox:', catalogo.size, 'camisas únicas')
  if (db) await sincronizarCatalogo(db, [...catalogo.values()], LOJA)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error('Falha na coleta da Atrox:', error.message)
    process.exitCode = 1
  })
}

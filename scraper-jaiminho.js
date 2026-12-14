/** Jaiminho Camisas — node scraper-jaiminho.js [--dry-run] */
import { criarSupabase, carregarClubesMap, identificarClube, extrairAno } from './scraper-utils.js'
import { coletarColecao } from './scraper-nuvemshop-catalogo.js'
import { sincronizarCatalogo } from './scraper-lojas-core.js'

const LOJA = { nome: 'Jaiminho Camisas', url: 'https://jaiminhocamisas.com.br' }

async function main() {
  const db = process.argv.includes('--dry-run') ? null : criarSupabase()
  if (db) {
    const { data, error } = await db.from('fontes').select('ativa').eq('nome', LOJA.nome).maybeSingle()
    if (error) throw error
    if (data?.ativa === false) return console.log('Jaiminho pausada no CMS')
  }
  // O catálogo geral inclui os clubes que deixaram de ter categoria própria.
  const produtos = await coletarColecao(LOJA.url, 'produtos', { intervalo: 4000 })
  if (!db) return
  const clubes = await carregarClubesMap(db)
  const catalogo = produtos.map(p => ({
    ...p, clube: identificarClube(p.titulo, clubes), ano: extrairAno(p.titulo),
    fonte_nome: LOJA.nome, fonte_url: LOJA.url, tags: [], novidade: false, alta_procura: false,
  }))
  await sincronizarCatalogo(db, catalogo, LOJA)
}

main().catch(error => {
  console.error('Falha na coleta da Jaiminho:', error.message)
  process.exitCode = 1
})

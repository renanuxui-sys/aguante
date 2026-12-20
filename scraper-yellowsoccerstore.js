/** Yellow's Soccer Store — node scraper-yellowsoccerstore.js [--dry-run] */
import { pathToFileURL } from 'node:url'
import { criarSupabase, carregarClubesMap, identificarClube, extrairAno } from './scraper-utils.js'
import { coletarColecao } from './scraper-nuvemshop-catalogo.js'
import { sincronizarCatalogo } from './scraper-lojas-core.js'

const LOJA = { nome: "Yellow's Soccer Store", url: 'https://www.yellowsoccerstore.com.br' }

function ehCamisa(titulo, descricao) {
  // Os títulos costumam trazer só clube, temporada e modelo. A coleção
  // streetwear também usa o termo "camisa" nas descrições.
  if (/\b(sobretudo|casaco|blusa|colete|regata|camiseta|polo|kit|nba|basquete)\b/i.test(titulo)) return false
  if (/\b(streetwear|casual|t-shirt)\b/i.test(titulo + ' ' + descricao)) return false
  return /\b(camisa|home|away|third|fourth|goleiro|treino)\b/i.test(titulo) || /\bcamisa\b/i.test(descricao)
}

export async function coletar(opcoes = {}) {
  return coletarColecao(LOJA.url, 'produtos', { intervalo: 4000, ...opcoes, aceitarProduto: ehCamisa })
}

async function main() {
  const db = process.argv.includes('--dry-run') ? null : criarSupabase()
  if (db) {
    const { data, error } = await db.from('fontes').select('ativa').eq('nome', LOJA.nome).maybeSingle()
    if (error) throw error
    if (data?.ativa === false) return console.log(LOJA.nome, 'pausada no CMS')
  }
  const produtos = await coletar()
  if (!db) return
  const clubes = await carregarClubesMap(db)
  const catalogo = produtos.map(p => ({
    ...p, clube: identificarClube(p.titulo, clubes),
    ano: extrairAno(p.titulo) || extrairAno(new URL(p.link_original).pathname),
    fonte_nome: LOJA.nome, fonte_url: LOJA.url, tags: [], novidade: false, alta_procura: false,
  }))
  await sincronizarCatalogo(db, catalogo, LOJA)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error('Falha na coleta da', LOJA.nome, error.message)
    process.exitCode = 1
  })
}

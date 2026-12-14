/** Pause Camisas (Nuvemshop) — node scraper-pausecamisas.js [--dry-run] */
import { pathToFileURL } from 'node:url'
import { criarSupabase, carregarClubesMap, identificarClube, extrairAno } from './scraper-utils.js'
import { coletarColecao } from './scraper-nuvemshop-catalogo.js'
import { sincronizarCatalogo } from './scraper-lojas-core.js'

const LOJA = { nome: 'Pause Camisas', url: 'https://www.pausecamisas.com.br' }

export function ehCamisa(titulo) {
  // Há camisas anunciadas só pelo nome do time e pela temporada.
  const texto = titulo.normalize('NFD').replace(/\p{M}/gu, '')
  if (/\b(album|bola|bolsa|kit|pulseira|colete|blusa|regata|parka|bobojaco|casaco|bone|chaveiro|figurinha|poster|livro|basquete|nba|meiao|luvas?|chuteira|bandeira|cachecol|shorts?|jaqueta|moletom|bermuda|agasalho|calca|calcao)\b/i.test(texto)) return false
  return /\bcamisas?\b/i.test(texto) || /^[a-z ]+ (?:19|20)\d\d$/i.test(texto)
}

export async function coletar(opcoes = {}) {
  const itens = await coletarColecao(LOJA.url, 'produtos', { intervalo: 4000, ...opcoes })
  const camisas = itens.filter(p => ehCamisa(p.titulo))
  if (!camisas.length) throw new Error('Nenhuma camisa disponível. Catálogo anterior preservado.')
  return camisas
}

async function main() {
  const db = process.argv.includes('--dry-run') ? null : criarSupabase()
  if (db) {
    const { data, error } = await db.from('fontes').select('ativa').eq('nome', LOJA.nome).maybeSingle()
    if (error) throw error
    if (data?.ativa === false) return console.log('Pause Camisas pausada no CMS')
  }
  const camisas = await coletar()
  console.log(LOJA.nome, camisas.length, 'camisas após excluir outras peças e colecionáveis')
  if (!db) return
  const clubes = await carregarClubesMap(db)
  const catalogo = camisas.map(p => ({
    ...p, clube: identificarClube(p.titulo, clubes), ano: extrairAno(p.titulo),
    fonte_nome: LOJA.nome, fonte_url: LOJA.url, tags: [], novidade: false, alta_procura: false,
  }))
  await sincronizarCatalogo(db, catalogo, LOJA)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error('Falha na coleta da Pause Camisas:', error.message)
    process.exitCode = 1
  })
}

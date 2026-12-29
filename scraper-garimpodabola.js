/** Garimpo da Bola — node scraper-garimpodabola.js [--dry-run] */
import { pathToFileURL } from 'node:url'
import { criarSupabase, carregarClubesMap, identificarClube, extrairAno } from './scraper-utils.js'
import { coletarColecao } from './scraper-nuvemshop-catalogo.js'
import { sincronizarCatalogo } from './scraper-lojas-core.js'

const LOJA = { nome: 'Garimpo da Bola', url: 'https://garimpodabola.com.br' }

// Nomes usados pela loja que faltam no cadastro ou coincidem com outros clubes.
const equipes = [
  'Santos Laguna', 'Juventude', 'Criciúma', 'Cuiabá', 'Ituano', 'Ferroviária',
  'Mogi Mirim', 'São José', 'América RJ', 'Atlético Goianiense', 'Honduras', 'Escócia', 'Rússia',
].map(clube => ({ clube, termos: [clube] }))

export function identificarEquipe(titulo, clubes) {
  // "Sport" isolado pode cair no alias do Defensor Sporting.
  if (/^camisa do sport\s+(?:19|20)\d{2}\b/i.test(titulo)) return 'Sport Recife'
  return identificarClube(titulo, [...equipes, ...clubes])
}

export function coletar(opcoes = {}) {
  return coletarColecao(LOJA.url, 'produtos', {
    intervalo: 4000,
    ...opcoes,
    aceitarProduto: titulo => /^camisa\b/i.test(titulo),
  })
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
    ...p,
    clube: identificarEquipe(p.titulo, clubes),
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

/** FutCamisa FC (Nuvemshop) — node scraper-futcamisafc.js [--dry-run] */
import { pathToFileURL } from 'node:url'
import { criarSupabase, carregarClubesMap, identificarClube, extrairAno, normalizarTexto } from './scraper-utils.js'
import { coletarColecao } from './scraper-nuvemshop-catalogo.js'
import { sincronizarCatalogo } from './scraper-lojas-core.js'

export const LOJA = { nome: 'FutCamisa FC', url: 'https://futcamisafc.com.br' }

// A loja mistura uniformes e acessórios e nem sempre usa "camisa" no título/descrição.
export function ehCamisa(titulo, descricao = '') {
  const texto = normalizarTexto(titulo)
  if (/\b(chaveiros?|canecas?|livros?|album|figurinhas?|posteres?|bandeiras?|chuteiras?|tenis|meias?|meioes|meiao|shorts?|calcao|bermudas?|calcas?|jaquetas?|agasalhos?|blusao|blusoes|casacos?|moletons?|coletes?|regatas?|polos?|bones?|luvas?|cachecois?|bolsas?|bolas?|kits?|basquete|nba)\b/.test(texto)) return false
  if (/^camiseta\b.*\bcristo redentor\b/.test(texto)) return false
  return /\bcamis(?:a|eta)s?\b/.test(normalizarTexto(titulo + ' ' + descricao)) ||
    /\b(home|away|third|fourth|goleiro|treino|aquecimento|reserva|titular|pre[- ]jogo|pre[- ]match|manga longa)\b/.test(texto) ||
    /\((?:p|m|g|gg|xg|2g|3g|pp)(?:[\s,/].*)?\)\s*$/.test(texto) ||
    /\b(?:19\d{2}|20[0-2]\d)\/\d{2}\b/.test(texto) ||
    /\b(?:i|ii|iii|iv)\s+(?:19\d{2}|20[0-2]\d)\b/.test(texto)
}

// Resolva os aliases específicos antes do matcher geral para não confundir
// o país da barra (Juventus/ITA, Nashville/USA) com a seleção, nem clubes homônimos.
const aliases = [
  ['Vasco', 'Vasco da Gama'], ['Sport', 'Sport Recife', 'Sport Club do Recife'],
  ['Sporting CP', 'Sporting Lisboa', 'Sporting Clube de Portugal'],
  ['Sport Boys', 'Sport Boys'], ['Juventus da Mooca', 'Juventus da Mooca'], ['Juventus', 'Juventus/ITA'],
  ['Brasil de Pelotas', 'Brasil de Pelotas'], ['Internacional', 'S.C. Internacional', 'SC Internacional'],
  ['Inter de Milão', 'Inter de Milao', 'Inter Milan'], ['Inter Miami', 'Inter Miami'],
  ['PSG', 'Paris Saint-Germain', 'Paris Saint Germain'],
  ['Milan', 'AC Milan', 'A.C. Milan'], ['Náutico', 'Nautico'],
  ['Sergipe', 'Club Sportivo Sergipe'], ['Vila Nova', 'Vila Nova/GO'],
  ['Atlético Goianiense', 'Atlético Goianiense'], ['Nashville SC', 'Nashville/USA'],
  ['LA Galaxy', 'Los Angeles Galaxy'], ['DC United', 'D.C. United'], ['Red Bull Bragantino', 'Bragantino'], ['Sparta Praga', 'AC Sparta Praha'],
  ['Palestino', 'Palestino/CHI'], ['Colo-Colo', 'Colo-Colo/CHI'],
  ['Ulsan Hyundai', 'Ulsan Hyundai'], ['RCD Mallorca', 'RCD Mallorca'],
  ...['Coritiba', 'Dinamarca', 'Loud SC', 'Fluxo FC', 'Juventude', 'Cuiabá', 'CSA', 'Criciúma', 'Maringá', 'Avaí', 'Sampaio Corrêa',
    'Campinense', 'Gama', 'Brasiliense', 'Capital-DF', 'Sobradinho', 'Goiânia', 'Goiás',
    'Luziânia', 'América de Morrinhos', 'Figueirense', 'Chapecoense', 'Remo', 'Ceará',
    'Granada', 'Las Palmas', 'Real Betis', 'Hannover 96', 'Sorrento Calcio',
    'AC Mantova', 'A.C. Cologna Veneta', 'Huachipato', 'Rangers', 'Al-Nassr',
    'Al Hilal', 'Panamá', 'República Tcheca'].map(nome => [nome, nome]),
]

export function identificarEquipe(titulo, clubes) {
  const texto = normalizarTexto(titulo)
  const candidatos = aliases.flatMap(([nome, ...termos]) =>
    [nome, ...termos].map(termo => ({ nome, termo: normalizarTexto(termo) })))
    .sort((a, b) => b.termo.length - a.termo.length)
  const prefixo = texto.replace(/^(?:camisa (?:do |da |de )?|pre[- ]jogo )/, '')
  for (const { nome, termo } of candidatos) {
    if (prefixo === termo || (prefixo.startsWith(termo) && /^[^a-z0-9]/.test(prefixo.slice(termo.length)))) {
      // Respeita o nome canônico do cadastro, quando existe.
      const nomes = aliases.find(x => x[0] === nome).map(normalizarTexto)
      return clubes.find(c => nomes.includes(normalizarTexto(c.clube)))?.clube || nome
    }
  }
  // Sufixo de país/UF após o nome do clube não é o nome de uma seleção.
  const semPais = titulo.replace(/\/(?:coreia do sul|cor[eé]ia do sul|[A-Z]{2,3})(?=\s|$)/gi, '')
  return identificarClube(semPais, clubes)
}

export function anoCamisa(titulo) {
  const completo = extrairAno(titulo)
  if (completo) return completo
  const temporada = titulo.match(/\b(\d{2})\/(\d{2})\b/)
  if (!temporada || (Number(temporada[1]) + 1) % 100 !== Number(temporada[2])) return null
  return String(Number(temporada[1]) >= 50 ? 1900 + Number(temporada[1]) : 2000 + Number(temporada[1]))
}

export function coletar(opcoes = {}) {
  return coletarColecao(LOJA.url, 'produtos', { intervalo: 4000, ...opcoes, aceitarProduto: ehCamisa })
}

export function montarCatalogo(produtos, clubes) {
  return produtos.map(p => ({
    ...p,
    clube: identificarEquipe(p.titulo, clubes),
    ano: anoCamisa(p.titulo),
    fonte_nome: LOJA.nome, fonte_url: LOJA.url, tags: [], novidade: false, alta_procura: false,
  }))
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
  const catalogo = montarCatalogo(produtos, await carregarClubesMap(db))
  await sincronizarCatalogo(db, catalogo, LOJA)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error('Falha na coleta da', LOJA.nome, error.message)
    process.exitCode = 1
  })
}

import { pathToFileURL } from 'node:url'
import { setTimeout as esperar } from 'node:timers/promises'

export const FONTE_NOME = 'Passado do Futebol'
export const BASE_URL = 'https://www.passadodofutebol.com.br'
const TAMANHO_PAGINA = 25
const LIMITE_PAGINAS = 40
const clubes = new Map([
  ['real madrid club de futbol', 'Real Madrid'],
  ['futbol club barcelona', 'Barcelona'],
  ['juventus football club', 'Juventus'],
  ['fc bayern munchen', 'Bayern de Munique'],
  ['olympique de marseille', 'Olympique de Marseille'],
  ['manchester united football club', 'Manchester United'],
  ['paris saint-germain football club', 'PSG'],
  ['clube de regatas do flamengo', 'Flamengo'],
  ['sao paulo futebol clube', 'São Paulo'],
  ['brasil', 'Brasil'],
  ['argentina', 'Argentina'],
  ['espanha', 'Espanha'],
  ['alemanha', 'Alemanha'],
])

function normalizar(texto = '') {
  return String(texto).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

export function converterProduto(p) {
  if (!p || typeof p.handle !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.handle)
    || typeof p.title !== 'string' || !p.title.trim()) {
    throw new Error('Produto com título ou identificador inválido.')
  }

  const titulo = p.title.trim()
  const link = new URL('/products/' + p.handle, BASE_URL).href
  const tags = Array.isArray(p.tags) ? p.tags.filter(tag => typeof tag === 'string') : []
  const classificacao = normalizar([titulo, ...tags].join(' '))
  if (/\b(?:reedicao|re-edicao|reproducao|replica|retro|reissue|remake)\b/.test(classificacao)) {
    return { link, status: 'reedicao' }
  }
  if (!/\bcamisa\b/i.test(titulo)) return { link, status: 'fora_do_escopo' }

  if (!Array.isArray(p.variants) || p.variants.length === 0
    || p.variants.some(v => typeof v?.available !== 'boolean')) {
    throw new Error('Disponibilidade inválida: ' + p.handle)
  }
  const emEstoque = p.variants.filter(v => v.available)
  if (!emEstoque.length) return { link, status: 'esgotada' }

  const clube = clubes.get(normalizar(p.product_type))
  const ano = titulo.match(/\b(19[5-9]\d|20[0-2]\d)\b/)?.[1]
  if (!clube || !ano) return { link, status: 'revisar' }

  const precos = emEstoque.map(v => Number(v.price))
  if (precos.some(preco => !Number.isFinite(preco) || preco <= 0)) {
    throw new Error('Preço de variante inválido: ' + p.handle)
  }
  let imagem
  try {
    imagem = new URL(p.images?.[0]?.src)
  } catch {
    throw new Error('Imagem ausente ou inválida: ' + p.handle)
  }
  if (imagem.protocol !== 'https:') throw new Error('Imagem não HTTPS: ' + p.handle)

  return {
    link,
    status: 'disponivel',
    produto: {
      titulo, link_original: link, imagem_url: imagem.href, preco: Math.min(...precos),
      clube, ano, fonte_nome: FONTE_NOME, fonte_url: BASE_URL, tags,
      novidade: false, alta_procura: false,
    },
  }
}

async function buscarPagina(pagina) {
  const url = new URL('/products.json', BASE_URL)
  url.search = new URLSearchParams({ limit: String(TAMANHO_PAGINA), page: String(pagina) })
  const res = await fetch(url, {
    headers: { 'User-Agent': 'AguanteBot/1.0 (+https://aguante.com.br/contato)', Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error('Falha no catálogo: HTTP ' + res.status)
  return res.json()
}

export async function coletarCatalogo({ buscar = buscarPagina, pausar = esperar, maxPaginas = LIMITE_PAGINAS } = {}) {
  const vistos = new Set()
  const produtos = []
  const esgotados = []
  const totais = { disponivel: 0, esgotada: 0, reedicao: 0, fora_do_escopo: 0, revisar: 0 }

  for (let pagina = 1; pagina <= maxPaginas; pagina += 1) {
    if (pagina > 1) await pausar(800)
    const resultado = await buscar(pagina)
    if (!Array.isArray(resultado?.products) || resultado.products.length > TAMANHO_PAGINA) {
      throw new Error('Estrutura inesperada na página ' + pagina)
    }
    for (const item of resultado.products) {
      const { link, status, produto } = converterProduto(item)
      if (vistos.has(link)) throw new Error('Produto repetido na paginação: ' + link)
      vistos.add(link)
      totais[status] += 1
      if (status === 'disponivel') produtos.push(produto)
      if (status === 'esgotada') esgotados.push(link)
    }
    if (resultado.products.length < TAMANHO_PAGINA) {
      if (!produtos.length) throw new Error('Nenhuma camisa elegível; nenhuma alteração foi feita.')
      return { produtos, esgotados, totais, total: vistos.size }
    }
  }
  throw new Error('Limite de páginas atingido antes do fim; nenhuma alteração foi feita.')
}

// Guardamos anúncios ausentes: só indisponibilidade explícita pode desativar.
export async function sincronizarCatalogo(supabase, fonte, { produtos, esgotados }, salvar) {
  if (!produtos.length || !fonte?.id || fonte.ativa !== true || fonte?.visivel_site !== false
    || fonte?.nome !== FONTE_NOME || fonte?.url !== BASE_URL) {
    throw new Error('É necessária uma fonte ativa e não visível, com nome e URL oficiais.')
  }

  // O upsert do projeto usa link_original como chave global.
  for (let inicio = 0; inicio < produtos.length; inicio += 100) {
    const links = produtos.slice(inicio, inicio + 100).map(p => p.link_original)
    const { data, error } = await supabase.from('produtos')
      .select('fonte_id,fonte_nome').in('link_original', links)
    if (error) throw new Error('Falha ao conferir links existentes: ' + error.message)
    if (data.some(p => p.fonte_id !== fonte.id || p.fonte_nome !== FONTE_NOME)) {
      throw new Error('Um link já pertence a outra fonte; sincronização interrompida.')
    }
  }
  for (let inicio = 0; inicio < produtos.length; inicio += 100) {
    const lote = produtos.slice(inicio, inicio + 100).map(produto => ({ ...produto, fonte_id: fonte.id }))
    if (await salvar(supabase, lote) !== lote.length) {
      throw new Error('Falha ao salvar o lote; anúncios esgotados não foram desativados.')
    }
  }

  const agora = new Date().toISOString()
  for (let inicio = 0; inicio < esgotados.length; inicio += 50) {
    const { error } = await supabase.from('produtos')
      .update({ ativo: false, inactivated_at: agora, updated_at: agora })
      .eq('fonte_id', fonte.id)
      .eq('fonte_nome', FONTE_NOME)
      .eq('ativo', true)
      .in('link_original', esgotados.slice(inicio, inicio + 50))
    if (error) throw new Error('Falha ao marcar esgotados: ' + error.message)
  }
}

async function aplicar(catalogo) {
  const { criarSupabase, salvarProdutos } = await import('./scraper-utils.js')
  const destino = process.env.NEXT_PUBLIC_SUPABASE_URL
  const host = destino ? new URL(destino).host : ''
  if (!host || host !== process.env.AGUANTE_PASSADO_STAGING_HOST
    || host === 'xgtnnpxsnkauejvqytty.supabase.co'
    || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Modo de gravação exige host de homologação confirmado e chave de serviço.')
  }
  const supabase = criarSupabase()
  const { data: fonte, error } = await supabase.from('fontes')
    .select('id,nome,url,ativa,visivel_site').eq('nome', FONTE_NOME).maybeSingle()
  if (error) throw new Error('Falha ao consultar fonte: ' + error.message)
  await sincronizarCatalogo(supabase, fonte, catalogo, salvarProdutos)
}

async function main(args) {
  if (args.some(arg => !['--apply', '--dry-run', '--json'].includes(arg))
    || (args.includes('--apply') && (args.includes('--dry-run') || args.includes('--json')))) {
    throw new Error('Uso: node scraper-passadodofutebol.js [--dry-run [--json] | --apply]')
  }
  const catalogo = await coletarCatalogo()
  if (args.includes('--json')) {
    console.log(JSON.stringify(catalogo, null, 2))
  } else {
    console.log(JSON.stringify({ total: catalogo.total, ...catalogo.totais }))
    if (args.includes('--apply')) {
      await aplicar(catalogo)
      console.log('Sincronização de homologação concluída.')
    } else {
      for (const p of catalogo.produtos.slice(0, 5)) {
        console.log(p.titulo + ' — ' + p.clube + ' — R$ ' + p.preco.toFixed(2))
      }
      console.log('Prévia: sem conexão com o Supabase e sem alterações no banco.')
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}

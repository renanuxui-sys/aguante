import { registrarFonte, salvarProdutos, relatorioFinal } from './scraper-utils.js'

const TAMANHO_LOTE = 100

async function buscarFonte(supabase, FONTE_NOME) {
  const { data, error } = await supabase.from('fontes').select('id,ativa').eq('nome', FONTE_NOME).maybeSingle()
  if (error) throw new Error(`Erro ao consultar fonte: ${error.message}`)
  return data
}

export async function sincronizarCatalogo(supabase, produtos, { nome: FONTE_NOME, url: BASE_URL }, { salvar = salvarProdutos } = {}) {
  if (!produtos.length) throw new Error('Catálogo vazio; sincronização cancelada.')
  const fonte = await buscarFonte(supabase, FONTE_NOME)
  if (fonte?.ativa === false) {
    console.log('⏸️ Fonte inativa no CMS. Scraping ignorado.')
    return
  }
  await registrarFonte(supabase, FONTE_NOME, BASE_URL)
  if (!await buscarFonte(supabase, FONTE_NOME)) throw new Error('Não foi possível cadastrar a fonte.')

  // Guarda os IDs antes do upsert para retirar apenas os anúncios ausentes.
  const encontrados = new Set(produtos.map(p => p.link_original))
  const ausentes = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabase.from('produtos').select('id,link_original')
      .eq('fonte_nome', FONTE_NOME).eq('ativo', true).order('id').range(inicio, inicio + 999)
    if (error) throw new Error(`Erro ao consultar catálogo atual: ${error.message}`)
    ausentes.push(...data.filter(p => !encontrados.has(p.link_original)).map(p => p.id))
    if (data.length < 1000) break
  }

  for (let i = 0; i < produtos.length; i += TAMANHO_LOTE) {
    const lote = produtos.slice(i, i + TAMANHO_LOTE)
    if (await salvar(supabase, lote) !== lote.length) {
      throw new Error('Falha ao salvar produtos; anúncios anteriores não foram desativados.')
    }
  }
  const agora = new Date().toISOString()
  for (let i = 0; i < ausentes.length; i += TAMANHO_LOTE) {
    const { error } = await supabase.from('produtos')
      .update({ ativo: false, inactivated_at: agora, updated_at: agora })
      .eq('fonte_nome', FONTE_NOME).in('id', ausentes.slice(i, i + TAMANHO_LOTE))
    if (error) throw new Error(`Erro ao desativar ausentes: ${error.message}`)
  }
  console.log(`✅ ${produtos.length} camisas salvas; ${ausentes.length} anúncios ausentes desativados.`)
  await relatorioFinal(supabase, FONTE_NOME)
}

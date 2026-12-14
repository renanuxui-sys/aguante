import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BASE_URL, FONTE_NOME, coletarCatalogo, converterProduto, sincronizarCatalogo,
} from './scraper-passadodofutebol.js'

const item = (attrs = {}) => ({
  title: 'Camisa III Barcelona 2003-04 GG',
  handle: 'camisa-iii-barcelona-2003-04-gg',
  product_type: 'Futbol Club Barcelona',
  tags: [],
  images: [{ src: 'https://cdn.shopify.com/p.jpg' }],
  variants: [{ price: '899.90', available: true }],
  ...attrs,
})

test('normaliza clube, ano, link e menor preço disponível em reais', () => {
  const p = converterProduto(item({
    variants: [{ price: '10', available: false }, { price: '899.90', available: true }, { price: '950', available: true }],
  })).produto
  assert.equal(p.clube, 'Barcelona')
  assert.equal(p.ano, '2003')
  assert.equal(p.preco, 899.90)
  assert.equal(p.link_original, BASE_URL + '/products/camisa-iii-barcelona-2003-04-gg')
})

test('distingue esgotada, reedição marcada e peça que requer revisão', () => {
  assert.equal(converterProduto(item({ variants: [{ available: false }] })).status, 'esgotada')
  assert.equal(converterProduto(item({ title: 'Camisa Barcelona 1992 Reedição' })).status, 'reedicao')
  assert.equal(converterProduto(item({ tags: ['Réplica'] })).status, 'reedicao')
  assert.equal(converterProduto(item({ product_type: 'Clube ainda não mapeado' })).status, 'revisar')
  assert.equal(converterProduto(item({ title: 'Agasalho original 2003' })).status, 'fora_do_escopo')
})

test('recusa dados de estoque, preço, URL ou imagem suspeitos', () => {
  assert.throws(() => converterProduto(item({ variants: [{ price: '99.99' }] })), /Disponibilidade/)
  assert.throws(() => converterProduto(item({ variants: [{ available: true, price: '0' }] })), /Preço/)
  assert.throws(() => converterProduto(item({ handle: '../invalid' })), /identificador/)
  assert.throws(() => converterProduto(item({ images: [{ src: 'http://exemplo.com/p.jpg' }] })), /HTTPS/)
})

const pagina = { products: Array.from({ length: 25 }, (_, i) => item({ handle: 'camisa-' + i })) }
const pausar = async () => {}

test('percorre múltiplas páginas e separa estoque confirmado', async () => {
  const buscadas = []
  const r = await coletarCatalogo({
    pausar, buscar: async n => {
      buscadas.push(n)
      return n === 1 ? pagina : { products: [item({ variants: [{ available: false }] })] }
    },
  })
  assert.deepEqual(buscadas, [1, 2])
  assert.equal(r.total, 26)
  assert.equal(r.produtos.length, 25)
  assert.equal(r.esgotados.length, 1)
})

test('interrompe sem snapshot gravável em HTTP, catálogo vazio, página repetida ou limite', async () => {
  await assert.rejects(coletarCatalogo({ pausar, buscar: async n => {
    if (n === 1) return pagina
    throw new Error('HTTP 503')
  } }), /HTTP 503/)
  await assert.rejects(coletarCatalogo({ pausar, buscar: async () => ({ products: [] }) }), /Nenhuma camisa/)
  await assert.rejects(coletarCatalogo({ pausar, buscar: async () => pagina }), /Produto repetido/)
  await assert.rejects(coletarCatalogo({ pausar, buscar: async () => pagina, maxPaginas: 1 }), /Limite/)
  await assert.rejects(coletarCatalogo({ pausar, buscar: async () => ({ error: 'não disponível' }) }), /Estrutura/)
})

const fonte = { id: 'staging', nome: FONTE_NOME, url: BASE_URL, ativa: true, visivel_site: false }
const vendidos = [BASE_URL + '/products/camisa-vendida']
const catalogo = { produtos: [converterProduto(item()).produto], esgotados: vendidos }

function simularBanco(existentes = []) {
  const operacoes = []
  const supabase = { from(tabela) {
    assert.equal(tabela, 'produtos')
    return {
      select: () => ({ in: async () => ({ data: existentes, error: null }) }),
      update: valores => {
        const filtros = []
        const query = {
          eq: (...args) => { filtros.push(args); return query },
          in: async (...args) => {
            operacoes.push({ valores, filtros, selecionados: args })
            return { error: null }
          },
        }
        return query
      },
    }
  } }
  return { operacoes, supabase }
}

test('piloto rejeita fonte pública e colisão com outro lojista', async () => {
  const inesperado = () => { throw new Error('Não deveria salvar') }
  await assert.rejects(sincronizarCatalogo({}, { ...fonte, visivel_site: true }, catalogo, inesperado), /não visível/)
  const bd = simularBanco([{ fonte_id: 'outra', fonte_nome: 'Outra loja' }])
  await assert.rejects(sincronizarCatalogo(bd.supabase, fonte, catalogo, inesperado), /outra fonte/)
  assert.equal(bd.operacoes.length, 0)
})

test('falha de gravação não desativa anúncios; sucesso desativa só links confirmados desta fonte', async () => {
  const bd = simularBanco()
  await assert.rejects(sincronizarCatalogo(bd.supabase, fonte, catalogo, async () => 0), /não foram desativados/)
  assert.equal(bd.operacoes.length, 0)
  await sincronizarCatalogo(bd.supabase, fonte, catalogo, async (_, lote) => {
    assert.equal(lote[0].fonte_id, fonte.id)
    return lote.length
  })
  assert.equal(bd.operacoes.length, 1)
  assert.equal(bd.operacoes[0].valores.ativo, false)
  assert.deepEqual(bd.operacoes[0].filtros, [['fonte_id', fonte.id], ['fonte_nome', FONTE_NOME], ['ativo', true]])
  assert.deepEqual(bd.operacoes[0].selecionados, ['link_original', vendidos])
})

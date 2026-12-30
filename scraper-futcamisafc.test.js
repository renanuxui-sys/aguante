import assert from 'node:assert/strict'
import test from 'node:test'
import { LOJA, ehCamisa, identificarEquipe, anoCamisa, coletar, montarCatalogo } from './scraper-futcamisafc.js'

test('filtra camisas em títulos sem a palavra camisa e exclui peças não elegíveis', () => {
  for (const [titulo, desc] of [
    ['Bahia Torcedor Home 2025 #10 (G)', ''],
    ['Vasco da Gama Kappa 1996 Autografada (G)', ''],
    ['Atlético Mineiro I 2022', ''],
    ['Nashville/USA 2024/25', ''],
    ['Loud SC 2026', 'Camisa esportiva'],
  ]) assert.equal(ehCamisa(titulo, desc), true, titulo)
  for (const titulo of ['Meião III Flamengo 2025', 'Chaveiros de times', 'Blusão Nike Corinthians (G)',
    'Regata Basquete Figueirense (G)', 'Jaqueta AC Mantova (G)', 'Botafogo Polo Topper (G)',
    'Caneca (M)', 'Camiseta Flamengo Cristo Redentor (G)']) {
    assert.equal(ehCamisa(titulo, 'Camisa'), false, titulo)
  }
})

test('distingue clubes homônimos, nomes de países e patrocinadores', () => {
  const clubes = [
    { clube: 'Brasil', termos: ['brasil'] },
    { clube: 'Gama', termos: ['gama'] },
    { clube: 'Vasco', termos: ['vasco'] },
    { clube: 'Juventus', termos: ['juventus'] },
    { clube: 'Itália', termos: ['ita', 'italia'] },
    { clube: 'Coreia do Sul', termos: ['coreia do sul'] },
    { clube: 'Celta de Vigo', termos: ['celta'] },
    { clube: 'Internacional', termos: ['internacional'] },
    { clube: 'Sport Recife', termos: ['sport'] },
    { clube: 'Defensor Sporting', termos: ['sporting', 'defensor sporting'] },
  ]
  const casos = [
    ['Sport Recife Treino Adidas (G)', 'Sport Recife'],
    ['Sporting Lisboa/POR 2013/14', 'Sporting CP'],
    ['Defensor Sporting 2012', 'Defensor Sporting'],
    ['Sport Boys 2012', 'Sport Boys'],
    ['Juventus da Mooca Supporter 3D (GG)', 'Juventus da Mooca'],
    ['Juventus/ITA 2025/26', 'Juventus'],
    ['Vasco da Gama 1996', 'Vasco'],
    ['Gama-DF treino', 'Gama'],
    ['Brasil de Pelotas/RS treino', 'Brasil de Pelotas'],
    ['Ulsan Hyundai/Coréia do Sul 2012/13', 'Ulsan Hyundai'],
    ['Internacional Topper 2000 Celta (GG)', 'Internacional'],
    ['Brasil 2002', 'Brasil'],
  ]
  for (const [titulo, esperado] of casos) assert.equal(identificarEquipe(titulo, clubes), esperado, titulo)
})

test('usa a temporada anunciada, inclusive 16/17; não inventa ano', () => {
  for (const [titulo, ano] of [['Inter de Milão III 16/17 (M)', '2016'], ['Flamengo 1995', '1995'],
    ['Goiás 2022/23', '2022'], ['Brasil 99/00', '1999'], ['Gremio treino (M/GG)', null],
    ['Inter Miami 12/34', null]]) assert.equal(anoCamisa(titulo), ano)
})

function cartao(id, name, availability = 'InStock', price = '249.90') {
  const p = { '@type': 'Product', name, image: 'https://example.com/foto.jpg',
    offers: { url: LOJA.url + '/produtos/' + id + '/', price, priceCurrency: 'BRL',
      availability: 'https://schema.org/' + availability } }
  return '<div class="js-item-product"></div><script type="application/ld+json">' + JSON.stringify(p) + '</script>'
}
function pagina(total, ...cards) {
  return '<script>LS.productsCount = ' + total + '; productsPerPage: 3</script><div class="js-product-table">' + cards.join('') + '</div>'
}
const esperar = async () => {}

test('coleta páginas completas, preserva títulos iguais distintos, preço e origem', async () => {
  const titulo = 'Internacional 2000 (GG)'
  const paginas = [pagina(5, cartao('a', titulo), cartao('b', 'Meião 2025'), cartao('c', titulo, 'OutOfStock')), pagina(5, cartao('d', titulo), cartao('e', 'Real Madrid 2024 (M)', 'InStock', '0'))]
  const produtos = await coletar({ ler: url => paginas[Number(new URL(url).searchParams.get('page')) - 1], esperar })
  const lista = montarCatalogo(produtos, [{ clube: 'Internacional', termos: ['internacional'] }])
  assert.deepEqual(lista.map(p => p.link_original), [LOJA.url + '/produtos/a/', LOJA.url + '/produtos/d/'])
  assert.equal(lista[0].preco, 249.9)
  assert.equal(lista[0].clube, 'Internacional')
  assert.equal(lista[0].ano, '2000')
  assert.equal(lista[0].fonte_nome, LOJA.nome)
})

test('falha antes de sincronizar se catálogo estiver parcial, repetido ou vazio', async () => {
  const p = pagina(4, cartao('a', 'Internacional 2000 (G)'), cartao('b', 'Grêmio 2001 (G)'), cartao('c', 'Coritiba 2020 (M)'))
  const casos = [
    () => pagina(4, cartao('a', 'Internacional 2000 (G)')),
    url => new URL(url).searchParams.get('page') === '1' ? p : pagina(4, cartao('a', 'Internacional 2000 (G)')),
    () => pagina(1, cartao('a', 'Camisa 2000 (G)', 'SoldOut')),
  ]
  for (const ler of casos) await assert.rejects(coletar({ ler, esperar }))
})

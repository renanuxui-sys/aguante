import test from 'node:test'
import assert from 'node:assert/strict'
import { extrairProduto, coletar, linkProduto } from './scraper-educamisas.js'
const link = 'https://www.educamisas.com.br/camisa/p'
const html = offers => `<script type="application/ld+json">${JSON.stringify({'@type':'Product',name:'Camisa Santos 2010',image:['https://example.com/a.jpg'],offers})}</script>`
test('preço integral só das variantes em estoque', () => {
  const p = extrairProduto(html([{price:10,priceCurrency:'BRL',availability:'https://schema.org/OutOfStock'},{price:350,priceCurrency:'BRL',availability:'https://schema.org/InStock'}]),link)
  assert.equal(p.preco,350)
  assert.equal(extrairProduto(html([{availability:'https://schema.org/OutOfStock'}]),link),null)
  assert.throws(()=>extrairProduto(html([{price:350}]),link),/Estoque desconhecido/)
  assert.throws(()=>linkProduto('https://example.com/camisa/p'),/inválido/)
})
test('coleta incompleta falha antes de consultar detalhes ou salvar', async () => {
  const ler = async url => url.includes('/count?') ? JSON.stringify({data:{total:'2',total_pages:1}}) : JSON.stringify({data:[{id:1,blocked_sale:false,name:'Camisa',url:link}]})
  await assert.rejects(coletar({ler,esperar:async()=>{}}),/Coleta incompleta/)
})

import { cookies } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { validarSessaoAdmin } from '@/lib/admin-auth'
import { criarSupabaseAdmin } from '@/lib/supabase-admin'
import styles from './usuarios.module.css'

const porPagina = 50
const dataCadastro = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
})

async function consultarUsuarios(pagina: number) {
  const supabase = criarSupabaseAdmin()
  const { data, error } = await supabase.auth.admin.listUsers({ page: pagina, perPage: porPagina })
  if (error) throw error

  const contas = data.users.filter(conta => !conta.is_anonymous && !conta.deleted_at)
  const nomes = new Map<string, string | null>()
  let erroPerfis = false
  if (contas.length) {
    const perfis = await supabase.from('profiles').select('id, display_name').in('id', contas.map(conta => conta.id))
    // Ambientes anteriores à criação de profiles guardam o nome apenas no cadastro.
    erroPerfis = Boolean(perfis.error && perfis.error.code !== 'PGRST205' && perfis.error.code !== '42P01')
    for (const perfil of perfis.data ?? []) nomes.set(perfil.id, perfil.display_name)
  }

  const usuarios = contas.map(conta => {
    const nomeCadastro = conta.user_metadata?.full_name ?? conta.user_metadata?.name
    const nome = nomes.has(conta.id) ? nomes.get(conta.id) : nomeCadastro
    return {
      id: conta.id,
      nome: typeof nome === 'string' && nome.trim() ? nome.trim() : '—',
      email: conta.email,
      criadoEm: conta.created_at,
      confirmado: Boolean(conta.email_confirmed_at),
    }
  })
  return {
    usuarios,
    erroPerfis,
    foraDaLista: pagina > 1 && data.users.length === 0,
    temProxima: data.total > 0 ? pagina * porPagina < data.total : data.users.length === porPagina,
  }
}

export default async function UsuariosCadastrados({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const sessao = (await cookies()).get('admin_session')?.value
  if (!validarSessaoAdmin(sessao)) redirect('/admin/login')

  const valor = Number((await searchParams).pagina)
  const pagina = Number.isSafeInteger(valor) && valor > 0 ? valor : 1
  const resultado = await consultarUsuarios(pagina).catch(() => null)
  if (resultado?.foraDaLista) redirect('/admin/usuarios')

  return (
    <section className={styles.secao}>
      <h1>Usuários cadastrados</h1>
      <p className={styles.descricao}>Contas criadas na Aguante.</p>
      {!resultado ? (
        <p className={styles.aviso} role="alert">Não foi possível consultar as contas. Tente novamente em instantes.</p>
      ) : (
        <>
          {resultado.erroPerfis && <p role="status">Não foi possível consultar os nomes de perfil. Exibindo os dados do cadastro.</p>}
          <div className={styles.tabela}>
            <table aria-label="Contas cadastradas na Aguante">
              <thead><tr>
                <th scope="col">Nome</th><th scope="col">E-mail</th>
                <th scope="col">Cadastrado em</th><th scope="col">Confirmação do e-mail</th>
              </tr></thead>
              <tbody>
                {resultado.usuarios.map(usuario => (
                  <tr key={usuario.id}>
                    <td>{usuario.nome}</td><td>{usuario.email || '—'}</td>
                    <td><time dateTime={usuario.criadoEm}>{dataCadastro.format(new Date(usuario.criadoEm))}</time></td>
                    <td>{usuario.confirmado ? 'Confirmado' : 'Pendente'}</td>
                  </tr>
                ))}
                {!resultado.usuarios.length && <tr><td colSpan={4}>Nenhuma conta encontrada{pagina > 1 || resultado.temProxima ? ' nesta página' : ''}.</td></tr>}
              </tbody>
            </table>
          </div>
          {(pagina > 1 || resultado.temProxima) && (
            <nav className={styles.paginacao} aria-label="Páginas de usuários">
              <span>Página {pagina}</span>
              {pagina > 1 && <Link prefetch={false} href={`?pagina=${pagina - 1}`}>← Anterior</Link>}
              {resultado.temProxima && <Link prefetch={false} href={`?pagina=${pagina + 1}`}>Próxima →</Link>}
            </nav>
          )}
        </>
      )}
    </section>
  )
}

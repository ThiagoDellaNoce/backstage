// O que dizer a quem tentou entrar e não pode. Regras puras (testes: tests/js/login.test.mjs).

const FALE = 'Se for engano, fale com';
const DO_PEDIDO = {
  pendente: (email) => ['info', `Pedido de acesso enviado para a conta ${email}. Assim que o planejamento liberar, é só entrar de novo.`],
  recusado: (email) => ['erro', `O planejamento recusou o acesso da conta ${email}. ${FALE} eles.`],
  revogado: (email) => ['erro', `O acesso da conta ${email} foi revogado. ${FALE} o planejamento.`],
  ativo: () => ['info', 'Seu acesso acabou de ser liberado. Entre de novo.'],
};

/** motivo: o de usuarioAtual() (js/auth.js); pedido: situação do pedido de acesso, quando existe. Devolve { tipo, texto }. */
export function avisoDoLogin({ motivo, email }, pedido) {
  const [tipo, texto] = motivo === 'dominio' ? ['erro', `A conta ${email} não é da EXP. Entre com uma conta @exp.rec.br.`]
    : motivo !== 'nao_cadastrado' ? ['erro', 'Não foi possível conferir seu cadastro agora. Tente de novo em instantes.']
      : DO_PEDIDO[pedido]?.(email) ?? ['erro', `A conta ${email} ainda não tem acesso ao Backstage. Peça o cadastro ao gestor ou ao planejamento.`];
  return { tipo, texto };
}

/** Erro que o Google ou o Supabase põem no endereço (?… ou #…) na volta do login; null se não houve. */
export function erroDaVolta({ search, hash }) {
  const p = new URLSearchParams(`${search}&${hash.slice(1)}`);
  return p.get('error') ? { tipo: 'erro', texto: p.get('error_description') || 'O login foi cancelado.' } : null;
}

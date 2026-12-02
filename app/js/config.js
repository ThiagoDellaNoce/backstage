// Configuração pública do Supabase (pode ir para o GitHub: a segurança está no RLS).
// Pegue em Supabase → Project Settings → API. NUNCA coloque a service_role aqui.
export const SUPABASE_URL = 'https://yhholpjhwvkvmmgewxjz.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_a5fwKvg8Q5PNdx-JGrSSYA_yJkb-INQ';

// Só contas deste domínio entram.
export const DOMINIO_PERMITIDO = 'exp.rec.br';

// Sistema de pagamentos atual da EXP (Apps Script): a tarefa "Gere a solicitação de pagamento" leva para lá.
export const PAGAMENTOS_URL = 'https://script.google.com/a/macros/exp.rec.br/s/AKfycbyA5R6H9rPgSjq2WiKiHLlW2pMHid-fFM11Eq_SaurpP196nnfWoj7r2O4ZLe-i_O92/exec';

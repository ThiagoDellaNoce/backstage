// Campos de formulário ligados a um objeto, gravados juntos no botão da tela: <CampoForm nome="contato" rotulo="Contato" form={form} />
import { useId, useState } from 'react';

/** Valores do formulário: { v, mudar(nome, valor), trocar(valores), travado }. */
export function useForm(inicial, travado = false) {
  const [v, setV] = useState(inicial);
  return { v, travado, trocar: setV, mudar: (nome, valor) => setV((x) => ({ ...x, [nome]: valor })) };
}

/** tipo: 'texto' (padrão), 'area', 'escolha' (com opcoes [[valor, nome, travada?]] e vazio) ou um type de <input>. O resto vai para o campo. */
export function CampoForm({ form, nome, rotulo, tipo = 'texto', largo, opcoes, vazio, dica, id: fixo, ...resto }) {
  const gerado = useId(), id = fixo ?? gerado;
  const liga = { id, value: form.v[nome] ?? '', disabled: form.travado, onChange: (e) => form.mudar(nome, e.target.value), ...resto };
  return (
    <div className={`campo${largo ? ' largo' : ''}`}>
      <label htmlFor={id}>{rotulo}</label>
      {tipo === 'area' ? <textarea rows={2} {...liga} />
        : tipo === 'escolha' ? <select {...liga}>{vazio && <option value="">{vazio}</option>}{opcoes.map(([v, t, travada]) => <option key={v} value={v} disabled={travada}>{t}</option>)}</select>
          : <input type={tipo === 'texto' ? undefined : tipo} {...liga} />}
      {dica && <span className="dica">{dica}</span>}
    </div>
  );
}
/** Texto digitado, sem espaços nas pontas; vazio vira null. */
export const textoOuNulo = (v) => String(v ?? '').trim() || null;

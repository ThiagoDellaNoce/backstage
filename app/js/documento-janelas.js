// Janelas da Documentação: editar um documento e adicionar outro ao evento. Não gravam: devolvem o que foi escolhido.
import { diasEntre, dx, esc, somarDias } from './util.js';
import { abrirJanela } from './janela.js';

const rodape = (sim, antes = '') => `${antes}<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${sim}</button>`;
const opcoes = (lista, atual) => lista.map(([v, nome]) => `<option value="${v}"${v === atual ? ' selected' : ''}>${esc(nome)}</option>`).join('');
const campo = (id, rotulo, controle, { largo = '', dica = '' } = {}) => `<div class="campo${largo && ' largo'}"><label for="${id}">${rotulo}</label>${controle}${dica}</div>`;

/**
 * @param doc     documento
 * @param ctx     { nome, dataEvento, status: [[valor, nome]], usuarios: [[id, nome]], outros: [[id, nome]] (os que ele pode esperar), formaCiclo(outroId) }
 * @returns {Promise<object|'apagar'|undefined>} os campos para gravar
 */
export function janelaDocumento(doc, { nome, dataEvento, status, usuarios, outros, formaCiclo }) {
  const prazo = doc.prazo_dia_relativo != null ? somarDias(dataEvento, doc.prazo_dia_relativo) : '';
  const vistoria = doc.vistoria_em ? new Date(doc.vistoria_em) : null;
  const vistoriaLocal = vistoria ? new Date(vistoria - vistoria.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
  const entrada = (id, name, valor, resto = '') => `<input id="${id}" name="${name}" value="${esc(valor ?? '')}" ${resto}>`;
  return abrirJanela({
    titulo: `Editar ${nome}`,
    rodape: rodape('Salvar', '<button type="button" class="btn btn-ghost" data-pode="apagar" data-apagar style="margin-right:auto;color:var(--danger)">Apagar</button>'),
  }, (corpo, fechar, janela) => {
    corpo.innerHTML = `<div class="form-grid">
      ${campo('e-st', 'Status', `<select id="e-st" name="status">${opcoes(status, doc.status)}</select>`)}
      ${campo('e-prot', 'Protocolo', entrada('e-prot', 'protocolo', doc.protocolo))}
      ${campo('e-prazo', 'Prazo', entrada('e-prazo', 'prazo', prazo, 'type="date"'), { dica: `<span class="dica" id="e-prazo-dx">${prazo ? dx(doc.prazo_dia_relativo) : 'Guardado como D-x: acompanha a data do evento.'}</span>` })}
      ${campo('e-sol', 'Solicitado em', entrada('e-sol', 'data_solicitacao', doc.data_solicitacao, 'type="date"'))}
      ${campo('e-emi', 'Emitido em', entrada('e-emi', 'data_emissao', doc.data_emissao, 'type="date"'))}
      ${campo('e-val', 'Validade', entrada('e-val', 'validade', doc.validade, 'type="date"'))}
      ${campo('e-vis', 'Vistoria', entrada('e-vis', 'vistoria_em', vistoriaLocal, 'type="datetime-local"'))}
      ${campo('e-resp', 'Responsável', `<select id="e-resp" name="responsavel_id"><option value="">—</option>${opcoes(usuarios, doc.responsavel_id)}</select>`)}
      ${campo('e-dep', 'Depende de', `<select id="e-dep" name="depende_de_id"><option value="">— (nenhum)</option>${opcoes(outros, doc.depende_de_id)}</select>`, { largo: true })}
      ${campo('e-desc', 'Descrição', entrada('e-desc', 'descricao', doc.descricao, 'placeholder="Ex.: AVCB do palco principal"'), { largo: true })}
    </div><div class="msg msg-erro" id="e-erro" hidden></div>`;
    const valor = (n) => corpo.querySelector(`[name="${n}"]`).value.trim() || null;
    const dias = () => (valor('prazo') ? diasEntre(dataEvento, valor('prazo')) : null);
    corpo.querySelector('#e-prazo').addEventListener('input', () => { corpo.querySelector('#e-prazo-dx').textContent = dias() === null ? 'Sem prazo' : dx(dias()); });
    janela.querySelector('[data-nao]').addEventListener('click', () => fechar());
    janela.querySelector('[data-apagar]').addEventListener('click', () => {
      if (confirm(`Apagar ${nome} deste evento? Os dados dele são perdidos.`)) fechar('apagar');
    });
    janela.querySelector('[data-sim]').addEventListener('click', () => {
      const esperar = valor('depende_de_id') && Number(valor('depende_de_id'));
      if (esperar && formaCiclo(esperar)) {
        const erro = corpo.querySelector('#e-erro');
        erro.textContent = 'Essa dependência faria um documento depender dele mesmo.'; erro.hidden = false;
        return;
      }
      fechar({
        status: valor('status'), protocolo: valor('protocolo'), prazo_dia_relativo: dias(),
        data_solicitacao: valor('data_solicitacao'), data_emissao: valor('data_emissao'), validade: valor('validade'),
        vistoria_em: valor('vistoria_em') && new Date(valor('vistoria_em')).toISOString(),
        responsavel_id: valor('responsavel_id'), depende_de_id: esperar, descricao: valor('descricao'),
      });
    });
  });
}

/**
 * tipos: [[id, nome]] que o evento ainda não tem; criaTipo: pode cadastrar um tipo novo.
 * @returns {Promise<{tipo: number}|{novo: string}|undefined>}
 */
export function janelaNovoDocumento({ tipos, criaTipo }) {
  return abrirJanela({ titulo: 'Novo documento', rodape: rodape('Adicionar') }, (corpo, fechar, janela) => {
    corpo.innerHTML = `${tipos.length
      ? campo('n-tipo', 'Tipo de documento', `<select id="n-tipo">${opcoes(tipos)}${criaTipo ? '<option value="__novo">+ Novo tipo…</option>' : ''}</select>`)
      : `<div class="muted">Todos os tipos cadastrados já estão neste evento.${criaTipo ? '' : ' Peça ao gestor ou ao planejamento para cadastrar um tipo novo.'}</div>`}
      ${criaTipo ? `<div class="campo" id="n-novo-box"${tipos.length ? ' hidden' : ''}><label for="n-novo">Nome do novo tipo</label><input id="n-novo" placeholder="Ex.: Vigilância Sanitária"><span class="dica">Fica disponível para todos os eventos.</span></div>` : ''}`;
    const lista = corpo.querySelector('#n-tipo');
    lista?.addEventListener('change', () => { corpo.querySelector('#n-novo-box').hidden = lista.value !== '__novo'; });
    janela.querySelector('[data-nao]').addEventListener('click', () => fechar());
    janela.querySelector('[data-sim]').addEventListener('click', () => {
      if (lista && lista.value !== '__novo') return fechar({ tipo: Number(lista.value) });
      const novo = corpo.querySelector('#n-novo')?.value.trim();
      if (novo) fechar({ novo });
    });
  });
}

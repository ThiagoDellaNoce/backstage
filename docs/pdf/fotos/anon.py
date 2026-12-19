# Faz a versão de exemplo dos dados (para o PDF e a apresentação, que podem circular):
# troca nomes de evento, fornecedores, atrações, pessoas e e-mails e multiplica os valores em R$ por um fator fixo.
import json, re, sys

FATOR = 0.87
D = json.load(open('dados.json'))
RPC = json.load(open('rpc.json'))

DINHEIRO = {'item_valor', 'item_valor_estimado', 'item_valor_unitario', 'preco_unitario', 'valor', 'valor_estimado', 'valor_estimado_ref',
            'valor_final', 'valor_manual', 'valor_normal', 'valor_pne', 'valor_total', 'valor_unit', 'valor_unit_normal', 'valor_unit_pne',
            'valor_unitario', 'ultimo_valor', 'valor_ultimo', 'custo_unitario', 'custo'}

troca = {}
# eventos: "Evento 1", "Evento 2"… (e o local)
for i, e in enumerate(sorted(D['eventos'], key=lambda x: x['data_evento'] or ''), 1):
    troca[e['nome']] = f'Evento Exemplo {i}'
    if e.get('local'): troca[e['local']] = 'Arena Exemplo'
# atrações
for i, a in enumerate(sorted({x['nome'] for x in D['atracoes']}, key=str.lower)):
    troca[a] = f'Atração {chr(65 + i)}'
# pessoas (usuários da EXP): o Della fica; os outros viram nomes genéricos (nome completo e primeiro nome)
GEN = ['Rafael', 'Bruno', 'Carlos', 'Marina', 'Paulo', 'Lúcia', 'André', 'Júlia', 'Pedro', 'Sofia']
k = 0
for u in sorted(D['usuarios'], key=lambda x: x['nome']):
    if u['nome'].lower().startswith('della'): continue
    troca[u['nome']] = GEN[k % len(GEN)] + (' Lima' if ' ' in u['nome'] else ''); troca[u['nome'].split()[0]] = GEN[k % len(GEN)]; k += 1
# termos a mais (apelidos, variações do nome do evento): nomes-extras.json = {"termo": "troca"}, fora do git
try: troca.update(json.load(open('nomes-extras.json')))
except FileNotFoundError: pass
# fornecedores (todos os nomes, do cadastro e digitados na planilha)
nomes = {x['nome'] for x in D['fornecedores']} | {x.get('fornecedor_nome') for x in D['planilha_itens'] if x.get('fornecedor_nome')}
nomes = sorted(n for n in nomes if n and n not in troca and n.lower() not in ('exp produções', 'exp producoes'))
for i, n in enumerate(sorted(nomes, key=str.lower), 1):
    troca[n] = f'Fornecedor {i:02d}'
for h in D['hoteis']:
    troca[h['nome']] = 'Hotel Exemplo'

ordem = sorted(troca, key=len, reverse=True)
padrao = re.compile('|'.join(r'(?<![\wÀ-ÿ])' + re.escape(k) + r'(?![\wÀ-ÿ])' for k in ordem), re.I)
mapa = {k.lower(): v for k, v in troca.items()}
emails = {}
def email(m):
    e = m.group(0).lower()
    if e.startswith('thiago') or e.startswith('della'): return 'della@exp.rec.br'
    emails.setdefault(e, f'pessoa{len(emails) + 1}@exp.rec.br'); return emails[e]

def moeda(m):
    v = float(m.group(1).replace('.', '').replace(',', '.')) * FATOR
    s = f'{v:,.2f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
    return 'R$ ' + s

def texto(s):
    s = padrao.sub(lambda m: mapa[m.group(0).lower()], s)
    s = re.sub(r'[\w.+-]+@exp\.rec\.br', email, s)
    s = re.sub(r'R\$ ?([\d.]+,\d{2})', moeda, s)
    return s

def anda(x, chave=None):
    if isinstance(x, dict): return {k: anda(v, k) for k, v in x.items()}
    if isinstance(x, list): return [anda(v, chave) for v in x]
    if isinstance(x, str): return texto(x)
    if isinstance(x, (int, float)) and not isinstance(x, bool) and chave in DINHEIRO: return round(x * FATOR, 2)
    if chave == 'total' and isinstance(x, (int, float)): return x   # unidades (banheiros, estoque); forração tratada abaixo
    return x

for r in D['mem_forracao']:
    if isinstance(r.get('total'), (int, float)): r['total'] = round(r['total'] * FATOR, 2)
for r in D['eventos']:
    r['contratante'] = 'Cliente Exemplo'
    if r.get('local'): r['local'] = 'Arena Exemplo'
for r in D['usuarios'] + D.get('acesso_pedidos', []):
    if r.get('email') and not r['email'].startswith('thiago'): r['telefone'] = None if 'telefone' in r else r.get('telefone')
for r in D['fornecedores']:
    for k in ('cnpj', 'pix', 'telefone', 'email', 'dados_bancarios', 'contato'):
        if r.get(k): r[k] = {'cnpj': '00.000.000/0001-00', 'pix': 'chave PIX', 'telefone': '(34) 99999-0000', 'email': 'contato@fornecedor.com.br',
                             'dados_bancarios': 'Banco · agência · conta', 'contato': 'Contato'}[k]
DD = anda(D); RR = anda(RPC)
json.dump(DD, open('dados-demo.json', 'w'), ensure_ascii=False)
json.dump(RR, open('rpc-demo.json', 'w'), ensure_ascii=False)
json.dump(sorted(troca), open('nomes-reais.json', 'w'), ensure_ascii=False)
print('ok', len(troca), 'nomes trocados')

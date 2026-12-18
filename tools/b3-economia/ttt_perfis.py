#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""TTT Beta 3.0 - Rework economico fundador (capital 40.000, salarios 2.000-5.000, sem teto, perfis A-D).

Ferramenta de PESQUISA. Nao altera o jogo, o motor, o OVR nem o catalogo. Reutiliza ttt_economia.py (8e27231).
Python 3.9+ e numpy.

  python3 ttt_perfis.py --selftest
  python3 ttt_perfis.py --catalog ../catalogo-v0.2-com-agentes.json --config config-rework.json --out saida

Tudo e configuravel em config-rework.json: capital, faixas e distribuicao-alvo, limites dos perfis, calendario de pagamento,
hipoteses exploratorias (operacao) e as familias de formula salarial. O que e despesa JA DEFINIDA (salarios) fica separado
do que e HIPOTESE exploratoria (rotulado como tal).
"""
import argparse, csv, json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ttt_economia as T

DEF = {
    'capital': 40000,
    'replaced': {'north': 'N-T3-02', 'south': 'S-T3-01'},
    'round': 50, 'min': 2000, 'max': 5000,
    # faixas (limite inferior, rotulo) e distribuicao desejada (referencia, nao cota)
    'bands': [[2000, 'Economico', 0.15], [2500, 'Regular', 0.25], [3000, 'Valorizado', 0.30], [3800, 'Destaque', 0.20], [4500, 'Elite do Tier 3', 0.10]],
    # perfis: comprometimento = custo contratual da Primeira Jornada / capital
    'profiles': [['A', 'All-in Competitivo', 1.10], ['B', 'Ambicioso', 0.90], ['C', 'Equilibrado', 0.70], ['D', 'Economico', 0.0]],
    'profileSets': {'direcao': [['A', 'All-in Competitivo', 1.10], ['B', 'Ambicioso', 0.90], ['C', 'Equilibrado', 0.70], ['D', 'Economico', 0.0]],
                    'recalibrado': [['A', 'All-in Competitivo', 1.00], ['B', 'Ambicioso', 0.90], ['C', 'Equilibrado', 0.85], ['D', 'Economico', 0.0]]},
    'minProfileShare': 5.0,   # % minimo de quintetos para considerar o perfil "significativo"
    # calendario de pagamento (dia da Jornada: 01/01/2027 = dia 1; 12/03/2027 = dia 71) e fracao do salario mensal
    'schedule': [[31, 1.0, '31/01'], [59, 1.0, '28/02'], [71, 12 / 31, '12/03']],
    'hypotheses': {'operationMonthly': 2000},     # EXPLORATORIO: nao e despesa definida
    'ratio': {'ovr': 12, 'pot': 5, 'ovrRef': 54, 'potRef': 80},
    'complete': {'distinctRoles': True, 'minIgl': 1},
}
PROFILE_ORDER = ['A', 'B', 'C', 'D']


def score(a, ratio):
    ovr = sum(a['attrs']) / 8
    return ratio['ovr'] * (ovr - ratio['ovrRef']) + ratio['pot'] * (a['potential'] - ratio['potRef'])


def rnd(x, step, lo, hi):
    return np.clip(np.floor(np.asarray(x) / step + 0.5) * step, lo, hi).astype(int)


def band_shares(sal, cfg):
    edges = [b[0] for b in cfg['bands']] + [10 ** 9]
    s = np.asarray(sal)
    return [float(((s >= edges[i]) & (s < edges[i + 1])).mean()) for i in range(len(cfg['bands']))]


def l1(sh, cfg):
    return sum(abs(a - b[2]) for a, b in zip(sh, cfg['bands']))


# ---------------------------------------------------------------- familias de formula
def fit_models(cat, cfg):
    A = cat['athletes']; s = np.array([score(a, cfg['ratio']) for a in A]); lo, hi, st = cfg['min'], cfg['max'], cfg['round']
    smin, smax = float(s.min()), float(s.max()); u = (s - smin) / (smax - smin)
    models = {}
    # M1 afim bruto: reescala fixa do escore 12/5 para 2.000-5.000 (o "multiplicador fixo" que a Direcao pediu para NAO adotar sem alternativas)
    models['M1-afim-bruto'] = {'desc': 'sal = 2000 + 3000*u, u = escore normalizado (reescala fixa)', 'params': {'smin': smin, 'smax': smax},
                               'f': lambda sc, p=(smin, smax): rnd(2000 + 3000 * (sc - p[0]) / (p[1] - p[0]), st, lo, hi)}
    # M2 afim ajustado: c + k*escore, com c e k escolhidos para aproximar a distribuicao-alvo (grade)
    best = None
    for c in np.arange(2600, 3800, 25):
        for k in np.arange(5, 40, 0.5):
            sh = band_shares(rnd(c + k * s, st, lo, hi), cfg); e = l1(sh, cfg)
            if best is None or e < best[0]: best = (e, float(c), float(k))
    models['M2-afim-ajustado'] = {'desc': f'sal = {best[1]:.0f} + {best[2]:.1f}*escore (cortado em 2000-5000)', 'params': {'c': best[1], 'k': best[2]},
                                  'f': lambda sc, p=best: rnd(p[1] + p[2] * sc, st, lo, hi)}
    # M3 potencia: sal = 2000 + 3000*u^g, g ajustado
    bg = None
    for g in np.arange(0.5, 3.01, 0.05):
        sh = band_shares(rnd(2000 + 3000 * u ** g, st, lo, hi), cfg); e = l1(sh, cfg)
        if bg is None or e < bg[0]: bg = (e, float(g))
    models['M3-curva'] = {'desc': f'sal = 2000 + 3000*u^{bg[1]:.2f}, u = escore normalizado', 'params': {'g': bg[1], 'smin': smin, 'smax': smax},
                          'f': lambda sc, p=(smin, smax, bg[1]): rnd(2000 + 3000 * np.clip((sc - p[0]) / (p[1] - p[0]), 0, 1) ** p[2], st, lo, hi)}
    # M4 quantil: acerta a distribuicao por construcao (mapa por posicao); depende da populacao de 85 -> fragil a mudancas de catalogo
    cum = np.cumsum([b[2] for b in cfg['bands']]); xs = [0.0] + list(cum); edges = [b[0] for b in cfg['bands']] + [hi]
    order = np.argsort(np.argsort(s, kind='stable'), kind='stable'); r = (order + 0.5) / len(s)
    models['M4-quantil'] = {'desc': 'sal por posicao do atleta entre os 85 (interpolacao entre os limites das faixas)', 'params': {},
                            'f': lambda sc, rr=r: rnd(np.interp(rr, xs, edges), st, lo, hi)}
    return models, s


# ---------------------------------------------------------------- analise de um modelo
def classify(commit, th):
    prof = np.full(len(commit), 3)
    for i, (_, _, t) in enumerate(th): prof = np.where(commit >= t, np.minimum(prof, i), prof)
    return prof


def quint_eval(m, cfg):
    c, g = T.quintets(m)
    cm = T.complete_mask(g, {'complete': cfg['complete']})
    sched = cfg['schedule']; F = sum(x[1] for x in sched); pay = g['pay'].astype(float)
    commit = pay * F / cfg['capital']
    prof = classify(commit, cfg['profiles'])
    return c, g, cm, F, commit, prof


def first_negative(pay, cfg):
    """Indice do 1o pagamento em que o caixa fica negativo (-1 se nunca)."""
    cash = np.full(len(pay), float(cfg['capital'])); first = np.full(len(pay), -1)
    for k, (_, fr, _) in enumerate(cfg['schedule']):
        cash = cash - pay * fr
        first = np.where((first < 0) & (cash < 0), k, first)
    return first


def profile_table(prof, mask=None):
    p = prof if mask is None else prof[mask]
    return [100 * float((p == i).mean()) for i in range(4)]


def analyse_model(name, cat, cfg, sal):
    roles = sorted({a['role'] for a in cat['athletes']}); out = {'modelo': name}
    S = np.array([sal[a['id']] for a in cat['athletes']])
    out['faixas85'] = band_shares(S, cfg); out['l1_85'] = l1(out['faixas85'], cfg)
    out['sal85'] = {'min': int(S.min()), 'media': float(S.mean()), 'max': int(S.max())}
    for conf in ('north', 'south'):
        m = T.Market(cat, conf, cfg['replaced'][conf], sal, roles)
        c, g, cm, F, commit, prof = quint_eval(m, cfg)
        fb = band_shares(m.sal, cfg)
        cor = lambda a, b: float(np.corrcoef(a, b)[0, 1])
        # inversoes: atleta com OVR e potencial >= e salario menor (nao deveria existir) e dominancia (<= salario, >= OVR e pot, algo estrito)
        inv = dom = 0
        for i in range(m.n):
            for j in range(m.n):
                if i == j: continue
                if m.o8[j] >= m.o8[i] and m.pot[j] >= m.pot[i] and (m.o8[j] > m.o8[i] or m.pot[j] > m.pot[i]) and m.sal[j] < m.sal[i]: inv += 1
                if m.o8[j] >= m.o8[i] and m.pot[j] >= m.pot[i] and m.sal[j] <= m.sal[i] and (m.o8[j] > m.o8[i] or m.pot[j] > m.pot[i] or m.sal[j] < m.sal[i]): dom += 1
        ao = g['o8'] / 40
        end = cfg['capital'] - g['pay'] * F
        r = {'faixas_mercado30': fb, 'corr_ovr': cor(m.sal, m.ovr), 'corr_pot': cor(m.sal, m.pot), 'sal_mercado': [int(m.sal.min()), float(m.sal.mean()), int(m.sal.max())],
             'inversoes': inv, 'pares_dominados': dom, 'folha_min': int(g['pay'].min()), 'folha_p50': float(np.median(g['pay'])), 'folha_max': int(g['pay'].max()),
             'commit_min': float(commit.min()), 'commit_p50': float(np.median(commit)), 'commit_max': float(commit.max()),
             'perfis_livre': profile_table(prof), 'perfis_completo': profile_table(prof, cm), 'n_quintetos': len(prof), 'n_completos': int(cm.sum()),
             'n_por_perfil': [int((prof == i).sum()) for i in range(4)], 'n_por_perfil_completo': [int(((prof == i) & cm).sum()) for i in range(4)],
             'ovr_por_perfil': [[float(np.percentile(ao[prof == i], q)) if (prof == i).any() else None for q in (10, 50, 90)] for i in range(4)],
             'corr_folha_ovr_medio': cor(g['pay'], ao), 'pct_A_com_ovr_abaixo_54': 100 * float(((prof == 0) & (ao < 54)).sum() / max(1, (prof == 0).sum())),
             'pct_D_com_ovr_ao_menos_54': 100 * float(((prof == 3) & (ao >= 54)).sum() / max(1, (prof == 3).sum())),
             'pct_deficit_sem_receita': 100 * float((end < 0).mean())}
        r['conjuntos'] = {}
        for nm, th in cfg['profileSets'].items():
            pf = classify(commit, th)
            r['conjuntos'][nm] = {'limites': [x[2] for x in th], 'livre': profile_table(pf), 'completo': profile_table(pf, cm), 'n': [int((pf == i).sum()) for i in range(4)], 'n_completo': [int(((pf == i) & cm).sum()) for i in range(4)],
                                  'min_livre': min(profile_table(pf)), 'min_completo': min(profile_table(pf, cm))}
        r['sensibilidade_calendario'] = {}
        for lab, Fx in (('2 pagamentos (F=2)', 2.0), ('calendario base (F=%.3f)' % F, F), ('3 pagamentos cheios (F=3)', 3.0)):
            cx = g['pay'].astype(float) * Fx / cfg['capital']
            r['sensibilidade_calendario'][lab] = {nm: profile_table(classify(cx, th)) for nm, th in cfg['profileSets'].items()}
        # IA (mesmos principios): comprometimento, perfil e caixa
        ai = []
        for slot, lst in m.ai.items():
            pay = sum(sal[a['id']] for a in lst); cm_ = pay * F / cfg['capital']
            pi = next(i for i, (_, _, th) in enumerate(cfg['profiles']) if cm_ >= th)
            fn = int(first_negative(np.array([float(pay)]), cfg)[0])
            ai.append({'slot': slot, 'clube': T.CLUBS[slot], 'ovr': float(np.mean([sum(a['attrs']) / 8 for a in lst])), 'pot': float(np.mean([a['potential'] for a in lst])),
                       'folha': int(pay), 'custo': float(pay * F), 'comprometimento': float(cm_), 'perfil': PROFILE_ORDER[pi], 'saldo_final': float(cfg['capital'] - pay * F),
                       'receita_necessaria': float(max(0, pay * F - cfg['capital'])), 'primeiro_negativo': cfg['schedule'][fn][2] if fn >= 0 else None})
        r['ia'] = sorted(ai, key=lambda x: -x['folha'])
        out[conf] = r
        out['_' + conf] = (m, c, g, cm, F, commit, prof)
    return out


def examples(out, cfg, conf, setname='direcao'):
    m, c, g, cm, F, commit, prof0 = out['_' + conf]
    th = cfg['profileSets'][setname]; prof = classify(commit, th)
    ex = []
    for i, (code, label, _) in enumerate(th):
        for kind, key in (('competitivo (maior OVR medio)', g['o8'].astype(float)), ('desenvolvimento (maior potencial medio)', g['pot'].astype(float))):
            idx = np.flatnonzero((prof == i) & cm)
            if not len(idx): ex.append({'perfil': code, 'rotulo': label, 'tipo': kind, 'existe': False}); continue
            k = idx[np.lexsort((idx, g['pay'][idx], -key[idx]))[0]]
            pay = float(g['pay'][k]); cost = pay * F; end = cfg['capital'] - cost
            cash = float(cfg['capital']); flow = []
            for (_, fr, lab) in cfg['schedule']:
                cash -= pay * fr; flow.append([lab, round(cash)])
            fn = next((j for j, (_, v) in enumerate(flow) if v < 0), -1); hyp = cfg['hypotheses']['operationMonthly'] * F
            ex.append({'perfil': code, 'rotulo': label, 'tipo': kind, 'existe': True,
                       'atletas': [f"{m.nick[j]} ({m.ath[j]['role']}{', IGL' if m.igl[j] else ''}, OVR {m.ovr[j]:.0f}, pot {m.pot[j]}, {m.sal[j]})" for j in c[k]],
                       'ovr_medio': float(g['o8'][k] / 40), 'pot_medio': float(g['pot'][k] / 5), 'folha_mensal': int(pay), 'custo_contratual': cost, 'comprometimento': float(commit[k]),
                       'fluxo_de_caixa': flow, 'saldo_final': end, 'receita_necessaria': max(0.0, -end), 'primeiro_negativo': flow[fn][0] if fn >= 0 else None,
                       'HIPOTESE_operacao_saldo_final': end - hyp, 'HIPOTESE_operacao_receita_necessaria': max(0.0, hyp - end)})
    return ex


def equity(o):
    n, s = o['north'], o['south']
    return {'dif_perfis_pp': [abs(a - b) for a, b in zip(n['perfis_livre'], s['perfis_livre'])], 'dif_perfis_completo_pp': [abs(a - b) for a, b in zip(n['perfis_completo'], s['perfis_completo'])],
            'dif_folha_p50': abs(n['folha_p50'] - s['folha_p50']), 'dif_folha_max': abs(n['folha_max'] - s['folha_max'])}


def value_flags(cat, cfg, sal, conf):
    """Contratacoes vantajosas/desvantajosas: percentil do indice de duelo (auxiliar) menos percentil do salario, entre os 30 livres."""
    roles = sorted({a['role'] for a in cat['athletes']}); m = T.Market(cat, conf, cfg['replaced'][conf], sal, roles)
    pr = lambda x: np.argsort(np.argsort(x)) / (len(x) - 1)
    q = 0.5 * pr(m.ovr) + 0.5 * pr(m.pot)       # qualidade combinada (OVR+potencial)
    d = pr(m.duel)
    v = (0.5 * q + 0.5 * d) - pr(m.sal)         # >0: barato para o que entrega; <0: caro
    o = np.argsort(-v)
    f = lambda i: {'nick': m.nick[i], 'funcao': m.ath[i]['role'], 'ovr': float(m.ovr[i]), 'pot': int(m.pot[i]), 'duelo': float(m.duel[i]), 'salario': int(m.sal[i]), 'indice': float(v[i])}
    return {'vantajosos': [f(i) for i in o[:5]], 'desvantajosos': [f(i) for i in o[::-1][:5]]}


def to_csv(path, head, rows):
    with open(path, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f, delimiter=';'); w.writerow(head); w.writerows(rows)


def selftest(cat_path):
    ok = 0
    def chk(c, msg):
        nonlocal ok
        if not c: raise SystemExit('FALHOU: ' + msg)
        ok += 1
    cat = T.load_json(cat_path); T.check_catalog(cat); cfg = json.loads(json.dumps(DEF))
    models, s = fit_models(cat, cfg)
    for n, mo in models.items():
        sal = mo['f'](s); chk(sal.min() >= 2000 and sal.max() <= 5000 and all(int(x) % 50 == 0 for x in sal), n + ': faixa e arredondamento')
        # monotonia: maior escore nunca tem salario menor
        o = np.argsort(s, kind='stable'); chk(all(sal[o][i] <= sal[o][i + 1] for i in range(len(o) - 1)), n + ': monotono no escore')
    q = models['M4-quantil']['f'](s); sh = band_shares(q, cfg); chk(l1(sh, cfg) < 0.1, 'quantil acerta a distribuicao-alvo (L1 %.3f)' % l1(sh, cfg))
    chk(abs(sum(b[2] for b in cfg['bands']) - 1) < 1e-9, 'distribuicao-alvo soma 100%')
    chk(abs(sum(x[1] for x in cfg['schedule']) - (1 + 1 + 12 / 31)) < 1e-9, 'fator do calendario')
    # perfis: limites e particao
    sal = {a['id']: int(v) for a, v in zip(cat['athletes'], models['M3-curva']['f'](s))}
    o = analyse_model('t', cat, cfg, sal)
    for conf in ('north', 'south'):
        r = o[conf]; chk(abs(sum(r['perfis_livre']) - 100) < 1e-6 and sum(r['n_por_perfil']) == 142506, conf + ': perfis particionam os 142.506 quintetos')
        chk(all(abs(sum(v['livre']) - 100) < 1e-6 for v in r['conjuntos'].values()), conf + ': conjuntos de perfis particionam')
        m, c, g, cm, F, commit, prof = o['_' + conf]
        for k in np.random.default_rng(3).choice(len(prof), 200, replace=False):
            cc = commit[k]; want = 0 if cc >= 1.10 else 1 if cc >= 0.90 else 2 if cc >= 0.70 else 3
            chk(prof[k] == want, 'limite do perfil')
            ids = [int(i) for i in c[k]]; chk(int(g['pay'][k]) == sum(int(m.sal[i]) for i in ids), 'folha ingenua')
            chk(abs(commit[k] - sum(int(m.sal[i]) for i in ids) * (2 + 12 / 31) / 40000) < 1e-9, 'comprometimento ingenuo')
    # fluxo de caixa por data: pagamento a pagamento
    pay = np.array([15000.0, 17000.0, 20000.0]); fn = first_negative(pay, cfg)
    cash = 40000; want = []
    for p in pay:
        cash = 40000; hit = -1
        for k, (_, fr, _) in enumerate(cfg['schedule']):
            cash -= p * fr
            if cash < 0 and hit < 0: hit = k
        want.append(hit)
    chk(list(fn) == want, 'primeiro pagamento com caixa negativo')
    print(f'autoteste ok: {ok} verificacoes')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    here = os.path.dirname(os.path.abspath(__file__))
    ap.add_argument('--catalog', default=os.path.join(here, 'comparacao-modelos', 'catalogo-v0.2-com-agentes.json'))
    ap.add_argument('--config', default=None); ap.add_argument('--out', default=None); ap.add_argument('--selftest', action='store_true')
    ap.add_argument('--model', action='append', help='so este modelo (M1..M4 ou nome em salaryTables)')
    a = ap.parse_args()
    if a.selftest: return selftest(a.catalog)
    cat = T.load_json(a.catalog); T.check_catalog(cat); cfg = json.loads(json.dumps(DEF))
    if a.config:
        for k, v in T.load_json(a.config).items():
            if not k.startswith('_'): cfg[k] = v
    models, s = fit_models(cat, cfg); tables = {}
    for n, mo in models.items(): tables[n] = {x['id']: int(v) for x, v in zip(cat['athletes'], mo['f'](s))}
    base = os.path.dirname(os.path.abspath(a.config)) if a.config else here
    for n, p in (cfg.get('salaryTables') or {}).items():        # tabelas explicitas (CSV id;salary), p.ex. a recomendada
        tables[n] = T.salaries(cat, {'mode': 'table', 'file': p}, base); models[n] = {'desc': 'tabela explicita ' + p, 'params': {}}
    res = {}
    for n, sal in tables.items():
        if a.model and n.split('-')[0] not in a.model and n not in a.model: continue
        o = analyse_model(n, cat, cfg, sal); o['desc'] = models[n]['desc']; o['params'] = models[n]['params']
        o['equidade'] = equity(o); o['exemplos_north'] = {nm: examples(o, cfg, 'north', nm) for nm in cfg['profileSets']}; o['exemplos_south'] = {nm: examples(o, cfg, 'south', nm) for nm in cfg['profileSets']}
        o['valor_north'] = value_flags(cat, cfg, sal, 'north'); o['valor_south'] = value_flags(cat, cfg, sal, 'south'); res[n] = o
    clean = {n: {k: v for k, v in o.items() if not k.startswith('_')} for n, o in res.items()}
    if a.out:
        os.makedirs(a.out, exist_ok=True)
        json.dump({'config': cfg, 'tabelas': tables, 'resultados': clean}, open(os.path.join(a.out, 'resultados.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1, default=float)
        for n, sal in tables.items():
            to_csv(os.path.join(a.out, f'salarios-{n}.csv'), ['id', 'nick', 'role', 'ovr', 'potencial', 'salary'],
                   [[x['id'], x['nick'], x['role'], f"{sum(x['attrs']) / 8:.3f}", x['potential'], sal[x['id']]] for x in cat['athletes']])
    print(json.dumps({n: {k: o[k] for k in ('desc', 'l1_85', 'faixas85')} for n, o in clean.items()}, ensure_ascii=False, indent=1, default=float))


if __name__ == '__main__':
    main()

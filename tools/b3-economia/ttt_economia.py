#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""TTT Beta 3.0 First Journey - pesquisa economica do mercado fundador.

Ferramenta de PESQUISA. Nao altera o jogo, o motor, o OVR nem o catalogo.
Python 3.9+ e numpy. Sem rede.

Uso:
  python3 ttt_economia.py --catalog catalogo-candidato-v0.1.json --config config.json --out saida
  python3 ttt_economia.py --selftest

Ideia: para cada modelo de salario da config e para cada alternativa NIGHTFALL (North e South),
enumera TODOS os quintetos possiveis do mercado livre (C(30,5) = 142.506) e responde as perguntas
do Game Director. O indice de duelo e so um indicador auxiliar, nao prova de forca no motor.
"""
import argparse, csv, itertools, json, math, os, sys
from bisect import bisect_left
import numpy as np

ROSTER = 5
DUEL_W = [45, 15, 25, 15, 0, 0, 0, 0]      # pesos de duelo do motor (Mira, Mov, Pos, Leit, Util, Com, Disc, Emo)
LEAD_W = [0, 0, 0, 35, 0, 30, 20, 15]      # ranking de lideranca (IGL)
CLUBS = {'N-T3-01': 'DEAD SIGNAL', 'N-T3-02': 'NIGHTFALL', 'N-T3-03': 'WHITE RIDGE', 'N-T3-04': 'JAGUAR',
         'N-T3-05': 'SAVAGE FLOW', 'N-T3-06': 'CROSSWAKE', 'S-T3-01': 'NIGHTFALL', 'S-T3-02': 'RECKON',
         'S-T3-03': 'ALTURA', 'S-T3-04': 'BREAKWATER', 'S-T3-05': 'EQUINOX', 'S-T3-06': 'VALENCE'}
CONFS = {'north': 'North', 'south': 'South'}

DEFAULTS = {
    'replaced': {'north': 'N-T3-02', 'south': 'S-T3-01'}, 'horizonDays': 71, 'paymentDays': [30, 60],
    'opexMonthly': 500, 'incomeMonthly': 0, 'minCashReserve': 0, 'capitals': [10000, 12500, 15000],
    'payrollCaps': [1400, 1600, 1800, 2000, 2200, 2500, 3000], 'reportCaps': [1600, 2000, 2500], 'aiCapital': None,
    'topShare': 0.01, 'equityTolerancePct': 5,
    'salaryModels': {'referencia-antiga': {'mode': 'formula', 'base': 200, 'ovrRef': 45, 'ovrSlope': 10, 'min': 150, 'max': 600, 'round': 1}},
    'objectives': [{'id': 'agora', 'label': 'Competitividade imediata', 'weights': {'ovr': 1}},
                   {'id': 'promessas', 'label': 'Maior potencial', 'weights': {'pot': 1}},
                   {'id': 'emergentes', 'label': 'Agora + evolucao', 'weights': {'ovr': 2, 'pot': 1}},
                   {'id': 'economico', 'label': 'Menor folha', 'weights': {'payroll': -1}, 'constraints': {'minAvgOvr': 54}},
                   {'id': 'duelo', 'label': 'Indice de duelo (auxiliar)', 'weights': {'duel': 1}}],
    'complete': {'distinctRoles': True, 'minIgl': 1}, 'attrFloor': 45,
    'dominance': {'useAge': False, 'clearOvr': 2, 'clearPot': 6},
    'opportunity': {'veterano': {'minOvr': 56, 'maxMargin': 12}, 'promessa': {'maxOvr': 50, 'minPot': 85},
                    'emergente': {'minOvr': 53, 'minMargin': 18},
                    'economico': {'maxSalaryPercentile': 35, 'minDuelOverOvr': 2},
                    'regular': {'ovrBand': 3, 'minMargin': 10, 'maxMargin': 25}, 'minPerCategory': 3},
}
CATEGORIES = [('veterano', 'Veterano consolidado'), ('promessa', 'Jovem promessa'), ('emergente', 'Talento emergente'),
              ('economico', 'Especialista economico'), ('regular', 'Regular equilibrado'), ('outros', 'Fora das categorias')]


# ---------------------------------------------------------------- dados
def load_json(p):
    with open(p, encoding='utf-8-sig') as f:
        return json.load(f)


def merge(base, over):
    out = dict(base)
    for k, v in (over or {}).items():
        if k.startswith('_'):
            continue
        out[k] = merge(base[k], v) if isinstance(v, dict) and isinstance(base.get(k), dict) and k not in ('salaryModels',) else v
    return out


def check_catalog(cat):
    ath = cat['athletes']
    ids = [a['id'] for a in ath]
    assert len(set(ids)) == len(ids), 'ids repetidos'
    linked = [i for l in cat['clubs'].values() for i in l]
    assert sorted(linked + cat['free']) == sorted(ids), 'clubes + livres nao particionam os atletas'
    assert all(len(l) == ROSTER for l in cat['clubs'].values()), 'cada clube precisa de 5 atletas'
    for a in ath:
        assert len(a['attrs']) == 8 and all(isinstance(v, int) and 1 <= v <= 100 for v in a['attrs']), a['id']
        assert a['potential'] >= sum(a['attrs']) / 8, f"potencial abaixo do OVR: {a['id']}"


def clamp(x, lo, hi):
    return max(lo, min(hi, x))


def salaries(cat, model, base_dir):
    """id -> salario mensal inteiro. mode: formula | table (csv/json) | catalog (campo salary)."""
    mode = model.get('mode', 'formula')
    out = {}
    if mode == 'formula':
        for a in cat['athletes']:
            ovr = sum(a['attrs']) / 8
            s = (model.get('base', 200) + model.get('ovrSlope', 0) * (ovr - model.get('ovrRef', 45))
                 + model.get('potSlope', 0) * (a['potential'] - model.get('potRef', 70))
                 + model.get('ageSlope', 0) * (a['age'] - model.get('ageRef', 25)))
            s = clamp(s, model.get('min', 0), model.get('max', 10 ** 9))
            r = model.get('round', 1)
            out[a['id']] = int(math.floor(s / r + 0.5) * r)
    elif mode == 'table':
        p = model['file']
        p = p if os.path.isabs(p) else os.path.join(base_dir, p)
        if p.lower().endswith('.json'):
            raw = load_json(p)
            out = {k: int(v) for k, v in raw.items()}
        else:
            with open(p, encoding='utf-8-sig', newline='') as f:
                sample = f.read(2048); f.seek(0)
                delim = ';' if sample.count(';') >= sample.count(',') else ','
                for row in csv.DictReader(f, delimiter=delim):
                    out[row['id'].strip()] = int(float(row['salary'].strip()))
    elif mode == 'catalog':
        out = {a['id']: int(a['salary']) for a in cat['athletes']}
    else:
        raise SystemExit(f'modo de salario desconhecido: {mode}')
    miss = [a['id'] for a in cat['athletes'] if a['id'] not in out]
    if miss:
        raise SystemExit(f'salario ausente para {len(miss)} atletas, ex.: {miss[:3]}')
    if any(v <= 0 for v in out.values()):
        raise SystemExit('salario precisa ser positivo')
    return out


class Market:
    """Mercado livre de uma alternativa NIGHTFALL: 25 livres + 5 liberados = 30 atletas."""

    def __init__(self, cat, conf, replaced, sal, roles):
        self.conf, self.replaced = conf, replaced
        ids = sorted(cat['free'] + cat['clubs'][replaced])
        by = {a['id']: a for a in cat['athletes']}
        self.ids, self.ath, self.n = ids, [by[i] for i in ids], len(ids)
        A = self.ath
        self.nick = [a['nick'] for a in A]
        self.o8 = np.array([sum(a['attrs']) for a in A], dtype=np.int64)       # soma dos 8 atributos (OVR*8, inteiro exato)
        self.ovr = self.o8 / 8
        self.pot = np.array([a['potential'] for a in A], dtype=np.int64)
        self.age = np.array([a['age'] for a in A], dtype=np.int64)
        self.duel = np.array([sum(v * w for v, w in zip(a['attrs'], DUEL_W)) / 100 for a in A])
        self.lead = np.array([sum(v * w for v, w in zip(a['attrs'], LEAD_W)) / 100 for a in A])
        self.role = np.array([roles.index(a['role']) for a in A], dtype=np.int64)
        self.igl = np.array([1 if a['igl'] else 0 for a in A], dtype=np.int64)
        self.sal = np.array([sal[i] for i in ids], dtype=np.int64)
        self.ai = {s: [by[i] for i in l] for s, l in cat['clubs'].items() if s != replaced}
        self.sal_by_id = sal
        self.attrs = np.array([a['attrs'] for a in A], dtype=np.int64)


def quintets(m):
    n = m.n
    from math import comb
    c = np.fromiter(itertools.chain.from_iterable(itertools.combinations(range(n), ROSTER)), dtype=np.int16,
                    count=comb(n, ROSTER) * ROSTER).reshape(-1, ROSTER)
    g = {'o8': m.o8[c].sum(1), 'pot': m.pot[c].sum(1), 'age': m.age[c].sum(1), 'duel': m.duel[c].sum(1),
         'pay': m.sal[c].sum(1), 'igl': m.igl[c].sum(1), 'lead': m.lead[c].max(1)}
    bits = (1 << m.role)[c]
    orb = np.bitwise_or.reduce(bits, axis=1)
    g['distinct'] = np.array([bin(int(x)).count('1') for x in orb]) == ROSTER if len(orb) < 5 else \
        (np.unpackbits(orb.astype(np.uint8)[:, None], axis=1).sum(1) == ROSTER)
    g['attr_min'] = m.attrs[c].sum(1).min(axis=1) / ROSTER   # pior media de equipe entre os 8 atributos
    return c, g


def complete_mask(g, cfg):
    mk = np.ones(len(g['pay']), dtype=bool)
    if cfg['complete'].get('distinctRoles'):
        mk &= g['distinct']
    mk &= g['igl'] >= cfg['complete'].get('minIgl', 0)
    return mk


def score_of(obj, g):
    w = obj['weights']
    return (w.get('ovr', 0) * g['o8'] / 8 + w.get('pot', 0) * g['pot'] + w.get('duel', 0) * g['duel']
            + w.get('age', 0) * g['age'] + w.get('payroll', 0) * g['pay'])


def obj_mask(obj, g):
    c = obj.get('constraints', {})
    mk = np.ones(len(g['pay']), dtype=bool)
    if 'minAvgOvr' in c: mk &= g['o8'] / 8 / ROSTER >= c['minAvgOvr']
    if 'minAvgPot' in c: mk &= g['pot'] / ROSTER >= c['minAvgPot']
    if 'maxAvgAge' in c: mk &= g['age'] / ROSTER <= c['maxAvgAge']
    if 'minAvgAge' in c: mk &= g['age'] / ROSTER >= c['minAvgAge']
    return mk


def ranked(score, g, mask):
    """Indices ordenados por score desc, folha asc, indice asc (desempate deterministico)."""
    idx = np.flatnonzero(mask)
    if not len(idx):
        return idx
    return idx[np.lexsort((idx, g['pay'][idx], -score[idx]))]


# ---------------------------------------------------------------- Pareto 3D
def pareto(o8, pot, pay):
    """Quintetos nao dominados em (max OVR, max potencial, min folha). Retorna (triplas_na_fronteira, qtd_quintetos)."""
    t = np.stack([o8, pot, pay], axis=1)
    u, cnt = np.unique(t, axis=0, return_counts=True)
    order = np.lexsort((-u[:, 1], -u[:, 0], u[:, 2]))
    xs, ys, front = [], [], []
    for k in order:
        x, y = int(u[k, 0]), int(u[k, 1])
        i = bisect_left(xs, x)
        if i < len(xs) and ys[i] >= y:
            continue
        front.append(k)
        while i > 0 and ys[i - 1] <= y:
            del xs[i - 1], ys[i - 1]; i -= 1
        if i < len(xs) and xs[i] == x:
            del xs[i], ys[i]
        xs.insert(i, x); ys.insert(i, y)
    return len(front), int(cnt[front].sum()), len(u)


def pareto_brute(o8, pot, pay):
    t = set(zip(o8.tolist(), pot.tolist(), pay.tolist()))
    n = 0
    for a in t:
        if not any(b != a and b[0] >= a[0] and b[1] >= a[1] and b[2] <= a[2] for b in t):
            n += 1
    return n


# ---------------------------------------------------------------- analises
def q(a, ps=(0, 5, 25, 50, 75, 95, 100)):
    return {f'p{p}': float(np.percentile(a, p)) for p in ps}


def athlete_table(m, cfg):
    n, dom = m.n, cfg['dominance']
    rows = []
    for i in range(n):
        d_any = d_role = clear = 0
        for j in range(n):
            if i == j: continue
            better = (m.sal[j] <= m.sal[i] and m.o8[j] >= m.o8[i] and m.pot[j] >= m.pot[i]
                      and (not dom['useAge'] or m.age[j] <= m.age[i]))
            strict = m.sal[j] < m.sal[i] or m.o8[j] > m.o8[i] or m.pot[j] > m.pot[i] or (dom['useAge'] and m.age[j] < m.age[i])
            if better and strict:
                d_any += 1
                d_role += int(m.role[j] == m.role[i])
                if (m.o8[j] - m.o8[i]) / 8 >= dom['clearOvr'] or m.pot[j] - m.pot[i] >= dom['clearPot']:
                    clear += 1
        rows.append({'dominado_por': d_any, 'dominado_por_mesma_funcao': d_role, 'claramente_superado_por': clear})
    return rows


def categorize(m, cfg):
    o = cfg['opportunity']
    p35 = float(np.percentile(m.sal, o['economico']['maxSalaryPercentile']))
    mean_ovr = float(m.ovr.mean())
    out = []
    for i in range(m.n):
        ovr, pot, mar = float(m.ovr[i]), int(m.pot[i]), int(m.pot[i]) - float(m.ovr[i])
        if ovr >= o['veterano']['minOvr'] and mar <= o['veterano']['maxMargin']: c = 'veterano'
        elif ovr <= o['promessa']['maxOvr'] and pot >= o['promessa']['minPot']: c = 'promessa'
        elif ovr >= o['emergente']['minOvr'] and mar >= o['emergente']['minMargin']: c = 'emergente'
        elif m.sal[i] <= p35 and m.duel[i] - ovr >= o['economico']['minDuelOverOvr']: c = 'economico'
        elif abs(ovr - mean_ovr) <= o['regular']['ovrBand'] and o['regular']['minMargin'] <= mar <= o['regular']['maxMargin']: c = 'regular'
        else: c = 'outros'
        out.append(c)
    return out


def sustain(pay, capital, cfg):
    npay = sum(1 for d in cfg['paymentDays'] if d <= cfg['horizonDays'])
    net = pay + cfg['opexMonthly'] - cfg['incomeMonthly']
    end_pay = capital - npay * net
    end_pr = capital - cfg['horizonDays'] / 30 * net
    return np.minimum(end_pay, end_pr), net


def analyse(cat, cfg, name, model, conf, base_dir):
    sal = salaries(cat, model, base_dir)
    roles = sorted({a['role'] for a in cat['athletes']})
    m = Market(cat, conf, cfg['replaced'][conf], sal, roles)
    c, g = quintets(m)
    N = len(g['pay'])
    cm = complete_mask(g, cfg)
    R = {'modelo': name, 'conferencia': conf, 'replaced': m.replaced, 'quintetos': N, 'quintetos_completos': int(cm.sum())}

    # A. precos
    X = np.stack([np.ones(m.n), m.ovr, m.pot, m.age], axis=1)
    coef, *_ = np.linalg.lstsq(X, m.sal.astype(float), rcond=None)
    ss_res = float(((m.sal - X @ coef) ** 2).sum()); ss_tot = float(((m.sal - m.sal.mean()) ** 2).sum()) or 1.0
    cor = lambda a, b: float(np.corrcoef(a, b)[0, 1]) if np.std(a) > 0 and np.std(b) > 0 else float('nan')
    R['precos'] = {'min': int(m.sal.min()), 'media': float(m.sal.mean()), 'max': int(m.sal.max()), 'desvio': float(m.sal.std()),
                   'corr_ovr': cor(m.sal, m.ovr), 'corr_pot': cor(m.sal, m.pot), 'corr_idade': cor(m.sal, m.age),
                   'r2_ovr_pot_idade': 1 - ss_res / ss_tot, 'coef_ovr': float(coef[1]), 'coef_pot': float(coef[2]), 'coef_idade': float(coef[3]),
                   'corr_ovr_pot': cor(m.ovr, m.pot), 'corr_ovr_idade': cor(m.ovr, m.age), 'corr_pot_idade': cor(m.pot, m.age),
                   'ovr_por_credito_x1000_media': float((m.ovr / m.sal).mean() * 1000)}
    # B. folha e tetos
    R['folha'] = {'distribuicao': q(g['pay']), 'distribuicao_completa': q(g['pay'][cm]) if cm.any() else None}
    caps = sorted(set(cfg['payrollCaps']) | {int(round(np.percentile(g['pay'], p) / 10) * 10) for p in (10, 50, 90)})
    R['tetos'] = [{'teto': t, 'quintetos': int((g['pay'] <= t).sum()), 'pct': 100 * float((g['pay'] <= t).mean()),
                   'completos': int(((g['pay'] <= t) & cm).sum()), 'pct_completos': 100 * float(((g['pay'] <= t) & cm).sum() / max(1, cm.sum())),
                   'pct_dos_completos_que_cabem': 100 * float(((g['pay'] <= t) & cm).sum() / max(1, cm.sum()))} for t in caps]
    # C. melhores composicoes
    comps, picks = [], []
    top_k = lambda k: max(1, int(math.ceil(cfg['topShare'] * k)))
    for t in caps:
        for line, lm in (('livre', np.ones(N, dtype=bool)), ('completa', cm)):
            base = lm & (g['pay'] <= t)
            for obj in cfg['objectives']:
                mk = base & obj_mask(obj, g)
                sc = score_of(obj, g)
                order = ranked(sc, g, mk)
                if not len(order):
                    comps.append({'teto': t, 'elenco': line, 'objetivo': obj['id'], 'viavel': False}); continue
                b = order[0]
                comps.append({'teto': t, 'elenco': line, 'objetivo': obj['id'], 'viavel': True, 'viaveis': int(len(order)),
                              'atletas': [m.nick[i] for i in c[b]], 'ovr_medio': float(g['o8'][b] / 40), 'pot_medio': float(g['pot'][b] / 5),
                              'idade_media': float(g['age'][b] / 5), 'duelo_medio': float(g['duel'][b] / 5), 'folha': int(g['pay'][b]),
                              'score': float(sc[b]), 'funcoes_distintas': bool(g['distinct'][b]), 'igl': int(g['igl'][b])})
                top = order[:top_k(len(order))]
                fr = np.bincount(c[top].ravel(), minlength=m.n) / len(top)
                for i in np.flatnonzero(fr >= 0.5):
                    picks.append({'teto': t, 'elenco': line, 'objetivo': obj['id'], 'atleta': m.nick[i], 'freq_top': float(fr[i]), 'amostra': int(len(top))})
    R['composicoes'], R['presenca_no_topo'] = comps, picks
    # melhor quinteto SEM teto por objetivo: a partir de que teto ele deixa de ser restringido
    free_best = []
    for line, lm in (('livre', np.ones(N, dtype=bool)), ('completa', cm)):
        for obj in cfg['objectives']:
            order = ranked(score_of(obj, g), g, lm & obj_mask(obj, g))
            if len(order):
                b = order[0]
                free_best.append({'elenco': line, 'objetivo': obj['id'], 'folha': int(g['pay'][b]), 'ovr_medio': float(g['o8'][b] / 40),
                                  'pot_medio': float(g['pot'][b] / 5), 'atletas': [m.nick[i] for i in c[b]]})
    R['melhor_sem_teto'] = free_best
    # D. funcoes e atributos
    R['funcoes'] = {'pct_funcoes_distintas': 100 * float(g['distinct'].mean()), 'pct_com_igl': 100 * float((g['igl'] >= 1).mean()),
                    'pct_completos': 100 * float(cm.mean()), 'piso_atributos': cfg['attrFloor'],
                    'pct_completos_com_piso': 100 * float((cm & (g['attr_min'] >= cfg['attrFloor'])).sum() / max(1, cm.sum())),
                    'pct_completos_com_piso_por_teto': {str(t): 100 * float((cm & (g['attr_min'] >= cfg['attrFloor']) & (g['pay'] <= t)).sum() / max(1, (cm & (g['pay'] <= t)).sum())) for t in caps},
                    'pior_media_de_atributo_minima': float(g['attr_min'].min()), 'pior_media_de_atributo_mediana': float(np.median(g['attr_min'])),
                    'por_funcao': {r: int((m.role == k).sum()) for k, r in enumerate(roles)}, 'igl_no_mercado': int(m.igl.sum())}
    # E. sustentabilidade
    sus = []
    for cap_ in cfg['capitals']:
        end, net = sustain(g['pay'].astype(float), cap_, cfg)
        for t in caps:
            wi = g['pay'] <= t
            if not wi.any(): continue
            ok = end[wi] >= cfg['minCashReserve']
            worst = float(end[wi].min())
            sus.append({'capital': cap_, 'teto': t, 'pct_quintetos_ok': 100 * float(ok.mean()), 'caixa_final_pior_caso': worst,
                        'caixa_final_melhor_caso': float(end[wi].max()), 'folga_pior_caso_pct_capital': 100 * worst / cap_,
                        'dias_de_caixa_pior_caso': float(cap_ / (float((g['pay'][wi].max() + cfg['opexMonthly'] - cfg['incomeMonthly'])) / 30))
                        if (g['pay'][wi].max() + cfg['opexMonthly'] - cfg['incomeMonthly']) > 0 else None,
                        'capital_restringe': bool((~ok).any())})
    R['sustentabilidade'] = sus
    # F. clubes da IA
    ai = []
    for slot, lst in m.ai.items():
        pay = sum(sal[a['id']] for a in lst)
        end, _ = sustain(np.array([float(pay)]), cfg['aiCapital'] or cfg['capitals'][0], cfg)
        ai.append({'slot': slot, 'clube': CLUBS[slot], 'ovr_medio': float(np.mean([sum(a['attrs']) / 8 for a in lst])),
                   'pot_medio': float(np.mean([a['potential'] for a in lst])), 'folha': int(pay), 'caixa_final': float(end[0])})
    R['ia'] = {'clubes': sorted(ai, key=lambda r: -r['folha']),
               'corr_ovr_folha': cor([r['ovr_medio'] for r in ai], [r['folha'] for r in ai]),
               'folha_min': min(r['folha'] for r in ai), 'folha_max': max(r['folha'] for r in ai),
               'percentil_na_distribuicao_de_quintetos': {r['slot']: 100 * float((g['pay'] <= r['folha']).mean()) for r in ai}}
    # G. dominancia
    drows = athlete_table(m, cfg)
    R['dominancia_atletas'] = {'dominados': sum(1 for r in drows if r['dominado_por'] > 0), 'claramente_superados': sum(1 for r in drows if r['claramente_superado_por'] > 0),
                               'dominados_mesma_funcao': sum(1 for r in drows if r['dominado_por_mesma_funcao'] > 0), 'n': m.n}
    for line, lm in (('livre', np.ones(N, dtype=bool)), ('completa', cm)):
        fs, fq, du = pareto(g['o8'][lm], g['pot'][lm], g['pay'][lm])
        R.setdefault('pareto', {})[line] = {'triplas_na_fronteira': fs, 'quintetos_na_fronteira': fq, 'pct': 100 * fq / max(1, int(lm.sum())), 'triplas_distintas': du}
    # H. categorias
    cats = categorize(m, cfg)
    R['categorias'] = {k: cats.count(k) for k, _ in CATEGORIES}
    R['atletas'] = [{'id': m.ids[i], 'nick': m.nick[i], 'funcao': m.ath[i]['role'], 'igl': bool(m.igl[i]), 'idade': int(m.age[i]),
                     'ovr': float(m.ovr[i]), 'potencial': int(m.pot[i]), 'margem': float(m.pot[i] - m.ovr[i]), 'duelo': float(m.duel[i]),
                     'salario': int(m.sal[i]), 'categoria': cats[i], **drows[i]} for i in range(m.n)]
    R['_g'] = {'pay': g['pay'], 'cm': cm}
    return R


def equity(RN, RS, tol):
    """Compara North x South SEMPRE pela mesma chave: teto (viabilidade) e (teto, elenco, objetivo) (melhores scores).
    Tetos que so existem em um lado (ex.: percentis automaticos) ficam em 'sem_par' e nao entram nas diferencas."""
    key = lambda c: (c['teto'], c['elenco'], c['objetivo'])
    cn = {key(c): c for c in RN['composicoes']}; cs = {key(c): c for c in RS['composicoes']}
    rows = []
    for k in sorted(set(cn) & set(cs)):
        a, b = cn[k], cs[k]
        if not (a['viavel'] and b['viavel']): continue
        d = 100 * (b['score'] - a['score']) / abs(a['score']) if a['score'] else 0.0
        rows.append({'teto': k[0], 'elenco': k[1], 'objetivo': k[2], 'north': a['score'], 'south': b['score'], 'dif_pct': d})
    tn = {t['teto']: t for t in RN['tetos']}; ts = {t['teto']: t for t in RS['tetos']}
    feas = [{'teto': t, 'pct_north': tn[t]['pct'], 'pct_south': ts[t]['pct'], 'dif_pp': ts[t]['pct'] - tn[t]['pct']} for t in sorted(set(tn) & set(ts))]
    unpaired = {'tetos_so_north': sorted(set(tn) - set(ts)), 'tetos_so_south': sorted(set(ts) - set(tn)),
                'composicoes_so_north': len(set(cn) - set(cs)), 'composicoes_so_south': len(set(cs) - set(cn))}
    return {'melhores': rows, 'viabilidade': feas, 'sem_par': unpaired, 'max_dif_pct': max((abs(r['dif_pct']) for r in rows), default=0.0),
            'max_dif_pp': max((abs(r['dif_pp']) for r in feas), default=0.0), 'tolerancia_pct': tol}


def alerts(cfg, RN, RS, eq, name):
    out = []
    for R in (RN, RS):
        tag = f"[{name} | {CONFS[R['conferencia']]}]"
        pays = R['folha']['distribuicao']
        out.append(f"{tag} folha dos quintetos: {pays['p0']:.0f} a {pays['p100']:.0f} (mediana {pays['p50']:.0f}).")
        free_ = [t['teto'] for t in R['tetos'] if t['pct'] >= 99.99]
        if free_: out.append(f"{tag} tetos que nao restringem nenhum quintete (100% cabem): {', '.join(map(str, free_))}.")
        tight = [f"{t['teto']} ({t['pct']:.2f}%)" for t in R['tetos'] if t['pct'] < 1]
        if tight: out.append(f"{tag} tetos que deixam menos de 1% dos quintetos viaveis: {', '.join(tight)}.")
        for fb in R['melhor_sem_teto']:
            if fb['elenco'] == 'livre' and fb['objetivo'] != 'economico':
                out.append(f"{tag} objetivo '{fb['objetivo']}': o melhor quinteto sem teto custa {fb['folha']}; qualquer teto >= {fb['folha']} nao o restringe.")
        if not any(s['capital_restringe'] for s in R['sustentabilidade']):
            out.append(f"{tag} com os capitais e tetos testados o capital nunca e a restricao ativa (caixa final >= reserva em todos os quintetos viaveis).")
        else:
            bind = sorted({(s['capital'], s['teto']) for s in R['sustentabilidade'] if s['capital_restringe']})
            out.append(f"{tag} o capital passa a restringir em {len(bind)} combinacoes capital/teto (ex.: {bind[0]}).")
        if R['precos']['r2_ovr_pot_idade'] > 0.98:
            out.append(f"{tag} o salario e quase totalmente explicado por OVR/potencial/idade (R2 {R['precos']['r2_ovr_pot_idade']:.3f}): preco previsivel, pouca decisao de custo-beneficio.")
        d = R['dominancia_atletas']
        if d['dominados'] / d['n'] > 0.5: out.append(f"{tag} {d['dominados']} de {d['n']} atletas sao dominados (custo, OVR e potencial) por outro: a escolha e trivial para eles.")
        if d['claramente_superados']: out.append(f"{tag} {d['claramente_superados']} atletas sao claramente superados por outro ao mesmo custo ou menos.")
        top = {}
        for p in R['presenca_no_topo']:
            if p['freq_top'] >= 0.8 and p['amostra'] >= 30: top.setdefault(p['atleta'], []).append(f"{p['objetivo']}/{p['elenco']}/{p['teto']}")
        for a, l in sorted(top.items(), key=lambda kv: -len(kv[1]))[:5]:
            out.append(f"{tag} {a} aparece em >=80% dos melhores quintetos em {len(l)} cenarios (ex.: {l[0]}): possivel escolha obrigatoria.")
        mn = cfg['opportunity']['minPerCategory']
        low = [lab for k, lab in CATEGORIES[:5] if R['categorias'][k] < mn]
        if low: out.append(f"{tag} categorias com menos de {mn} atletas: {', '.join(low)}.")
        if R['ia']['folha_max'] > max(cfg['payrollCaps']): out.append(f"{tag} clube da IA com folha {R['ia']['folha_max']} acima do maior teto testado.")
    if eq['max_dif_pct'] > eq['tolerancia_pct']: out.append(f"[{name}] North x South: diferenca maxima de {eq['max_dif_pct']:.1f}% no melhor score (tolerancia {eq['tolerancia_pct']}%).")
    else: out.append(f"[{name}] North x South dentro da tolerancia: diferenca maxima {eq['max_dif_pct']:.1f}% no melhor score e {eq['max_dif_pp']:.1f} p.p. na viabilidade.")
    return out


# ---------------------------------------------------------------- relatorio
def md_table(head, rows):
    return ['| ' + ' | '.join(head) + ' |', '|' + '|'.join('---' for _ in head) + '|'] + ['| ' + ' | '.join(str(x) for x in r) + ' |' for r in rows]


def report(cfg, results, eqs, al):
    L = ['# TTT First Journey - pesquisa economica do mercado fundador', '',
         f"Modelos de salario: {', '.join(results)}. Capitais: {cfg['capitals']}. Tetos: {cfg['payrollCaps']}. Horizonte: {cfg['horizonDays']} dias, pagamentos nos dias {cfg['paymentDays']}, operacao {cfg['opexMonthly']}/mes, receita {cfg['incomeMonthly']}/mes (premios e patrocinios ainda nao existem: pior caso).",
         'O indice de duelo e apenas auxiliar. Nada aqui altera o jogo.', '', '## Alertas automaticos', ''] + [f'- {a}' for a in al]
    for name, (RN, RS) in results.items():
        L += ['', f'## Modelo: {name}']
        for R in (RN, RS):
            P, F, I = R['precos'], R['funcoes'], R['ia']
            L += ['', f"### {CONFS[R['conferencia']]} (substitui {R['replaced']}) - {R['quintetos']:,} quintetos, {R['quintetos_completos']:,} completos (5 funcoes + IGL)".replace(',', '.'), '',
                  f"Salario {P['min']}-{P['max']} (media {P['media']:.0f}); correlacao com OVR {P['corr_ovr']:.2f}, potencial {P['corr_pot']:.2f}, idade {P['corr_idade']:.2f}; R2 do preco explicado por OVR+potencial+idade {P['r2_ovr_pot_idade']:.3f}. Correlacao OVR-potencial {P['corr_ovr_pot']:.2f}.", '',
                  f"Elencos completos: {F['pct_completos']:.1f}% dos quintetos; com media de equipe >= {F['piso_atributos']} em todos os 8 atributos: {F['pct_completos_com_piso']:.1f}% dos completos (pior media de atributo, mediana dos quintetos: {F['pior_media_de_atributo_mediana']:.1f}).", '',
                  '**Tetos de folha**', '']
            L += md_table(['Teto', 'Quintetos que cabem', '%', 'Completos que cabem', '% dos completos'],
                          [[t['teto'], t['quintetos'], f"{t['pct']:.1f}", t['completos'], f"{t['pct_completos']:.1f}"] for t in R['tetos']])
            L += ['', '**Melhores composicoes (tetos de relatorio)**', '']
            rows = []
            for cmp_ in R['composicoes']:
                if cmp_['teto'] in cfg['reportCaps'] and cmp_['viavel']:
                    rows.append([cmp_['teto'], cmp_['elenco'], cmp_['objetivo'], f"{cmp_['ovr_medio']:.1f}", f"{cmp_['pot_medio']:.1f}", f"{cmp_['idade_media']:.1f}", cmp_['folha'], ', '.join(cmp_['atletas'])])
            L += md_table(['Teto', 'Elenco', 'Objetivo', 'OVR', 'Pot', 'Idade', 'Folha', 'Atletas'], rows)
            L += ['', '**Sustentabilidade (caixa final em 71 dias, pior quinteto dentro do teto)**', '']
            L += md_table(['Capital', 'Teto', '% ok', 'Caixa final pior', 'Folga % do capital', 'Capital restringe?'],
                          [[s['capital'], s['teto'], f"{s['pct_quintetos_ok']:.0f}", f"{s['caixa_final_pior_caso']:.0f}", f"{s['folga_pior_caso_pct_capital']:.0f}", 'sim' if s['capital_restringe'] else 'nao'] for s in R['sustentabilidade'] if s['teto'] in cfg['reportCaps']])
            L += ['', '**Clubes da IA**', '']
            L += md_table(['Clube', 'OVR', 'Pot', 'Folha', 'Caixa final'], [[r['clube'] + ' ' + r['slot'], f"{r['ovr_medio']:.1f}", f"{r['pot_medio']:.1f}", r['folha'], f"{r['caixa_final']:.0f}"] for r in I['clubes']])
            d, p, c = R['dominancia_atletas'], R['pareto'], R['categorias']
            L += ['', f"**Dominancia:** {d['dominados']}/{d['n']} atletas dominados (mesma funcao: {d['dominados_mesma_funcao']}); claramente superados: {d['claramente_superados']}. Fronteira de Pareto (OVR, potencial, folha): livre {p['livre']['quintetos_na_fronteira']} quintetos ({p['livre']['pct']:.2f}%), completa {p['completa']['quintetos_na_fronteira']} ({p['completa']['pct']:.2f}%).",
                  '**Oportunidades de contratacao (indicativas):** ' + '; '.join(f'{lab} {c[k]}' for k, lab in CATEGORIES)]
        eq = eqs[name]
        L += ['', '### Equidade entre as alternativas NIGHTFALL', '', f"Maior diferenca no melhor score: {eq['max_dif_pct']:.1f}% (tolerancia {eq['tolerancia_pct']}%); maior diferenca na viabilidade: {eq['max_dif_pp']:.1f} p.p."]
        L += md_table(['Teto', '% North', '% South', 'dif p.p.'], [[r['teto'], f"{r['pct_north']:.1f}", f"{r['pct_south']:.1f}", f"{r['dif_pp']:+.1f}"] for r in eq['viabilidade']])
    return '\n'.join(L) + '\n'


def write_outputs(out, cfg, results, eqs, al):
    os.makedirs(out, exist_ok=True)
    clean = {n: [{k: v for k, v in R.items() if k != '_g'} for R in pair] for n, pair in results.items()}
    with open(os.path.join(out, 'resultados.json'), 'w', encoding='utf-8') as f:
        json.dump({'config': cfg, 'resultados': clean, 'equidade': eqs, 'alertas': al}, f, ensure_ascii=False, indent=1, default=float)
    with open(os.path.join(out, 'resumo.md'), 'w', encoding='utf-8') as f:
        f.write(report(cfg, results, eqs, al))

    def csv_out(fn, head, rows):
        with open(os.path.join(out, fn), 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f, delimiter=';'); w.writerow(head); w.writerows(rows)
    csv_out('atletas.csv', ['modelo', 'conferencia', 'id', 'nick', 'funcao', 'igl', 'idade', 'ovr', 'potencial', 'margem', 'duelo', 'salario', 'categoria', 'dominado_por', 'dominado_por_mesma_funcao', 'claramente_superado_por'],
            [[n, R['conferencia'], a['id'], a['nick'], a['funcao'], int(a['igl']), a['idade'], f"{a['ovr']:.3f}", a['potencial'], f"{a['margem']:.3f}", f"{a['duelo']:.2f}", a['salario'], a['categoria'], a['dominado_por'], a['dominado_por_mesma_funcao'], a['claramente_superado_por']]
             for n, pair in results.items() for R in pair for a in R['atletas']])
    csv_out('tetos.csv', ['modelo', 'conferencia', 'teto', 'quintetos', 'pct', 'completos', 'pct_dos_completos'],
            [[n, R['conferencia'], t['teto'], t['quintetos'], f"{t['pct']:.3f}", t['completos'], f"{t['pct_completos']:.3f}"] for n, pair in results.items() for R in pair for t in R['tetos']])
    csv_out('composicoes.csv', ['modelo', 'conferencia', 'teto', 'elenco', 'objetivo', 'viavel', 'ovr_medio', 'pot_medio', 'idade_media', 'duelo_medio', 'folha', 'funcoes_distintas', 'igl', 'atletas'],
            [[n, R['conferencia'], c['teto'], c['elenco'], c['objetivo'], int(c['viavel'])] + ([f"{c['ovr_medio']:.3f}", f"{c['pot_medio']:.2f}", f"{c['idade_media']:.2f}", f"{c['duelo_medio']:.2f}", c['folha'], int(c['funcoes_distintas']), c['igl'], ' / '.join(c['atletas'])] if c['viavel'] else [''] * 8)
             for n, pair in results.items() for R in pair for c in R['composicoes']])
    csv_out('sustentabilidade.csv', ['modelo', 'conferencia', 'capital', 'teto', 'pct_ok', 'caixa_final_pior', 'caixa_final_melhor', 'dias_de_caixa_pior', 'capital_restringe'],
            [[n, R['conferencia'], s['capital'], s['teto'], f"{s['pct_quintetos_ok']:.2f}", f"{s['caixa_final_pior_caso']:.0f}", f"{s['caixa_final_melhor_caso']:.0f}", f"{s['dias_de_caixa_pior_caso']:.1f}" if s['dias_de_caixa_pior_caso'] else '', int(s['capital_restringe'])]
             for n, pair in results.items() for R in pair for s in R['sustentabilidade']])
    csv_out('clubes_ia.csv', ['modelo', 'conferencia', 'slot', 'clube', 'ovr_medio', 'pot_medio', 'folha', 'caixa_final'],
            [[n, R['conferencia'], r['slot'], r['clube'], f"{r['ovr_medio']:.2f}", f"{r['pot_medio']:.1f}", r['folha'], f"{r['caixa_final']:.0f}"] for n, pair in results.items() for R in pair for r in R['ia']['clubes']])


# ---------------------------------------------------------------- autoteste
def selftest(catalog_path, base_dir):
    ok = 0
    def chk(cond, msg):
        nonlocal ok
        if not cond: raise SystemExit(f'FALHOU: {msg}')
        ok += 1
    cat = load_json(catalog_path); check_catalog(cat); chk(True, 'catalogo')
    cfg = merge(DEFAULTS, {})
    roles = sorted({a['role'] for a in cat['athletes']})
    sal = salaries(cat, DEFAULTS['salaryModels']['referencia-antiga'], base_dir)
    mk = {c: Market(cat, c, cfg['replaced'][c], sal, roles) for c in CONFS}
    for c, m in mk.items():
        chk(m.n == 30, f'{c}: mercado de 30'); chk(len(set(m.ids)) == 30, f'{c}: ids unicos')
        chk(sorted(m.ids + [a['id'] for l in m.ai.values() for a in l]) == sorted(a['id'] for a in cat['athletes']), f'{c}: particao')
        chk(len(m.ai) == 11, f'{c}: 11 clubes da IA')
    # agregados vetorizados contra calculo ingenuo
    m = mk['north']; cc, g = quintets(m); chk(len(cc) == 142506, 'C(30,5)')
    rng = np.random.default_rng(7)
    for k in rng.choice(len(cc), 200, replace=False):
        ids = [int(i) for i in cc[k]]
        chk(g['pay'][k] == sum(int(m.sal[i]) for i in ids), 'folha ingenua')
        chk(g['o8'][k] == sum(int(m.o8[i]) for i in ids), 'OVR ingenuo')
        chk(bool(g['distinct'][k]) == (len({int(m.role[i]) for i in ids}) == 5), 'funcoes distintas')
        chk(int(g['igl'][k]) == sum(int(m.igl[i]) for i in ids), 'IGL')
    # Pareto contra forca bruta em amostras pequenas
    for s in range(30):
        r = np.random.default_rng(s); n = 60
        o, p, y = r.integers(300, 330, n), r.integers(60, 75, n), r.integers(10, 20, n)
        chk(pareto(o, p, y)[0] == pareto_brute(o, p, y), f'pareto semente {s}')
    # linha de base conhecida (formula antiga, catalogo candidato v0.1)
    if cat['id'] == 'ttt-fj-catalogo-fundador-candidato-v0.1':
        chk((int(g['pay'].min()), int(g['pay'].max())) == (1160, 1630), 'folha North 1160-1630')
        _, gs = quintets(mk['south']); chk((int(gs['pay'].min()), int(gs['pay'].max())) == (1170, 1620), 'folha South 1170-1620')
    # modo tabela e catalogo
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, 't.csv')
        with open(p, 'w', encoding='utf-8-sig', newline='') as f:
            f.write('id;salary\n' + '\n'.join(f"{a['id']};{sal[a['id']] + 10}" for a in cat['athletes']))
        t = salaries(cat, {'mode': 'table', 'file': p}, d)
        chk(all(t[i] == sal[i] + 10 for i in sal), 'modo tabela csv')
        pj = os.path.join(d, 't.json'); json.dump(sal, open(pj, 'w'))
        chk(salaries(cat, {'mode': 'table', 'file': pj}, d) == sal, 'modo tabela json')
    chk(salaries({'athletes': [dict(a, salary=300) for a in cat['athletes']]}, {'mode': 'catalog'}, '.') == {a['id']: 300 for a in cat['athletes']}, 'modo catalogo')
    # analise completa roda e o resultado e coerente
    R = analyse(cat, cfg, 'teste', DEFAULTS['salaryModels']['referencia-antiga'], 'north', base_dir)
    chk(R['tetos'][-1]['pct'] == 100.0, 'teto 3000 cabe todos na formula antiga')
    chk(all(c['viavel'] for c in R['composicoes'] if c['elenco'] == 'livre' and c['objetivo'] == 'agora'), 'melhor elenco livre existe')
    best = [c for c in R['composicoes'] if c['elenco'] == 'livre' and c['objetivo'] == 'agora' and c['teto'] == 3000][0]
    top5 = sorted(m.ovr, reverse=True)[:5]
    chk(abs(best['ovr_medio'] - sum(top5) / 5) < 1e-9, 'melhor OVR irrestrito = 5 maiores OVR')
    # equidade: pareamento por chave mesmo com tetos diferentes entre as conferencias (bug corrigido apos revisao do Nox)
    RS_ = analyse(cat, cfg, 'teste', DEFAULTS['salaryModels']['referencia-antiga'], 'south', base_dir)
    chk([t['teto'] for t in R['tetos']] != [t['teto'] for t in RS_['tetos']], 'tetos automaticos diferem entre North e South (premissa do teste)')
    e = equity(R, RS_, 5)
    chk(all(r['teto'] in {t['teto'] for t in R['tetos']} & {t['teto'] for t in RS_['tetos']} for r in e['viabilidade']), 'equidade so pareia tetos comuns')
    chk(len(e['sem_par']['tetos_so_north']) + len(e['sem_par']['tetos_so_south']) > 0, 'tetos sem par ficam explicitos')
    cn = {(c['teto'], c['elenco'], c['objetivo']): c['score'] for c in R['composicoes'] if c['viavel']}
    cs = {(c['teto'], c['elenco'], c['objetivo']): c['score'] for c in RS_['composicoes'] if c['viavel']}
    for r in e['melhores']:
        k = (r['teto'], r['elenco'], r['objetivo']); chk(r['north'] == cn[k] and r['south'] == cs[k], 'score pareado pela chave certa')
    print(f'autoteste ok: {ok} verificacoes')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--catalog', default='catalogo-candidato-v0.1.json'); ap.add_argument('--config', default=None)
    ap.add_argument('--out', default=None, help='pasta de saida (resumo.md, resultados.json, *.csv)')
    ap.add_argument('--model', action='append', help='rodar so este modelo de salario (repetivel)')
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    here = os.path.dirname(os.path.abspath(__file__))
    cpath = a.catalog if os.path.exists(a.catalog) else os.path.join(here, a.catalog)
    if a.selftest:
        return selftest(cpath, here)
    cat = load_json(cpath); check_catalog(cat)
    user = load_json(a.config) if a.config else {}
    cfg = merge(DEFAULTS, user)
    if 'salaryModels' in user: cfg['salaryModels'] = {k: v for k, v in user['salaryModels'].items()}
    base = os.path.dirname(os.path.abspath(a.config)) if a.config else here
    models = {k: v for k, v in cfg['salaryModels'].items() if not a.model or k in a.model}
    results, eqs, al = {}, {}, []
    for name, model in models.items():
        pair = [analyse(cat, cfg, name, model, conf, base) for conf in CONFS]
        results[name] = pair; eqs[name] = equity(pair[0], pair[1], cfg['equityTolerancePct']); al += alerts(cfg, pair[0], pair[1], eqs[name], name)
    text = report(cfg, results, eqs, al)
    if a.out:
        write_outputs(a.out, cfg, results, eqs, al); print(f'Resultados em {a.out}/ (resumo.md, resultados.json, atletas.csv, tetos.csv, composicoes.csv, sustentabilidade.csv, clubes_ia.csv)')
    print(text)


if __name__ == '__main__':
    main()

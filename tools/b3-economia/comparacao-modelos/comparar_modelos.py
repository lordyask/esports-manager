import sys, json, math, numpy as np
import os; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
import ttt_economia as T
cat=T.load_json('catalogo-v0.2-com-agentes.json'); T.check_catalog(cat)
cfg=T.merge(T.DEFAULTS,{}); roles=sorted({a['role'] for a in cat['athletes']})
def F(base,o,p,mn=200,mx=700,rd=5,margin=0): return dict(mode='formula',base=base,ovrRef=54,ovrSlope=o,potRef=80,potSlope=p,min=mn,max=mx,round=rd)
MODELS={'nox-v02':dict(mode='table',file='salarios-v0.2.csv'),'linear-16/5':F(360,16,5)}
MODELS.update({k:v for k,v in json.load(open('extra.json')).items()} if len(sys.argv)>1 and sys.argv[1]=='extra' else {})
def stats(name,model,caps):
    sal=T.salaries(cat,model,'.'); out={}
    for conf in ('north','south'):
        m=T.Market(cat,conf,cfg['replaced'][conf],sal,roles); c,g=T.quintets(m); N=len(g['pay']); cm=T.complete_mask(g,cfg)
        ao=g['o8']/40; ap=g['pot']/5; pay=g['pay']
        ai=[sum(sal[a['id']] for a in l) for l in m.ai.values()]
        r={'sal_min':int(m.sal.min()),'sal_max':int(m.sal.max()),'sal_mean':float(m.sal.mean()),'corr_ovr':float(np.corrcoef(m.sal,m.ovr)[0,1]),'corr_pot':float(np.corrcoef(m.sal,m.pot)[0,1]),'r_ovr_pot':float(np.corrcoef(m.ovr,m.pot)[0,1]),
           'pay_min':int(pay.min()),'pay_p50':float(np.median(pay)),'pay_max':int(pay.max()),'ia_min':min(ai),'ia_max':max(ai)}
        b=int(np.lexsort((np.arange(N),pay,-g['o8']))[0]); r['best_ovr']={'cost':int(pay[b]),'ovr':float(ao[b]),'pot':float(ap[b]),'pct_cheaper':100*float((pay<=pay[b]).mean()),'who':[m.nick[i] for i in c[b]]}
        bc=np.flatnonzero(cm); b2=bc[np.lexsort((bc,pay[bc],-g['o8'][bc]))[0]]; r['best_ovr_complete']={'cost':int(pay[b2]),'ovr':float(ao[b2]),'pot':float(ap[b2])}
        bp=int(np.lexsort((np.arange(N),pay,-g['pot']))[0]); r['best_pot']={'cost':int(pay[bp]),'ovr':float(ao[bp]),'pot':float(ap[bp])}
        eco=np.flatnonzero(cm&(ao>=54)); e=eco[np.lexsort((eco,pay[eco]))[0]]; r['eco']={'cost':int(pay[e]),'ovr':float(ao[e]),'pot':float(ap[e])}
        r['caps']={}
        for C in caps:
            w=pay<=C; wc=w&cm
            def best(mask,score):
                idx=np.flatnonzero(mask); 
                if not len(idx): return None
                k=idx[np.lexsort((idx,pay[idx],-score[idx]))[0]]; return {'cost':int(pay[k]),'ovr':round(float(ao[k]),2),'pot':round(float(ap[k]),2)}
            hi_o=ao>=56; hi_p=ap>=84; both=(ao>=55)&(ap>=82)
            r['caps'][C]={'pct':100*float(w.mean()),'pct_comp':100*float(wc.sum()/cm.sum()),'ia_margin':C-max(ai),'ia_over':sum(1 for x in ai if x>C),
              'agora':best(w,ao),'devel':best(w,ap),'compl':best(wc,ao+0.35*ap/1.0*0+ (g['o8']/8+0.35*g['pot'])),'eco_c':best(wc&(ao>=54),-pay.astype(float)),
              'fit_hiOVR':100*float((w&hi_o).sum()/max(1,hi_o.sum())),'n_hiOVR':int(hi_o.sum()),'fit_hiPOT':100*float((w&hi_p).sum()/max(1,hi_p.sum())),'n_hiPOT':int(hi_p.sum()),'fit_both':100*float((w&both).sum()/max(1,both.sum())),'n_both':int(both.sum()),
              'P56':best(w&(ao>=56),ap),'O84':best(w&(ap>=84),ao),'pareto_pct':0}
            fs,fq,_=T.pareto(g['o8'][w],g['pot'][w],pay[w]); r['caps'][C]['pareto_pct']=100*fq/max(1,int(w.sum()))
        out[conf]=r
    return out
if __name__=='__main__':
    caps=[1900,2000,2025,2100,2200,2300,2400,2500]
    res={n:stats(n,m,caps) for n,m in MODELS.items()}
    json.dump(res,open('cmp.json','w'),ensure_ascii=False,indent=1)
    for n,r in res.items():
        for c in ('north','south'):
            x=r[c]; print(n,c,'sal',x['sal_min'],x['sal_max'],round(x['sal_mean']),'corr ovr %.2f pot %.2f'%(x['corr_ovr'],x['corr_pot']),'| pay',x['pay_min'],round(x['pay_p50']),x['pay_max'],'| IA',x['ia_min'],x['ia_max'])
            print('   best OVR',x['best_ovr']['cost'],'ovr %.1f pot %.1f'%(x['best_ovr']['ovr'],x['best_ovr']['pot']),'pct<=%.1f'%x['best_ovr']['pct_cheaper'],'| compl',x['best_ovr_complete']['cost'],'| best POT',x['best_pot']['cost'],'ovr %.1f pot %.1f'%(x['best_pot']['ovr'],x['best_pot']['pot']),'| eco',x['eco']['cost'])

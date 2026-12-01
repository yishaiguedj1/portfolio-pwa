import json,sys,collections,glob,statistics
exec(open('ana/gender.py').read().split("tot=collections.Counter()")[0])
def cps(t,s,e): return len(L.norm(t))/max(0.5,e-s)
for show,vh,qcorp in (('T1','vh1','corpus_T1.json'),('T3','vh3','corpus_T3.json')):
    rm=json.load(open(f'{SP}/{vh}/refmap.json')); C=json.load(open(f'{SP}/lp/{qcorp}'))
    eps={'S%02dE%02d'%L.ep_key(o):o for o in C if L.ep_key(o)}
    od=Path(f'{SP}/{vh}/opus/he')
    H=collections.defaultdict(list); Rf=[]; CP=collections.defaultdict(list); HC=[]; LN=collections.defaultdict(int); HL=0
    for ep,info in rm.items():
        o=eps.get(ep); f=glob.glob(str(od/'*'/info['ver']))
        if not o or not f: continue
        r=L.episode(o,od,f[0].split('/')[-2],fixed=info['ver'])
        rows,R,BL=r['rows'],r['R'],r['BL']; fx=L.fix_files(o.get('tx')); T=[L.stage_texts(c,fx) for c in rows]
        # גרסה נגדית: הטיוטה הנבחרת + רק תיקוני fix שאינם cps בלבד
        alt=[]
        for c,t in zip(rows,T):
            cc=c.get('cc') if isinstance(c.get('cc'),dict) else {}
            k=set(cc.get('f0') or [])
            alt.append(t['pick'] if k and k<= {'cps','hdg','dots'} else t['f'])
        for st in ('A','pick','f','r','v','z0','z','ALT'):
            tx=alt if st=='ALT' else [t[st] for t in T]
            for h,rr in L.block_texts(BL,tx,R): H[st].append(L.norm(h))
            for c,t in zip(rows,tx):
                CP[st].append(cps(t,c['s'],c['e'])); LN[st]+=len(L.norm(t))
        for h,rr in L.block_texts(BL,[t['z'] for t in T],R): Rf.append(L.norm(rr))
        for s,e,t in R: HC.append(cps(t,s,e)); HL+=len(L.norm(t))
    print(show,'human cps med=%.1f p90=%.1f chars=%d'%(statistics.median(HC),sorted(HC)[int(.9*len(HC))],HL))
    for st in H:
        print(' ',st,'chrF=%.2f'%L.LM.chrf_corpus(H[st],Rf),'cps med=%.1f p90=%.1f chars=%d (x%.2f human)'%(statistics.median(CP[st]),sorted(CP[st])[int(.9*len(CP[st]))],LN[st],LN[st]/HL))

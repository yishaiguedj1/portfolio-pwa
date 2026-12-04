# השפעת כל קוד בודק על הקרבה לאדם, לכל שלב: Δ chrF של הבלוק כשרק הכתובית מוחלפת
import json,sys,collections,glob,statistics
exec(open('ana/gender.py').read().split("tot=collections.Counter()")[0])
STE=(('fix','pick','f','f0'),('review','f','r','f1'),('viewer','r','v','f1'),('zfinal','v','z0','z0'),('qc','z0','z','z1'))
D=collections.defaultdict(list); LEN=collections.defaultdict(list)
for show,vh,qcorp in (('T1','vh1','corpus_T1.json'),('T3','vh3','corpus_T3.json')):
    rm=json.load(open(f'{SP}/{vh}/refmap.json')); C=json.load(open(f'{SP}/lp/{qcorp}'))
    eps={'S%02dE%02d'%L.ep_key(o):o for o in C if L.ep_key(o)}
    od=Path(f'{SP}/{vh}/opus/he')
    for ep,info in rm.items():
        o=eps.get(ep); f=glob.glob(str(od/'*'/info['ver']))
        if not o or not f: continue
        r=L.episode(o,od,f[0].split('/')[-2],fixed=info['ver'])
        rows,R,BL=r['rows'],r['R'],r['BL']; fx=L.fix_files(o.get('tx')); T=[L.stage_texts(c,fx) for c in rows]
        bl={i:b for b in BL for i in b[0]}
        for name,x,y,ck in STE:
            tx=[t[x] for t in T]
            for i,t in enumerate(T):
                if L.norm(t[x])==L.norm(t[y]) or i not in bl: continue
                d=L.block_delta(bl[i],tx,i,t[y],R)
                cc=rows[i].get('cc') if isinstance(rows[i].get('cc'),dict) else {}
                codes=cc.get(ck) or ['(none)']
                lr=len(L.norm(t[y]))/max(1,len(L.norm(t[x])))
                for k in set(codes):
                    D[(show,name,k)].append(d); LEN[(show,name,k)].append(lr)
                D[(show,name,'*ALL')].append(d)
out=[]
for k in sorted(D):
    v=D[k]
    if len(v)<8: continue
    up=sum(1 for z in v if z>2); dn=sum(1 for z in v if z<-2)
    lr=statistics.median(LEN[k]) if LEN.get(k) else 0
    out.append((k,len(v),round(statistics.mean(v),2),up,dn,round(lr,2)))
    print(*k,'n=%d mean=%+.2f up=%d down=%d medLR=%.2f'%(len(v),statistics.mean(v),up,dn,lr))
json.dump([list(map(str,a)) for a in out],open('ana/fixcode.json','w'))

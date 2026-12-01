import json,sys,collections,glob
exec(open('ana/gender.py').read().split("tot=collections.Counter()")[0])
STE=(('fix','pick','f'),('review','f','r'),('viewer','r','v'),('zfinal','v','z0'),('qc','z0','z'))
S=collections.Counter()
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
        S[(show,'cues')]+=len(rows)
        for name,x,y in STE:
            for i,t in enumerate(T):
                a,b=L.norm(t[x]),L.norm(t[y])
                if a==b: continue
                S[(show,name,'changed')]+=1
                la,lb=len(a),len(b)
                if lb<la*0.85: S[(show,name,'shorter15')]+=1
                elif lb>la*1.15: S[(show,name,'longer15')]+=1
                for p,fn in (('1',first),('2',second)):
                    ga,gb=fn(t[x]),fn(t[y])
                    if ga and gb and ga!=gb:
                        S[(show,name,'gflip'+p)]+=1
                        if i in bl:
                            h=fn(' '.join(R[j][2] for j in bl[i][1]))
                            if len(h)==1: S[(show,name,'gflip'+p, 'toward_human' if gb==h else 'away' if ga==h else 'neither')]+=1
                if '||' in (t[y] or '') and '||' not in (t[x] or ''): S[(show,name,'added||')]+=1
                if '||' in (t[x] or '') and '||' not in (t[y] or ''): S[(show,name,'removed||')]+=1
for k in sorted(S,key=str): print(k,S[k])

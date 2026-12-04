import json,collections,glob,statistics as st
exec(open('ana/gender.py').read().split("tot=collections.Counter()")[0])
for show,vh,qcorp in (('T1','vh1','corpus_T1.json'),('T3','vh3','corpus_T3.json')):
    rm=json.load(open(f'{SP}/{vh}/refmap.json')); C=json.load(open(f'{SP}/lp/{qcorp}'))
    eps={'S%02dE%02d'%L.ep_key(o):o for o in C if L.ep_key(o)}; od=Path(f'{SP}/{vh}/opus/he')
    DS=[];DE=[];DUR=[];HD=[];N=collections.Counter()
    for ep,info in rm.items():
        o=eps.get(ep); f=glob.glob(str(od/'*'/info['ver']))
        if not o or not f: continue
        r=L.episode(o,od,f[0].split('/')[-2],fixed=info['ver']); rows,R,BL=r['rows'],r['R'],r['BL']
        N['cues']+=len(rows); N['human']+=len(R)
        for c,rr in BL:
            N['blk_%s'%('1:1' if len(c)==1 and len(rr)==1 else 'n:1' if len(rr)==1 else '1:n' if len(c)==1 else 'n:m')]+=1
            if len(c)==1 and len(rr)==1:
                a=rows[c[0]]; h=R[rr[0]]
                DS.append(a['s']-h[0]); DE.append(a['e']-h[1]); DUR.append(a['e']-a['s']); HD.append(h[1]-h[0])
    q=lambda v:'med %+.2f p10 %+.2f p90 %+.2f'%(st.median(v),sorted(v)[len(v)//10],sorted(v)[9*len(v)//10])
    print(show,dict(N)); print('  start ours-human',q(DS)); print('  end   ours-human',q(DE)); print('  dur ours',q(DUR),'| human',q(HD))
    print('  share start >0.3s early %.0f%%, >0.3s late %.0f%%'%(100*sum(1 for x in DS if x<-.3)/len(DS),100*sum(1 for x in DS if x>.3)/len(DS)))

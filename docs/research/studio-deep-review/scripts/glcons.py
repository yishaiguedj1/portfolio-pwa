import json,re,collections,sys
sys.path.insert(0,'/home/user/portfolio-pwa/tools'); import importlib.util
spec=importlib.util.spec_from_file_location('lvh','/home/user/portfolio-pwa/tools/learn-vs-human.py'); L=importlib.util.module_from_spec(spec); sys.argv=['x']; spec.loader.exec_module(L)
shows=json.load(open('ana/shows.json'))
for show,f in (('T1','lp/corpus_T1.json'),('T3','lp/corpus_T3.json')):
    C=json.load(open(f)); M=collections.defaultdict(collections.Counter); EP=collections.defaultdict(set)
    eps=0
    for o in C:
        g=(o.get('tx') or {}).get('tr/glossary.tsv') or ''
        if not g: continue
        eps+=1
        for ln in g.splitlines()[1:]:
            p=ln.split('\t')
            if len(p)<2: continue
            en,he=p[0].strip(),p[1].strip()
            if not en or not he or not en[:1].isupper(): continue
            M[en.lower()][he]+=1; EP[en.lower()].add(o['id'])
    multi=[k for k in M if len(EP[k])>=3]
    incon=[k for k in multi if len(M[k])>1]
    occ=sum(sum(M[k].values()) for k in incon); minor=sum(sum(M[k].values())-max(M[k].values()) for k in incon)
    print(show,'eps',eps,'terms in>=3 eps',len(multi),'with >1 Hebrew form',len(incon),'| occurrences off-majority',minor,'of',occ)
    # שמות דוברים מהטבלה: אותו שם עברי — כמה כתיבים
    SP=collections.Counter()
    for o in C:
        for r in (o.get('sp') or {}).values() if isinstance(o.get('sp'),dict) else (o.get('sp') or []):
            n=(r.get('n') if isinstance(r,dict) else '') or ''
            SP[re.sub(r'\s*\(.*','',n).strip()]+=1
    print('  distinct speaker names',len(SP))

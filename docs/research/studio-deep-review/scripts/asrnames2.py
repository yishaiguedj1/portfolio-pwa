import json,re,difflib,collections
C=json.load(open('lp/corpus.json'))
S=collections.Counter(); PER=[]
for o in C:
    tx=o.get('tx') or {}
    if 'en.ref.txt' not in tx or not o.get('wd'): continue
    rt=re.findall(r"[A-Za-z0-9']+",re.sub(r'\[[^\]]*\]','',tx['en.ref.txt'])); R=[w.lower() for w in rt]
    cap=collections.Counter(w.lower() for w in rt if w[:1].isupper()); tot=collections.Counter(R)
    names={w for w in tot if tot[w]>=2 and cap[w]/tot[w]>=0.9 and len(w)>2 and w not in ('the','and','you','okay','yeah','what','well','hey','but','why','how','who','oh','no','yes','so','come','look','wait','god','thank','thanks','please','oops','whoa','hello','sorry','alright','all','well')}
    H=[t for w in o['wd'] for t in re.findall(r"[a-z0-9']+",w[0].lower())]
    hs=collections.Counter(H); gl=(tx.get('tr/glossary.tsv') or '').lower()
    sm=difflib.SequenceMatcher(None,H,R,autojunk=False)
    nerr=0; ntot=sum(tot[w] for w in names)
    for op,a1,a2,b1,b2 in sm.get_opcodes():
        if op=='replace' and a2-a1==b2-b1:
            for i,j in zip(range(a1,a2),range(b1,b2)):
                if R[j] in names:
                    nerr+=1; S['name_sub']+=1
                    if hs[R[j]]>0: S['correct_form_elsewhere']+=1
                    if R[j] in gl: S['correct_in_glossary']+=1
                    if re.search(r'\b'+re.escape(H[i])+r'\b',gl): S['wrong_in_glossary']+=1
        if op=='equal':
            S['name_ok']+=sum(1 for j in range(b1,b2) if R[j] in names)
    S['eps']+=1; PER.append(nerr)
print(dict(S)); print('name substitution rate %.1f%%'%(100*S['name_sub']/(S['name_sub']+S['name_ok']))); PER.sort(); print('per ep median',PER[len(PER)//2],'p90',PER[9*len(PER)//10],'max',PER[-1])

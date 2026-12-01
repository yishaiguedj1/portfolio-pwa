# סיווג אוטומטי של DIFF/EXTRA לפי שורש (בדיקת העומק, גל 12): python3 -I tools/fund-deep/cls.py <תיקיית verify> <תיקיית הצילום> [out.json]
import json,sys,os,collections,re
W,SW=sys.argv[1],sys.argv[2]; OUT=sys.argv[3] if len(sys.argv)>3 else None
C=collections.Counter(); ex=collections.defaultdict(list); per=collections.defaultdict(collections.Counter); rows=[]
def rel(a,b):
    try: return abs(a-b)/max(abs(b),1e-9)
    except Exception: return None
for f in sorted(os.listdir(W+'/out')):
    if not f.endswith('.json') or f.endswith(('.der.json','.meta.json')): continue
    s=f[:-5]
    try: disp=json.load(open(SW+'/disp/'+f))
    except Exception: disp={}
    snap={}
    try: snap=json.load(open(SW+'/snap/'+f))
    except Exception: pass
    tags=disp.get('tags') or {}; fy=set(snap.get('fy') or [])
    nf=None
    for r in json.load(open(W+'/out/'+f)):
        v=r['verdict']
        if v not in ('DIFF','EXTRA'): continue
        m,mode,end,o,e=r['m'],r['mode'],r['end'],r.get('ours'),r.get('exp'); why=r.get('why') or ''
        q4 = mode=='q' and end in fy
        if m=='eq' and tags.get('eq','').startswith('StockholdersEquityIncluding'): b='F47 הון כולל זכויות מיעוט (א, mergeTags)'
        elif q4 and m in ('eps','sh'): b='רבעון 4 — רווח למניה/מניות מחושבים (מחכה להודעה לעיתונות, V8K)'
        elif q4 and m=='dps': b='רבעון 4 — דיבידנד למניה מחושב (שנה פחות 3 רבעונים; ג — השנה לא בדוחות)'
        elif v=='EXTRA' and m in ('sh','eps','dps') and mode=='q': b='רבעון — למניה/מניות בלי שורה מודפסת (ג)'
        elif o is not None and e is not None and e!=0 and abs(o+e)<=abs(e)*0.005: b='סימן הפוך (ב/ד — כיוון התגית)'
        elif o is not None and e not in (None,0) and any(abs(o/e-k)<0.01*k for k in (2,0.5,3,1/3,4,0.25,8,0.125,10,0.1)) and m in ('sh','eps','dps'): b='יחס פיצול (ב — פיצול שלא זוהה)'
        elif m=='debt' and rel(o,e) is not None and rel(o,e)<0.03: b='חוב — הפרש קטן (<3%; ד — שורה בגבול ההגדרה)'
        elif m=='debt': b='חוב — הפרש גדול (א/ד — לבדיקה)'
        elif e is not None and rel(o,e) is not None and rel(o,e)<0.002: b='עיגול (<0.2%)'
        elif 'מצטבר' in why and 'מודפס: []' in why: b='רבעון מחושב מהמצטבר בלי שורה מודפסת (ד)'
        elif v=='EXTRA': b='EXTRA — אחר'
        else: b='DIFF — אחר (שורה מודפסת אחרת)'
        k=(v,b); C[k]+=1; per[b][s]+=1
        if len(ex[k])<4: ex[k].append((s,m,mode,end,o,e))
        rows.append((s,v,m,mode,end,o,e,b))
for k,n in sorted(C.items(), key=lambda x:-x[1]):
    print(n,k[0],k[1],' · ',', '.join('%s:%d'%x for x in per[k[1]].most_common(6)))
    for e in ex[k][:2]: print('     ',e)
if OUT: json.dump(rows,open(OUT,'w'),ensure_ascii=False)

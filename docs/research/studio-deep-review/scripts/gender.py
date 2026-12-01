# מגדר מול התרגום האנושי: גוף ראשון ופנייה בגוף שני, לכל בלוק מיושר
import json,sys,re,glob,os,collections,importlib.util
SP=os.environ.get('SNB_SP','.')   # תיקיית העבודה: lp/ (learn-pull --all), vh1/ ו־vh3/ (learn-vs-human)
spec=importlib.util.spec_from_file_location('lvh','/home/user/portfolio-pwa/tools/learn-vs-human.py'); L=importlib.util.module_from_spec(spec); sys.argv=['x']; spec.loader.exec_module(L)
from pathlib import Path
P1=('יודע יודעת,חושב חושבת,מצטער מצטערת,בטוח בטוחה,מבין מבינה,אוהב אוהבת,הולך הולכת,צריך צריכה,יכול יכולה,מתכוון מתכוונת,שמח שמחה,עייף עייפה,מרגיש מרגישה,'
 'מאמין מאמינה,זוכר זוכרת,מדבר מדברת,בא באה,נשבע נשבעת,מבטיח מבטיחה,אומר אומרת,מחפש מחפשת,מוכן מוכנה,נשוי נשואה,רעב רעבה,מפחד מפחדת,עובד עובדת,'
 'מת מתה,מנסה_ מנסה__,גאה_ גאה__,לבד_ לבד__,רציני רצינית,מבולבל מבולבלת,עסוק עסוקה,חולה_ חולה__,נרגש נרגשת,מתרגש מתרגשת,מודאג מודאגת,סקרן סקרנית,'
 'משוגע משוגעת,טיפש טיפשה,מאוהב מאוהבת,כועס כועסת,עצוב עצובה,מסכים מסכימה,מקווה_ מקווה__,מבקש מבקשת,חוזר חוזרת,נכנס נכנסת,יוצא יוצאת,נשאר נשארת,'
 'מתחיל מתחילה,לוקח לוקחת,נותן נותנת,שונא שונאת,מעדיף מעדיפה,מכיר מכירה,גר גרה,מתחתן מתחתנת,מתגעגע מתגעגעת,רגוע רגועה,מושלם מושלמת,נורא_ נורא__,'
 'אמור אמורה,חייב חייבת,מוכרח מוכרחת,רוצה_ רוצה__,קורא קוראת,כותב כותבת,שומע שומעת,רואה_ רואה__,מקשיב מקשיבה,ממהר ממהרת,מאחר מאחרת,טועה_ טועה__,צודק צודקת,'
 'מוותר מוותרת,מסתדר מסתדרת,מתלבט מתלבטת,נבוך נבוכה,המום המומה,בהריון_ בהריון__,רווק רווקה,פנוי פנויה,שיכור שיכורה,ער ערה,ישן ישנה')
M,F=set(),set()
for p in P1.split(','):
    a,b=p.split()
    if not a.endswith('_'): M.add(a); F.add(b)
def toks(t): return re.findall(r'[א-ת"\']+',(t or '').replace('||',' ').replace('|',' '))
def first(t):
    w=toks(t); out=set()
    for i,x in enumerate(w):
        if x in('אני','שאני','ואני','כשאני','אנוכי'):
            for y in w[i+1:i+4]:
                y2=y[1:] if y[:1] in 'ו' and len(y)>3 else y
                if y2 in M: out.add('m'); break
                if y2 in F: out.add('f'); break
    return out
P2M={'אתה','ואתה','שאתה','כשאתה','בוא','תגיד','תקשיב','תסתכל','תירגע','תפסיק','תן','שב','תשמע','תחשוב','תעזוב','תשתוק','תאמין','תבטיח','תזוז','תסלח','תחכה'}
P2F={'בואי','תגידי','תקשיבי','תסתכלי','תירגעי','תפסיקי','תני','שבי','תשמעי','תחשבי','תעזבי','תשתקי','תאמיני','תבטיחי','תזוזי','תסלחי','תחכי','תעשי','תראי'}
def second(t):
    w=toks(t); out=set()
    for i,x in enumerate(w):
        if x in P2M: out.add('m')
        elif x in P2F: out.add('f')
        elif x in('את','ואת','שאת','כשאת') and i+1<len(w):
            y=w[i+1]
            if y in F: out.add('f')
            elif y in('לא',) and i+2<len(w) and w[i+2] in F: out.add('f')
        elif x in('אתם','ואתם','שאתם'): out.add('pl')
        elif x in('אתן','ואתן'): out.add('fpl')
    return out
def gnorm(g):
    g=g or ''
    if g.startswith('גבר') or g.startswith('זכר'): return 'm'
    if g.startswith('איש') or g.startswith('נקב') or g.startswith('אשה'): return 'f'
    return '?'
UNK=re.compile(r'לא (ברור|מזוהה|ידוע|ודאי)|/| או ')
tot=collections.Counter(); ex=collections.defaultdict(list); per_ep={}
for show,vh,qcorp in (('T1','vh1','corpus_T1.json'),('T3','vh3','corpus_T3.json')):
    rm=json.load(open(f'{SP}/{vh}/refmap.json'))
    C=json.load(open(f'{SP}/lp/{qcorp}'))
    eps={}
    for o in C:
        k=L.ep_key(o)
        if k: eps['S%02dE%02d'%k]=o
    od=Path(f'{SP}/{vh}/opus/he')
    for ep,info in rm.items():
        o=eps.get(ep); ver=info['ver']
        f=glob.glob(str(od/'*'/ver))
        if not o or not f: continue
        imdb=f[0].split('/')[-2]
        r=L.episode(o,od,imdb,fixed=ver)
        if not r: continue
        rows,R,BL=r['rows'],r['R'],r['BL']
        fx=L.fix_files(o.get('tx'))
        T=[L.stage_texts(c,fx) for c in rows]
        sp=o.get('sp') or {}; vg=o.get('vg') or {}
        c_ep=collections.Counter()
        for cidx,ridx in BL:
            href=' '.join(R[j][2] for j in ridx)
            for stage in ('A','z'):
                ours=' '.join(T[i][stage] or '' for i in cidx)
                for person,fn in (('1',first),('2',second)):
                    a,b=fn(ours),fn(href)
                    if len(a)==1 and len(b)==1:
                        ag=(a==b); tot[(show,stage,person,'agree' if ag else 'dis')]+=1
                        if stage=='z': c_ep[(person,ag)]+=1
                        if stage=='z' and person=='1' and not ag:
                            labs={rows[i]['k'] for i in cidx}
                            if len(labs)==1:
                                k=labs.pop(); tg=gnorm((sp.get(k) or {}).get('g')); hg=next(iter(b)); nm=(sp.get(k) or {}).get('n','')
                                cause=('table_wrong' if tg not in('?',) and tg!=hg else 'table_unknown' if tg=='?' else 'translation')
                                if UNK.search(nm or ''): cause+='+unk_name'
                                if k not in sp: cause='label_not_in_table'
                                tot[(show,'1dis_cause',cause)]+=1
                                vv=(vg.get(k) or {}).get('g'); tot[(show,'1dis_vg',vv==hg if vv in('m','f') else '?')]+=1
                                if len(ex[cause])<6: ex[cause].append((show,ep,rows[cidx[0]]['en'][:90],ours[:70],href[:70],tg,hg,vv))
                            else: tot[(show,'1dis_cause','multi_speaker_block')]+=1
                        if stage=='z' and person=='2' and not ag and len(ex['2nd'])<12:
                            ex['2nd'].append((show,ep,rows[cidx[0]]['en'][:90],ours[:70],href[:70]))
        per_ep[(show,ep)]=dict(c_ep)
for k in sorted(tot,key=str): print(k,tot[k])
json.dump({str(k):v for k,v in ex.items()},open(SP+'/ana/gender_ex.json','w'),ensure_ascii=False,indent=1)

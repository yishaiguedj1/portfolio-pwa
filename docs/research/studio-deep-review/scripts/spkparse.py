# שכיחות כשלי הפענוח של טבלת הדוברים בתדריכים שבמאגר
import json,re,sys,collections
sys.path.insert(0,'/home/user/portfolio-pwa/translator')
from vt.translate import speakers_from_brief, _SPK_LABEL
C=json.load(open('lp/corpus.json'))
S=collections.Counter(); ex=collections.defaultdict(list)
for o in C:
    tx=o.get('tx') or {}
    b=next((v for k,v in tx.items() if k.endswith('brief.md') and isinstance(v,str)),None)
    if not b: continue
    S['briefs']+=1
    used={x.get('k') for x in o.get('cu',[]) if x.get('k')}
    p=speakers_from_brief(b)
    rows=collections.defaultdict(list)   # כל שורת טבלה שהתא הראשון שלה מכיל תווית
    for ln in b.splitlines():
        l=ln.strip()
        if not l.startswith('|'): continue
        c0=l.strip('|').split('|')[0]
        for lab in re.findall(r'S\d{1,2}',c0): rows[lab].append(l)
    tab_labels=set(rows)
    if tab_labels and not p: S['table_lost_all']+=1; ex['lost'].append(o['id'])
    if any('`S' in l for v in rows.values() for l in v): S['backtick_rows']+=1
    multi=[l for v in rows.values() for l in v if len(re.findall(r'S\d{1,2}',l.strip('|').split('|')[0]))>1]
    if multi: S['multi_label_cell_briefs']+=1; S['multi_label_cells']+=len(multi)
    dup=[k for k,v in rows.items() if len(v)>1]
    if dup: S['label_in_2plus_rows_briefs']+=1; S['label_in_2plus_rows']+=len(dup)
    missing=tab_labels-set(p)
    if missing: S['briefs_with_label_in_table_not_parsed']+=1; S['labels_not_parsed']+=len(missing)
    S['used_labels']+=len(used); S['used_not_in_parsed']+=len(used-set(p))
    S['used_not_in_any_table_row']+=len(used-tab_labels)
    # מגדר: האם gender_of היה מחזיר משהו
    for k,v in p.items():
        g=v['gender']
        if not g: S['g_empty']+=1
        elif not re.search('נקבה|אישה|זכר|גבר',g): S['g_unrecognized']+=1; ex['g'].append(g)
        if re.search('לא ודאי|\\?',g): S['g_uncertain']+=1
    # השם: סוגריים שנמחקו
    for ln in b.splitlines():
        m=re.search(r'\(לא ודאי\)',ln)
        if m and ln.strip().startswith('|'): S['name_cells_with_uncertain_paren']+=1
for k in sorted(S): print(k,S[k])
print('g unrecognized samples:',collections.Counter(ex['g']).most_common(8))

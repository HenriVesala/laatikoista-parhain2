# Tarkistaa laatikoiden tilastosäännöt: python3 scripts/check-stats.py
import re, sys, statistics as st
s=open(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', 'src', 'game', 'characters.ts')).read()
rows = re.findall(r"  (\w+): \{\n    id: '\w+',.*?power: (\d+), speed: (\d+), jump: (\d+), juice: (\d+), guard: (\d+), hp: (\d+)", s, re.S)
C={r[0]:[int(x) for x in r[1:]] for r in rows}
N=['power','speed','jump','juice','guard','hp']
START=['lanttu','peruna','porkkana']; CHAL=['bataatti','makaroni','lihaperuna','kaali','punajuuri','silakka','jansson']
norm=lambda v,i: (v-100)/4.4 if i==5 else v   # kestävyys samalle asteikolle (100..144 -> 0..10)
ok=True
def bad(msg):
    global ok; ok=False; print("  ✗", msg)
print(f"{'':12}"+"".join(f"{n:>7}" for n in N)+"    hajonta")
for k,v in C.items(): print(f"{k:12}"+"".join(f"{x:>7}" for x in v)+f"   {st.pstdev([norm(x,i) for i,x in enumerate(v)]):6.2f}")
print("Ykköset:")
tops={}
for i,n in enumerate(N):
    mx=max(v[i] for v in C.values()); h=[k for k,v in C.items() if v[i]==mx]
    print(f"  {n}: {h}")
    if len(h)>1: bad(f"{n}: jaettu ykkönen {h}")
    for x in h: tops.setdefault(x,[]).append(n)
for k,t in tops.items():
    if len(t)>1: bad(f"{k} johtaa useassa: {t}")
if 'maksa' in tops: bad("maksa on ykkönen")
print("Aloituslaatikot:")
sv=lambda k,i: C[k][i]
if not (sv('peruna',4)>max(sv(k,4) for k in START if k!='peruna') and sv('peruna',5)>max(sv(k,5) for k in START if k!='peruna')): bad("peruna ei paras torjunta+kestävyys aloituksista")
if not sv('lanttu',0)>max(sv(k,0) for k in START if k!='lanttu'): bad("lanttu ei paras voima")
if not (sv('porkkana',1)>max(sv(k,1) for k in START if k!='porkkana') and sv('porkkana',2)>max(sv(k,2) for k in START if k!='porkkana')): bad("porkkana ei nopein+paras hyppy")
print("Selvä etu jokaiseen (≥2 p tai ≥10 kestävyyttä):")
for a in C:
    for b in C:
        if a==b: continue
        adv=[N[i] for i in range(6) if C[a][i]-C[b][i] >= (10 if i==5 else 2)]
        if not adv: bad(f"{a} ei ole missään selvästi parempi kuin {b}")
print("Maksa vs muiden keskiarvo:")
for i,n in enumerate(N):
    avg=st.mean(v[i] for k,v in C.items() if k!='maksa'); d=C['maksa'][i]-avg
    print(f"  {n}: maksa {C['maksa'][i]} / ka {avg:.1f} ({d:+.1f})")
    if d < (8 if i==5 else 0.8): bad(f"maksa ei selvästi yli keskiarvon: {n}")
hs=lambda ks: st.mean(st.pstdev([norm(x,i) for i,x in enumerate(C[k])]) for k in ks)
print(f"Hajonta: aloitus {hs(START):.2f}, haastajat {hs(CHAL):.2f}")
if min(st.pstdev([norm(x,i) for i,x in enumerate(C[k])]) for k in CHAL) <= max(st.pstdev([norm(x,i) for i,x in enumerate(C[k])]) for k in START): bad("joku haastaja hajoaa vähemmän kuin joku aloituslaatikko")
print("OK" if ok else "EI KELPAA")

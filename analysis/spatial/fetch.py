from pathlib import Path
import urllib.request as u,urllib.parse as p,gzip,time,numpy as np,struct
url=(Path(__file__).resolve().parents[1]/'tides/url').read_text().strip()
def request(q):
 r=u.urlopen(u.Request(url+'.dods?'+p.quote(q,safe=',:'),headers={'Accept-Encoding':'gzip','User-Agent':'Tidalmap/1.0'}),timeout=120)
 raw=r.read()
 if raw[:2]==b'\x1f\x8b':raw=gzip.decompress(raw)
 return raw.split(b'Data:\n',1)[1]
reg='[90:238][139:403]'
if not Path('geo').exists():Path('geo').write_bytes(request(','.join(i+reg for i in ['latitude','longitude','H0'])))
for i in range(0,832,32):
 file=Path('t%03d'%i)
 if file.exists():continue
 a=696000+i*43
 q=f'[{a}:43:{a+31*43}]'+reg
 for j in range(4):
  try:
   t=time.time();b=request('XE'+q+',DELTA_XE'+q);print(i,len(b),b[:12],time.time()-t,flush=True)
   assert len(b)>10000000
   file.write_bytes(b);break
  except Exception as e:print(str(e)[:100],flush=True);time.sleep(3)
 else:break

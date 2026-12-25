from point import *
import datetime as dt, re,os,time
def idx(date):
 return int(((dt.datetime.fromisoformat(date)-dt.datetime(1900,1,1)).total_seconds()-3345062400)/900)
for start in range(idx('2025-11-01'),idx('2026-12-01'),96*31):
 end=min(start+96*31,idx('2026-12-01'))-1
 name=str(start)+'.csv'
 if os.path.exists(name):continue
 q=f"[{start}:8:{end}][{os.getenv('ROW','177')}][{os.getenv('COL','207')}]"
 for n in range(3):
  try:
   s=get('XE'+q+',DELTA_XE'+q)
   data=re.findall(r'\[\d+\]\[0\], (-?\d+)',s)
   stamps=s.split('XE.time[')[1].split('\n')[1].split(', ')
   assert len(data)==len(stamps)*2
   with open(name,'w') as f:
    for t,x,d in zip(stamps,data,data[len(stamps):]):print(int(float(t)),x,d,file=f)
   print(name,len(stamps),flush=True);break
  except Exception as e:print(e,flush=True);time.sleep(2)

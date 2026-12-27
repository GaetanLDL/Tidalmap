import numpy as np,struct
from pathlib import Path
def read(name,fmt):
 b=Path(name).read_bytes();j=0;out=[]
 for dt in fmt:
  for k in range(3 if dt!='i' else 4):
   n,m=struct.unpack_from('>ii',b,j);j+=8;assert n==m
   dtype='>'+ (dt if not k else 'd' if k==1 and dt=='i' else 'f')
   a=np.frombuffer(b,dtype,count=n,offset=j);j+=a.nbytes
   if k==0:out.append(a.reshape(-1,149,265))
   if k==1 and dt=='i':out.append(a-2208988800)
 assert j==len(b)
 return out
lat,lon,h0=[a[0] for a in read('geo','ddf')]

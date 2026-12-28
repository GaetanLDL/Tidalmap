import numpy as np,pyproj,base64,json,re
from terrain_codec import decode
from terrain_paths import terrain
from pathlib import Path
from scipy.ndimage import binary_propagation
def arrays(file,prefix):
 s=Path(file).read_text().split(prefix+'[')[1].split('\n\n')[0]
 return np.array([np.fromstring(line.split(', ',1)[1],sep=', ') for line in s.splitlines()[1:] if line.startswith('[')])
lat,lon=[arrays('coord',v+'.'+v) for v in ['latitude','longitude']]
x,y=pyproj.Transformer.from_crs(4326,2154,always_xy=True).transform(lon,lat)
a,b=[arrays('time',v+'.'+v).reshape(97,34,42) for v in ['XE','DELTA_XE']]
z,r=decode((terrain/'0220_6880/mobile.zst').read_bytes(),625)
water=(r<=1400)|(z==65535)
seed=np.zeros_like(water);seed[0]=water[0]
sea=binary_propagation(seed,mask=water)
nodes=[]
for i,j in np.ndindex(lat.shape):
 u,v=int((x[i,j]-220000)//8),int((6880000-y[i,j])//8)
 if 0<=u<625 and 0<=v<625 and sea[v,u] and min(a[:,i,j].min(),b[:,i,j].min())>-32768:
  curve=a[:,i,j]-b[:,i,j]
  if (curve==curve.min()).sum()>=12:continue  # reject long clipped low-water plateaux
  nodes.append([u,v,156+i,189+j,(a[:,i,j]-b[:,i,j]).astype(int).tolist()])
print(len(nodes),sea.mean(),x[21,18],y[21,18])
base=np.where(~sea,0,np.where(z==65535,1,np.clip(110+(z.astype(float)-32768)/5,2,255))).astype('uint8')
Path('data').write_text('const nodes='+json.dumps(nodes,separators=(',',':'))+';const mask=Uint8Array.from(atob("'+base64.b64encode(base).decode()+'"),c=>c.charCodeAt(0));')

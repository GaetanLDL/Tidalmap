"""Fit complex scale factors against the existing Renote astronomical basis.
Run in the data work directory with the Tidalmap source on PYTHONPATH."""
from load import read,lat,lon
from pathlib import Path
from pack_littoral import sources
from terrain_codec import decode
import numpy as np, json, pyproj, sys
from scipy.ndimage import binary_propagation
root=Path(__file__).resolve().parents[2]
models=json.loads((root/'harmonics.json').read_text())
ref=models['renote']
series=[]
times=[]
for start in range(0,832,32):
 x,t,d,td=read('t%03d'%start,'ii')
 assert np.array_equal(t,td)
 times.extend(t)
 series.append(np.where((x==-32768)|(d==-32768),np.nan,(x-d)*.0015259255).astype('f'))
t=np.array(times)
print(t[[0,-1]].astype('datetime64[s]'),flush=True)
Y=np.vstack(series).reshape(len(t),-1)
del series
usable=np.isfinite(Y).sum(1)>1000
Y,t=Y[usable],t[usable]
hours=(t-models['epoch']/1000)/3600
j=(hours//168).astype(int); f=(hours/168-j)[:,None]
c=np.array(ref['coeff'])
c=(c[:,::2]+1j*c[:,1::2])
norm=np.abs(c[0])
b=((1-f)*c[j]+f*c[j+1])*np.exp(1j*hours[:,None]*ref['omega'])/norm
A=np.stack([b.real,-b.imag],2).reshape(len(t),-1)
A=np.column_stack([np.ones(len(t)),A])
train=np.arange(len(t))%13!=6
print('condition',np.linalg.cond(A[train]),flush=True)
x,y=pyproj.Transformer.from_crs(4326,2154,always_xy=True).transform(lon,lat)
u,v=((x-210000)//8).astype(int),((6890000-y)//8).astype(int)
h,w=3750,6875
zsea=np.zeros((h,w),bool)
void=np.ones_like(zsea)
for (xx,yy),folder in sources(Path(sys.argv[1])).items():
 z,r=decode((folder/'mobile.zst').read_bytes(),625)
 a,b=(6890-yy)*125,(xx-210)*125
 ix=np.s_[a:a+625,b:b+625]
 void[ix]=z==65535
 zsea[ix]=(z!=65535)&(r<=1200)
seed=np.zeros_like(void);seed[0]=void[0]
sea=zsea|binary_propagation(seed,mask=void)
np.save('sea.npy',sea)
inside=(u>=0)&(u<w)&(v>=0)&(v<h)
good=np.zeros_like(inside)
good[inside]=sea[v[inside],u[inside]]
valid=np.flatnonzero(good.ravel()&np.isfinite(Y).all(0))
measured=Y[:,valid].astype(float)
co=np.linalg.lstsq(A[train],measured[train],rcond=None)[0]
res=(A@co-measured)
rms=np.mean(res[~train]**2,axis=0)**.5
# Exclude clipped, intermittent or non-tidal model cells.
print('candidates',len(valid),np.percentile(rms,[5,50,95]),np.percentile(co[0],[5,50,95]))
ok=(rms<.16)&(abs(co[0])<.20)&(measured.min(0)<-2.5)&(measured.max(0)>2.5)&((measured==measured.min(0)).sum(0)<12)
print('inside, measured, accepted',good.sum(),len(valid),ok.sum(),'holdout rms cm',np.percentile(100*rms[ok],[0,50,95,100]),flush=True)
valid=valid[ok]
xy=np.column_stack([u.ravel()[valid],v.ravel()[valid]])
# Smooth mean level IGN69 anchored at the six existing local estimates.
refs=[(177,207,'renote'),(194,325,'pleubian'),(144,175,'milliau'),(181,263,'portblanc'),(174,230,'perros'),(162,181,'grande')]
pts=np.array([[u[i-90,j-139],v[i-90,j-139]] for i,j,_ in refs])
weights=1/np.maximum(1,((xy[:,None]-pts)**2).sum(2))
mean=weights@np.array([models[k]['mean'] for _,_,k in refs])/weights.sum(1)
co[0,ok]=mean
values=co[:,ok].T.copy()
np.save('xy.npy',xy)
np.save('co.npy',values)
for i,j,name in refs:
 a=np.argmin(((xy-[u[i-90,j-139],v[i-90,j-139]])**2).sum(1))
 print(name,xy[a],np.hypot(*(xy[a]-[u[i-90,j-139],v[i-90,j-139]]))*8,values[a,0])
with open('in','wb') as out:
 out.write(f'{w} {h}\n'.encode())
 out.write((sea.astype('u1')+48).tobytes())
 out.write(b'\n')
 np.savetxt(out,xy[:,0]+w*xy[:,1],fmt='%d')

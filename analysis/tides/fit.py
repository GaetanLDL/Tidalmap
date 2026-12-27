"""Generate harmonic envelopes for Renote, Pleubian and Roscoff from local cached inputs."""
import sys,glob,json,numpy as np
from utide import solve
from utide.harmonics import ut_E
from datetime import datetime,timezone
def ts(t):
 return int(datetime.fromisoformat(t).replace(tzinfo=timezone.utc).timestamp())
first=ts('2019-12-01')
def prepare(t,h,latitude,local,datum=.45):
    names='MM MSF MF Q1 O1 NO1 P1 K1 J1 OO1 EPS2 2N2 MU2 N2 NU2 M2 LDA2 L2 T2 S2 K2 ETA2 2SM2 MO3 M3 MK3 MN4 M4 SN4 MS4 MK4 2MK5 2MN6 M6 2MS6'.split()
    if not local:names+=['S4','M8']
    result=solve(t.astype('datetime64[s]'),h,lat=latitude,constit=names,trend=False,conf_int='none',verbose=False,method='ols')
    a=result.aux
    print(len(t),result.mean,list(zip(result.name[:9],result.A[:9].round(3))))
    omega=a.frq*2*np.pi
    def basis(tt):
        return ut_E(tt/86400+719163,a.reftime,a.frq,a.lind,latitude,[False]*4,[]) * (result.A*np.exp(-1j*np.deg2rad(result.g)))
    # Remove linear astronomical rotation, leaving slowly changing nodal factors.
    times=np.arange(first,ts('2036-02-01'),7*86400)
    env=basis(times)*np.exp(-1j*np.outer((times-first)/3600,omega))
    mean=datum if local else result.mean
    def pred(tt):
        return mean+basis(tt).real.sum(axis=1)
    print('fit rms',np.std(pred(t)-h))
    if local:
        test=np.loadtxt('test.csv')
        mask=(test[:,1:]!=-32768).all(axis=1)
        test=test[mask]
        obs=(test[:,1]-test[:,2])*.0015259255
        yy=pred(test[:,0]-2208988800)
        print('holdout',len(yy),obs.mean(),yy.mean(),np.std(obs-yy), np.sqrt(np.mean((obs+datum-yy)**2)))
        tt=np.arange(ts('2026-12-23'),ts('2026-12-30'),60)
        yh=pred(tt)
        for k in np.flatnonzero(np.diff(np.sign(np.diff(yh))))+1:
            print(datetime.fromtimestamp(int(tt[k])+3600,timezone.utc).strftime('%d %H:%M'),round(yh[k],2))
    return dict(mean=mean,names=result.name.tolist(),omega=omega.tolist(),coeff=np.stack([env.real,env.imag],axis=-1).reshape(len(times),-1).round(7).tolist())
if __name__=='__main__':
    data=np.vstack([np.loadtxt(f) for f in sorted(glob.glob('[0-9]*.csv'))])
    valid=(data[:,1:]!=-32768).all(axis=1)&(data[:,0]-2208988800<ts('2026-12-01'))
    t,x,d=data[valid].T
    if {'--pleubian','--milliau','--portblanc','--perros','--grande'}.intersection(sys.argv):
        from pathlib import Path
        target=Path(__file__).resolve().parents[2]/'harmonics.json'
        stations=json.loads(target.read_text())
        assert len(t)>4600 and len(set(t))==len(t) and stations['epoch']==first*1000
        if '--grande' in sys.argv:
            stations['grande']=prepare(t-2208988800,(x-d)*.0015259255,48.811196,True,.437)
        elif '--perros' in sys.argv:
            stations['perros']=prepare(t-2208988800,(x-d)*.0015259255,48.838232,True,.531)
        elif '--portblanc' in sys.argv:
            stations['portblanc']=prepare(t-2208988800,(x-d)*.0015259255,48.854003,True,.432)
        elif '--milliau' in sys.argv:
            stations['milliau']=prepare(t-2208988800,(x-d)*.0015259255,48.770642,True,.437)
        else:
            stations['pleubian']=prepare(t-2208988800,(x-d)*.0015259255,48.883292,True,.426)
        target.write_text(json.dumps(stations,separators=(',',':')))
        raise SystemExit
    stations={'epoch':first*1000,'renote':prepare(t-2208988800,(x-d)*.0015259255,48.844991,True)}
    rt,rh=np.loadtxt('ros.txt').T
    stations['roscoff']=prepare(rt,rh,48.718426,False)
    json.dump(stations,open('harmonics.json','w'),separators=(',',':'))

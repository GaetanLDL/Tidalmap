import os
import urllib.request as u,urllib.parse as p
url=open(os.path.join(os.path.dirname(__file__),'url')).read().strip()
def get(q):
 return u.urlopen(url+'.ascii?'+p.quote(q,safe=',:'),timeout=120).read().decode().split('-----\n')[-1]

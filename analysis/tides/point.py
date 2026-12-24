import urllib.request as u,urllib.parse as p
url=open('url').read().strip()
def get(q):
 return u.urlopen(url+'.ascii?'+p.quote(q,safe=',:'),timeout=120).read().decode().split('-----\n')[-1]

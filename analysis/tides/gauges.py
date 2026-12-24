import urllib.request,json,datetime as dt,calendar,time
with open('ros.txt','w') as f:
 for m in range(1,13):
  k='2025-%02d-'%m
  url='https://services.data.shom.fr/maregraphie/observation/json/54?sources=4&dtStart='+k+'01T00:00:00Z&dtEnd='+k+str(calendar.monthrange(2025,m)[1])+'T23:59:59Z'
  d=json.load(urllib.request.urlopen(url,timeout=12))['data']
  for r in d:
   t=dt.datetime.strptime(r['timestamp'],'%Y/%m/%d %H:%M:%S').replace(tzinfo=dt.timezone.utc)
   print(int(t.timestamp()),r['value'],file=f)
  print(m,len(d),flush=True);time.sleep(.4)

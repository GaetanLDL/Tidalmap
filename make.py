"""Build the portable viewer, including any adjacent 5 km blocks."""
import hashlib,json,base64,shutil,sys,zipfile
from pathlib import Path
root=Path(__file__).parent
from terrain_paths import terrain
# Keep the website build independent of the large data checkout.
def mosaic(zone,radius,extra=()):
    blocks={}
    names=[f'{i}{j}.zst' for i in range(5) for j in range(5)]+['overview.zst','mobile.zst']
    offsets=range(-radius,radius+1)
    for x,y in [(0,0)]+[(x,y) for x in offsets for y in offsets if x or y]+list(extra):
        key=f'{x},{y}'
        folder=Path(zone) if key=='0,0' else Path(zone)/key
        blocks[key]=[folder/name for name in names]
    return blocks
zones={'0215_6875':mosaic('0215_6875',0,[(-1,0)]),'0220_6880':mosaic('0220_6880',0),'0250_6880':mosaic('0250_6880',2,[(-3,1),(-3,2),(-1,3),(0,3)])}
html=(root/'page.html').read_text().replace('/*NAV*/',(root/'navigation.js').read_text()).replace('/*POOLS*/',(root/'retention.js').read_text())
html=html.replace('/*TERRAIN*/',(root/'terrain.js').read_text())
html=html.replace('/*TERRAIN_CACHE*/',(root/'terrain-cache.js').read_text()+'\n'+(root/'terrain-loader.js').read_text())
vendor=root/'vendor'
notices='\n'.join(path.read_text() for path in sorted(vendor.glob('LICENSE*.txt')))
glue=(vendor/'zstd.js').read_text().split('export default createZstdModule;')[0]
worker='/*\n'+notices+'*/\n'+glue+'\n'+(root/'terrain-worker.js').read_text()
for script in ('changes','gpu','mosaic','plan','velocity','rivers'):
    html=html.replace('/*'+script.upper()+'*/',(root/(script+'.js')).read_text())
html=html.replace('/*TIDES*/',(root/'tides.js').read_text()).replace('/*HARMONICS*/',(root/'harmonics.json').read_text())
def viewer(url,web=None):
    rivers={}
    for zone in zones:
        data=(root/'rivers'/f'{zone}.json').read_bytes()
        if web:
            name=f'rivers-{zone}-{hashlib.sha256(data).hexdigest()[:12]}.json'
            (web/name).write_bytes(data)
            rivers[zone]=name
        else:
            rivers[zone]=json.loads(data)
    sources={zone:{key:[url(f) for f in files] for key,files in blocks.items()} for zone,blocks in zones.items()}
    return html.replace('TILES',json.dumps(sources)).replace('/*RIVER_SOURCES*/{}',json.dumps(rivers,separators=(',',':')))

portable=root/'index.html'
# External scripts let file:// browsers load only the visible detailed grids.
assets=[]
def offline(f):
    path=Path('Tidalmap-data')/f.with_suffix('.zst.js')
    dest=root/path
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(b'document.currentScript.terrain="'+
                     base64.b64encode((terrain/f).read_bytes())+b'";')
    assets.append(path)
    return path.as_posix()
if '--site' not in sys.argv:
    if not terrain.is_dir():
        sys.exit(f'Missing {terrain}. Clone GaetanLDL/Tidalmap-data next to this repository or set TIDALMAP_TILES.')
    icon=base64.b64encode((root/'app/renote-32.png').read_bytes()).decode()
    binary=base64.b64encode((vendor/'zstd.wasm').read_bytes()).decode()
    inline=worker.replace('/*BINARY*/null',json.dumps(binary))
    portable.write_text(viewer(offline).replace('/*WORKER*/null',json.dumps(inline)).replace('<title>',f'<link rel="icon" href="data:image/png;base64,{icon}"><title>'))
if '--site' in sys.argv or '--publish' in sys.argv:
    site=root/'site'
    site.mkdir(exist_ok=True)
    (site/'terrain-worker-v1.js').write_text(worker)
    shutil.copyfile(vendor/'zstd.wasm',site/'zstd-028.wasm')
    online=viewer(lambda f:'https://gaetanldl.github.io/Tidalmap-data/tiles/'+f.as_posix(),site)
    for f in (root/'app').glob('*'):
        shutil.copyfile(f,site/f.name)
    online=online.replace('<title>', '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" type="image/png" sizes="32x32" href="renote-32.png"><link rel="apple-touch-icon" sizes="180x180" href="renote-180.png"><title>')
    download='<p><a href="https://github.com/GaetanLDL/Tidalmap/releases/latest/download/Tregastel-partage.zip">Télécharger la carte hors ligne (ZIP)</a> · <a href="https://github.com/GaetanLDL/Tidalmap">Code</a> · <a href="https://github.com/GaetanLDL/Tidalmap-data">Données</a></p>'
    (site/'index.html').write_text(online.replace('<!--DOWNLOAD-->',download))
if '--archive' in sys.argv or '--publish' in sys.argv:
    with zipfile.ZipFile(root/'Tregastel-partage.zip','w',zipfile.ZIP_DEFLATED) as archive:
        archive.write(portable,'Tregastel.html')
        for path in assets:
            archive.write(root/path,path.as_posix())

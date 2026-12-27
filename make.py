"""Build the portable viewer, including any adjacent 5 km blocks."""
import hashlib,json,base64,shutil,sys,zipfile
from pathlib import Path
root=Path(__file__).parent
from terrain_paths import terrain
from mosaics import zones
html=(root/'page.html').read_text().replace('/*NAV*/',(root/'navigation.js').read_text()).replace('/*POOLS*/',(root/'retention.js').read_text())
html=html.replace('/*JAUDY_MASK*/[]',(root/'jaudy-mask.json').read_text().strip())
overview=(root/'overview.html').read_text().replace('<!--COAST-->',(root/'coast.svg').read_text())
html=html.replace('<!--OVERVIEW-->',overview).replace('/*OVERVIEW_STYLE*/',(root/'overview.css').read_text()).replace('/*OVERVIEW_SCRIPT*/',(root/'overview.js').read_text())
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
    spatial=(root/'spatial.js').read_text()
    directory=root/'Tidalmap-data/spatial'
    if not web and (directory/'manifest.json').exists():
        model=json.loads((directory/'manifest.json').read_text())
        spatial=spatial.replace('/*SPATIAL_FILES*/null',json.dumps(model))
        for name in [model['points']]+[f for row in model['tiles'].values() for f in row]:
            assets.append((directory/name).relative_to(root))
    rivers={}
    for zone in zones:
        data=(root/'rivers'/f'{zone}.json').read_bytes()
        if web:
            name=f'rivers-{zone}-{hashlib.sha256(data).hexdigest()[:12]}.json'
            (web/name).write_bytes(data)
            rivers[zone]=name
        else:
            path=Path('Tidalmap-data')/zone/'rivers.js'
            (root/path).parent.mkdir(exist_ok=True,parents=True)
            (root/path).write_text('document.currentScript.rivers='+json.dumps(data.decode())+';')
            assets.append(path)
            rivers[zone]=path.as_posix()
    # Resolve each physical tile once, even when several views share it.
    manifest=json.loads((root/'littoral.json').read_text())
    overviews=json.loads((root/'overviews.json').read_text())
    for name,files in manifest.items():
        files.extend(overviews[name])
    tiles={tile:[url(Path(f)) if f else None for f in files] for tile,files in manifest.items()}
    sources={}
    for origin,blocks in zones.items():
        west,north=map(int,origin.split('_'))
        group=sources[origin]={}
        for tile,files in tiles.items():
            x,y=map(int,tile.split('_'))
            key=f'{(x-west)//5},{(north-y)//5}'
            islands=origin=='0225_6880' and x in (220,225) and y in (6885,6890)
            if origin=='0250_6880' or key in blocks or islands:
                group[key]=files
    # Omit fully excluded grids and share the original files for full grids.
    variants=json.loads((root/'jaudy-frames.json').read_text())
    coast={}
    for key,stems in variants.items():
        files=zones['0250_6880'][key]
        coast[key]={i:url(f.with_suffix('.coast.zst')) for i,f in enumerate(files) if f.stem in stems}
    return html.replace('/*SPATIAL*/',spatial).replace('/*COAST_FILES*/{}',json.dumps(coast)).replace('TILES',json.dumps(sources)).replace('/*RIVER_SOURCES*/{}',json.dumps(rivers,separators=(',',':')))

portable=root/'index.html'
# External scripts let file:// browsers load only the visible detailed grids.
assets=[]
shared={}
def offline(f):
    # Reuse identical rasters across mosaics, never between positions in a mosaic.
    west,north=map(int,f.parts[0].split('_'))
    dx,dy=map(int,f.parts[1].split(',')) if len(f.parts)==3 else (0,0)
    raw=(terrain/f).read_bytes()
    key=(west+5*dx,north-5*dy,f.name,hashlib.sha256(raw).digest())
    if key in shared:
        return shared[key]
    path=Path('Tidalmap-data')/f.with_suffix('.zst.js')
    dest=root/path
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(b'document.currentScript.terrain="'+
                     base64.b64encode(raw)+b'";')
    shared[key]=path.as_posix()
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
    (site/'terrain-worker-v3.js').write_text(worker)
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

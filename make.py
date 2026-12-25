"""Build the portable viewer, including any adjacent 5 km blocks."""
import json,base64,shutil,sys,zipfile
from pathlib import Path
root=Path(__file__).parent
def images(folder):
    files=sorted(folder.glob('[0-4][0-4].png'))
    assert len(files)==25, folder
    files.append(folder/('overview.png' if '0250_6880' in folder.parts else 'spill.png'))
    if '0250_6880' in folder.parts:files.append(folder/'mobile.png')
    return files
def mosaic(folder):
    return {'0,0':images(folder), **{p.name:images(p) for p in sorted(folder.glob('*,*'))}}
zones={'0220_6880':mosaic(root/'tiles'),'0250_6880':mosaic(root/'tiles'/'0250_6880')}
assert set(zones['0250_6880'])=={f'{x},{y}' for x in range(-2,3) for y in range(-2,3)}
html=(root/'page.html').read_text().replace('/*NAV*/',(root/'navigation.js').read_text()).replace('/*POOLS*/',(root/'retention.js').read_text())
html=html.replace('/*TERRAIN*/',(root/'terrain.js').read_text())
for script in ('changes','gpu','mosaic'):
    html=html.replace('/*'+script.upper()+'*/',(root/(script+'.js')).read_text())
html=html.replace('/*TIDES*/',(root/'tides.js').read_text()).replace('/*HARMONICS*/',(root/'harmonics.json').read_text())
def viewer(url):
    sources={zone:{key:[url(f) for f in files] for key,files in blocks.items()} for zone,blocks in zones.items()}
    return html.replace('TILES',json.dumps(sources))

portable=root/'index.html'
# External scripts let file:// browsers load only the visible detailed grids.
assets=[]
def offline(f):
    path=Path('Tidalmap-data')/f.relative_to(root/'tiles').with_suffix('.js')
    dest=root/path
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(b'document.currentScript.raster="data:image/png;base64,'+
                     base64.b64encode(f.read_bytes())+b'";')
    assets.append(path)
    return path.as_posix()
portable.write_text(viewer(offline))
if '--publish' in sys.argv:
    site=root/'site'
    for files in (group for blocks in zones.values() for group in blocks.values()):
        for f in files:
            dest=site/f.relative_to(root)
            dest.parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(f,dest)
    online=viewer(lambda f:f.relative_to(root).as_posix())
    for f in (root/'app').glob('*'):
        shutil.copyfile(f,site/f.name)
    online=online.replace('<title>', '<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="tide-192.png"><title>')
    download='<p><a href="https://github.com/GaetanLDL/Tidalmap/releases/latest/download/Tregastel-partage.zip">Télécharger la carte hors ligne (ZIP)</a> · <a href="https://github.com/GaetanLDL/Tidalmap">Code et données</a></p>'
    (site/'index.html').write_text(online.replace('</main>',download+'</main>'))
    with zipfile.ZipFile(root/'Tregastel-partage.zip','w',zipfile.ZIP_DEFLATED) as archive:
        archive.write(portable,'Tregastel.html')
        for path in assets:
            archive.write(root/path,path.as_posix())

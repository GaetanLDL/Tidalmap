from pathlib import Path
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
zones={'0235_6880':mosaic('0235_6880',0,[(-1,0),(1,0),(0,-1),(1,-1)]),'0215_6875':mosaic('0215_6875',0,[(-1,0)]),'0220_6880':mosaic('0220_6880',0),'0250_6880':mosaic('0250_6880',2,[(-3,1),(-3,2),(-1,3),(0,3)])}
zones['0215_6880']=mosaic('0215_6880',0,[(-1,0)])
zones['0225_6880']=mosaic('0225_6880',0,[(1,0),(0,1),(1,1)])

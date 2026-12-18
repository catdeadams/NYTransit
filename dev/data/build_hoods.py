# Rebuilds ../../hoods.js (neighborhood outlines + blurbs). Edit the H list, then: python3 dev/data/build_hoods.py
# NOTE: hoods.js may have been hand-edited since; diff before overwriting.
import json, os, urllib.request
HERE=os.path.dirname(os.path.abspath(__file__))
for b in ['manhattan','brooklyn']:
    f=os.path.join(HERE,b+'.geojson')
    if not os.path.exists(f):
        urllib.request.urlretrieve(f'https://raw.githubusercontent.com/codeforgermany/click_that_hood/main/public/data/{b}.geojson', f)
H=[
# id, source name, borough, label, blurb
('chinatown','Chinatown','M','Chinatown',"Mott, Pell and the crooked Doyers St: dumpling houses, bakeries, fruit stands and herbal shops. Columbus Park has a playground. Joe's Shanghai and the Ice Cream Factory are here."),
('littleitaly','Little Italy','M','Little Italy',"Now mostly Mulberry St between Broome and Canal: red-sauce restaurants under strings of lights. Ferrara Bakery (cannoli) on Grand St and Di Palo's (cheese and Italian groceries) at Grand and Mott."),
('nolita','Nolita','M','Nolita',"Small, pretty blocks of boutiques and cafés just north of Little Italy, around St. Patrick's Old Cathedral."),
('soho','SoHo','M','SoHo',"Cast-iron buildings and cobblestones with big-name and indie shopping. Museum of Ice Cream, Dominique Ansel and Flying Solo are here."),
('les','Lower East Side','M','Lower East Side',"The old immigrant tenement district: Katz's, Russ & Daughters, Economy Candy, Scarr's, BonBon and the Tenement Museum."),
('ev','East Village','M','East Village',"Lively and a bit punk: St. Marks Place, Tompkins Square Park and cheap eats. Veniero's, Ray's, Apollo and Tompkins Square Bagels."),
('gv','Greenwich Village','M','Greenwich Village',"Washington Square Park and its arch, MacDougal St cafés, jazz clubs and NYU."),
('wv','West Village','M','West Village',"Quiet, crooked, tree-lined streets and townhouses. Bleecker St food, L'industrie and Richaud for a jambon-beurre."),
('chelsea','Chelsea','M','Chelsea',"Chelsea Market, the High Line, galleries, Artists & Fleas, and Little Island just west."),
('flatiron','Flatiron District','M','Flatiron / Union Sq',"The Flatiron Building, Madison Square Park, Eataly, Fishs Eddy, CAMP, Books of Wonder, the Strand and the Union Square holiday market."),
('theater','Theater District','M','Times Square / Theater District',"Times Square and the Broadway theaters. Dazzling at night and always crowded. The hotel is at its east edge."),
('hk',"Hell's Kitchen",'M',"Hell's Kitchen","Ninth Ave is lined with affordable restaurants of every cuisine, plus Restaurant Row on W 46th St. A short walk west of the hotel."),
('midtown','Midtown','M','Midtown',"Your home base: Rockefeller Center and the tree, the 5th Ave window displays, Grand Central and Bryant Park."),
('uws','Upper West Side','M','Upper West Side',"Brownstone side streets along Central Park West, the Natural History Museum, Levain and Absolute Bagels."),
('cpark','Central Park','M','Central Park',"Central Park Zoo, the Wollman rink and paths that are easy to walk with a carrier."),
('tribeca','Tribeca','M','Tribeca',"Quiet cobblestone streets and loft buildings; Mmuseumm sits on an alley at its edge."),
('fidi','Financial District','M','Financial District',"Wall Street, the Charging Bull, Stone Street, the Oculus and the free Staten Island Ferry."),
('dumbo','DUMBO','B','DUMBO',"Cobblestones under the Manhattan Bridge, the classic Washington St photo, Jane's Carousel, Juliana's and Brooklyn Bridge Park."),
('bkheights','Brooklyn Heights','B','Brooklyn Heights',"Historic brownstone streets and the Promenade, with skyline views over the harbor."),
('wburg','Williamsburg','B','Williamsburg',"Bedford Ave shops and cafés, Domino Park, the original L'industrie and Artists & Fleas. The south side is a Hasidic neighborhood (many shops close Friday afternoon through Saturday)."),
('greenpoint','Greenpoint','B','Greenpoint',"Polish bakeries and delis, Peter Pan Donuts, Radio Bakery and Greenpoint Toys on Manhattan Ave."),
('bedstuy','Bedford-Stuyvesant','B','Bed-Stuy',"Some of NYC's grandest brownstone blocks, with Caribbean and Southern food (A&A doubles, Peaches) and new cafés. This is where the family visit is."),
('clinton','Clinton Hill','B','Clinton Hill',"Mansion-lined avenues, Pratt Sculpture Park, and the Fulton St bakeries (Otway, The Good Batch)."),
('fortgreene','Fort Greene','B','Fort Greene',"Fort Greene Park, brownstone streets, Greenlight Bookstore, Olea and BAM."),
('bushwick','Bushwick','B','Bushwick',"Street-art murals on almost every wall (the Bushwick Collective around Troutman St) and Roberta's."),
('parkslope','Park Slope','B','Park Slope',"Family central: Prospect Park plus toy shops on 7th and 5th Aves (Little Things, Superhero Supply, Neergaard)."),
('carroll','Carroll Gardens','B','Carroll Gardens',"Old Italian Brooklyn: Court and Smith Sts, Brooklyn Farmacy and Malai."),
('cobble','Cobble Hill','B','Cobble Hill',"Leafy blocks along Court St; Shelsky's for bagels and smoked fish."),
('prospect','Prospect Heights','B','Prospect Heights',"Brooklyn Museum, the Botanic Garden and Vanderbilt Ave sweets (Ample Hills)."),
('dyker','Dyker Heights','B','Dyker Heights',"The famous over-the-top Christmas light displays (84th–86th Sts, 11th–13th Aves). Best after dark."),
]
def rdp(pts,eps):
    if len(pts)<3: return pts
    (x1,y1),(x2,y2)=pts[0],pts[-1]; dmax=0;idx=0
    for i in range(1,len(pts)-1):
        x0,y0=pts[i]; dx,dy=x2-x1,y2-y1; L=(dx*dx+dy*dy)**.5
        d=abs(dy*x0-dx*y0+x2*y1-y2*x1)/L if L else ((x0-x1)**2+(y0-y1)**2)**.5
        if d>dmax: dmax,idx=d,i
    if dmax>eps: return rdp(pts[:idx+1],eps)[:-1]+rdp(pts[idx:],eps)
    return [pts[0],pts[-1]]
src={}
for b,f in [('M','manhattan'),('B','brooklyn')]:
    for ft in json.load(open(os.path.join(HERE,f+'.geojson')))['features']:
        src[(b,ft['properties']['name'])]=ft['geometry']
out=[]
for id_,nm,b,label,blurb in H:
    g=src[(b,nm)]; polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    rings=[]
    for poly in polys:
        ring=rdp([(round(y,5),round(x,5)) for x,y in poly[0]],0.00012)
        if len(ring)>=4: rings.append([[a,b2] for a,b2 in ring])
    out.append(dict(id=id_,n=label,b='Manhattan' if b=='M' else 'Brooklyn',t=blurb,r=rings))
# Koreatown isn't in the source data: drawn by hand (W 31st–35th St, 5th Ave–6th Ave, core is W 32nd St)
out.insert(13,dict(id='ktown',n='Koreatown',b='Manhattan',t="W 32nd St between 5th Ave and Broadway: Korean BBQ, bakeries, dessert cafés and karaoke, open late. A 10 min walk from Herald Square.",
  r=[[[40.7466,-73.9870],[40.7481,-73.9895],[40.7505,-73.9876],[40.7490,-73.9851],[40.7466,-73.9870]]]))
js='// Interesting neighborhoods, shown with the "Areas" button on the map. Outlines from Pediacities (via click_that_hood), simplified.\nwindow.HOODS = '+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n'
open(os.path.join(HERE,'..','..','hoods.js'),'w').write(js)
print(len(out), len(js), sum(len(r) for h in out for rr in h['r'] for r in [rr]))

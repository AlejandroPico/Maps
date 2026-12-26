"""Convierte fichas de Wikimedia Commons (wikitexto) en registros del catálogo."""
import re,html
MAPA=re.compile(r'\bmaps?\b|\bchart|\bplans?\b|carto|atlas|\bkart|\bmapa|\bcartes?\b|karte|\bcarta\b|pianta|\bplano|plattegrond|portolan|\bglob|mappa|topogra|cadast|\btabula|descriptio|typus|ptolem|cassini|地図|地圖|地图|輿|карта|план|χάρτ|خريطة|\bcroquis|survey|ordnance|plankaart|kaart|mapp|harta|térkép|zemljevid|карта',re.I)
FUERA=re.compile(r'portrait|title ?page|titelblad|frontisp|bird-life|botanic|coat of arms|photo of|photograph of|photographs by|\bcover\b|back of|reverse|verso\b|binding|bookplate|stamp|banknote|\bcrop\b|cropped|legend only|cartouche|geograph\.org|panorama|costume|vue de|vista de|veduta|view of|view from|landscape|people of|inhabitants|flag of|\blogo\b|museum exhib|monument|street sign|info(?:rmation)? board|orthophoto|blank map|locator|colou?r chart|color checker|index map|text page|\bpage \d+ of|geneal|stereo card|poster of|photographs of|aerial photo|air photo|dust jacket|sculpt|interior|façade|facade|elevation of|floor plan|architect',re.I)
TIPOS=[('celeste',r'celestial|star map|star chart|constellat|planisphere of the (?:sky|heav)|\bmoon\b|lunar|selenog|\bmars\b|hemel(?:kaart|s)|c[eé]leste|zodiac|\bvenus\b|heavens'),
('mapamundi',r'mappae? mundi|world map|maps? of the world|mapamundi|planispher|planisfer|mappemonde|weltkarte|wereldkaart|hemispher|t and o map|orbis terr|globe terrestre|globus|universalis cosmogr|mapa mundi|jambudv|map of the earth|double hemisphere'),
('nautico',r'nautic|sea charts?|portolan|hydrograph|hidrogr|marine chart|carte marine|pilot book|soundings|zeekaart|seekarte|n[aá]utic|admiralty|depot (?:g[eé]n[eé]ral )?de la marine|dépôt|neptune fran|derrotero|bathymet|carta esf[eé]rica|\brade\b|rada de|anchorage|paskaart|ocean currents|coast survey|notice to mariners|\bbaye de|bah[ií]a de|harbou?r of|lighthouses?'),
('militar',r'battle|siege|bataille|si[eè]ge|militar|fortif|army map|fortress|fuerte de|asedio|sitio de|ciudadela|citadel|campaign|war map|maps of world war|civil war|\bward?\b|belager|belegering|batalla|schlacht|trench|guerra|guerre|defen[cs]e|troops|invasion|castillo|plaza de armas|plans-reliefs|conquest'),
('geologico',r'geolog|g[eé]olog|mineral|mining|\bmine\b|tecton|seismic|earthquake|volcan|stratigr|fault|coalfield|glacial|soil map|soils|sismic|lava|petrol|oil ?field'),
('clima',r'k[oö]ppen|climat|precipitation|temperature|rainfall|\bwind\b|weather|isotherm|solar|\bghi\b|\bpvout\b|meteorol|drought|\bsnow|klima|clima\b'),
('sociedad',r'population|ethnic|ethnogr|linguist|language|religio|census|elector|election|demograph|tribes|dialect|disease|cholera|malaria|literacy|diocese|bishopric|missions?\b|poblaci[oó]n|crime|health|educat|administrative divisions|slave|epidem|v[oö]lker|sprach|lenguas'),
('transporte',r'rail|\broads?\b|\broutes?\b|metro\b|subway|transport|carretera|ferrocarril|chemins? de fer|eisenbahn|postal|post ?routes?|telegraph|airway|airlines|air routes|canal\b|highway|tram|itinerar|autobahn|strassen|traffic|touring|bus map|underground map|caminos|postes'),
('economia',r'econom|agric|\btrade|commerc|industr|land ?use|crops?\b|\bwine|forest|vegetat|fisher|cotton|coffee|resources|production|concession|plantation|irrigat|viticult|fauna|flora|biogeo|ecoregion|hunting|protected areas|national park'),
('catastral',r'cadast|catastr|estate map|property map|parcel|insurance map|sanborn|landowner|kadaster|kataster|township|survey of (?:land|lots)|land grants?|finca|deslinde|lots? (?:in|of)|t[eé]rmino municipal'),
('ciudad',r'city (?:plans?|maps?)|town plan|plans? (?:of|de|del|der|von|van) (?:the |la |las |los |l.|el )?(?:city|town|ville|ciudad|villa|stadt|stad)|maps? of cities|maps of towns|plattegrond|stadtplan|pianta (?:di|della)|plano (?:de|topogr[aá]fico de|geom[eé]trico de)|street map|urban|civitates orbis|bird.?s.?eye|vogelschau|planta de la ciudad|city of|ciudad de|stadt\b|ville de|suburbs|neighbou?rhood|ensanche'),
('pictorico',r'pictorial|anthropomorph|satiric|cartoon|allegor|humorous|leo belgicus|caricatur|fantas|illustrated map'),
('topografico',r'topogr|relief|physical map|hypsom|ordnance survey|contour|1 ?: ?(?:25|50|63|100|200|250|500)[ .,]?\d{3}|elevation|generalstab|messtisch|etat.?major|orograph|hydrography of|mapa f[ií]sico|physische|survey of india|shaded')]
TIPOS=[(k,re.compile(v,re.I)) for k,v in TIPOS]
ORG=[(r'btv1b|gallica|biblioth[eè]que nationale de france|\bbnf\b','Bibliothèque nationale de France'),(r'leventhal|maps\.bpl\.org|boston public library','Boston Public Library · Leventhal Map Center'),(r'geographicus','Geographicus Rare Antique Maps'),(r'biblioteca digital hisp|bdh\.bne|bdh-rd|biblioteca nacional de espa|\bbne\b','Biblioteca Nacional de España'),(r'pclmaps|perry.casta|lib\.utexas','University of Texas · Perry-Castañeda'),(r'rijksmuseum|\brp-p-','Rijksmuseum'),(r'loc\.gov|library of congress|\bloc[ _]\d{6}|\bLCCN','Library of Congress'),(r'nypl|new york public','New York Public Library'),(r'\bnara\b|national archives and records|archives\.gov','National Archives (EE. UU.)'),(r'nationaal archief|\bNL-HaNA','Nationaal Archief'),(r'british library|\bbl ktop|ktop|\bbl \d','British Library'),(r'rumsey','David Rumsey Map Collection'),(r'icgc|cartogr[aà]fic i geol[oò]gic de catalunya','Institut Cartogràfic i Geològic de Catalunya'),(r'world digital library|\bwdl','World Digital Library'),(r'\bign\b|instituto geogr[aá]fico nacional|attribution-ign','Instituto Geográfico Nacional'),(r'walters','Walters Art Museum'),(r'real academia de la historia','Real Academia de la Historia'),(r'archivo general de indias','Archivo General de Indias'),(r'archivo general de simancas|\bmpd\b','Archivo General de Simancas'),(r'national library of scotland|\bnls\b','National Library of Scotland'),(r'biblioteca nacional do brasil|bndigital','Biblioteca Nacional do Brasil'),(r'biblioteca nacional de portugal|purl\.pt','Biblioteca Nacional de Portugal'),(r'universit.{1,14}bern|ryhiner','Universitätsbibliothek Bern · Ryhiner'),(r'\beth\b|e-rara','ETH-Bibliothek · e-rara'),(r'cia world factbook|usgov-cia|\bcia\b','CIA'),(r'usgs','USGS'),(r'solargis|esmap','Banco Mundial · Solargis'),(r'leiden','Universiteit Leiden'),(r'heidelberg','Universität Heidelberg'),(r'national library of israel|eran laor','Biblioteca Nacional de Israel'),(r'norwegian mapping|kartverket','Kartverket'),(r'kansallisarkisto|national archives of finland','Archivo Nacional de Finlandia'),(r'archives new zealand','Archives New Zealand'),(r'\bknag\b|utrecht','Universiteit Utrecht'),(r'internet archive','Internet Archive'),(r'wellcome','Wellcome Collection'),(r'smithsonian','Smithsonian'),(r'nasa\b','NASA'),(r'kungliga biblioteket|national library of sweden','Kungliga biblioteket'),(r'royal danish library|det kgl','Det Kgl. Bibliotek'),(r'uba\b.*kaarten|university of amsterdam','Universiteit van Amsterdam')]
ORG=[(re.compile(a,re.I),b) for a,b in ORG]
def campo(x,*ns):
    for n in ns:
        m=re.search(r'\|\s*(?:'+n+r')\s*=[ \t]*(.*?)(?=\n\s*\|\s*[\w \-]+\s*=|\n\s*\}\}|\Z)',x,re.I|re.S)
        if m and m.group(1).strip(): return m.group(1).strip()
    return ''
IDI=['es','ca','gl','pt','it','fr','en','de','nl']
def idioma(v):
    d={}
    for m in re.finditer(r'\{\{\s*([a-z]{2,3})\s*\|\s*(?:1\s*=\s*)?((?:[^{}]|\{\{[^{}]*\}\})*)\}\}',v): d.setdefault(m.group(1),m.group(2))
    m=re.search(r'\{\{\s*title\s*\|(.*?)\}\}',v,re.I|re.S)
    for l in IDI:
        if d.get(l,'').strip(): return d[l],l
    if d: k=next(iter(d));return d[k],k
    if m:
        p=[q for q in m.group(1).split('|') if q.strip()]
        q=[z for z in p if '=' not in z[:12]] or [z.split('=',1)[1] for z in p]
        return (q[0] if q else ''),''
    return v,''
def plano(v):
    v=re.sub(r'<!--.*?-->|<ref.*?(?:/>|</ref>)','',v,flags=re.S);v=re.sub(r'<br\s*/?>',' · ',v,flags=re.I);v=re.sub(r'<[^>]+>','',v)
    v=re.sub(r'\{\{\s*[Cc]reator\s*:\s*([^{}|]+)[^{}]*\}\}',r'\1',v);v=re.sub(r'\{\{\s*[Ii]nstitution\s*:\s*([^{}|]+)[^{}]*\}\}',r'\1',v)
    for _ in range(3): v=re.sub(r'\{\{[^{}]*\}\}','',v)
    v=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',v);v=re.sub(r'\[https?://\S+\s+([^\]]*)\]',r'\1',v);v=re.sub(r'\[?https?://\S+\]?','',v)
    v=re.sub(r"'{2,}|\{\{|\}\}|\{\|.*",'',v);v=html.unescape(v);v=re.sub(r'^[\s*:#;·\-–|]+','',v);v=re.sub(r'(?:\s*·\s*){2,}',' · ',v)
    return re.sub(r'\s+',' ',v).strip(' ·\n\t')
def recorta(v,n):
    if len(v)<=n: return v
    c=v[:n];k=max(c.rfind('. '),c.rfind('; '));
    return c[:k+1] if k>n*.55 else c[:c.rfind(' ')]+'…'
def nombre(t):
    t=re.sub(r'\.(jpe?g|png|tiff?|gif|webp|svg|jp2)$','',t,flags=re.I).replace('_',' ')
    t=re.sub(r'\s*[-–—]?\s*btv1b\w+.*$','',t);t=re.sub(r'\s*-\s*Geographicus\s*-.*$','',t,flags=re.I);t=re.sub(r'\s*\((?:\d{7,}|BL [^)]*|IA [^)]*|\d+ of \d+|FL\d+)\)','',t)
    t=re.sub(r'\s*[-,.]?\s*(?:LOC|WDL|NYPL|UTB|CTASC|RMG|KB|NARA|RCE)[ -]?[\w.\-]*\d{4,}\S*\s*$','',t);t=re.sub(r'\s*-?\s*(?:txu-\S+|NL-HaNA\S*.*|RP-P-\S+|UB Maps?.*|NAC\d+.*|B\d{8,}\S*)$','',t);t=re.sub(r'\s*\(\s*\)','',t)
    t=re.sub(r'\s*-?\s*DPLA\s*-\s*[0-9a-f]{20,}.*$','',t)
    m=re.match(r"^(?:Image taken from page )?\d+ of '(.+?)'?(?:\s*\(\d+\))?$",t)
    if m: t=m.group(1).strip(" '.")
    return re.sub(r'\s+',' ',t).strip(' -–,;:.')
Y=r'(1[0-9]{3}|20[0-2][0-9])'
def fecha(d,cats,t,moderno=False):
    """Devuelve [desde,hasta,aprox] o None."""
    r=None;d=re.sub(r'<!--.*?-->','',d)
    d=re.sub(r'(?<!\d)(1[4-9]\d|20[0-2])[-?xX]+(?!\d)',lambda m:m.group(1)+'0s',d)
    upl=re.match(r'^\s*(19[89]\d|20\d\d)-\d\d-\d\d[ T]?\d\d:\d\d',d) or re.match(r'^\s*(20\d\d)-\d\d-\d\d\s*$',d) or re.search(r'upload|according to exif|taken on',d,re.I)
    if not upl or moderno:
        m=re.search(r'\{\{\s*(?:other[ _]date|otherdate|complex date)\s*\|([^{}]*)\}\}',d,re.I)
        if m:
            p=[q.split('=',1)[-1].strip() for q in m.group(1).split('|')];k=p[0].lower();n=[int(q) for x in p[1:] for q in re.findall(r'^\d{1,4}',x)]
            n=[z for z in n if z<=21 or z>=400]
            if k in('century','cen') and n and n[0]<=21: r=[(n[0]-1)*100+1,(n[0]-1+(1 if len(n)<2 or n[1]>21 else n[1]-n[0]+1))*100,1]
            elif k in('between','from','date range','or','-','and') and len(n)>1 and n[0]>=100: r=[n[0],n[1],1]
            elif k in('s','decade') and n: r=[n[0],n[0]+9,1]
            elif k in('ca','circa','c','~','about') and n and n[0]>=100: r=[n[0],n[-1] if len(n)>1 and n[-1]>n[0] else n[0],1]
            elif k in('before','by','until','<') and n and n[0]>100: r=[n[0],n[0],1]
            elif k in('after','since','>') and n and n[0]>100: r=[n[0],n[0],1]
        if not r:
            m=re.search(r'\{\{\s*circa\s*\|\s*'+Y,d,re.I)
            if m: r=[int(m.group(1))]*2+[1]
        if not r:
            m=re.search(Y+r'\s*(?:-|–|—|to|/|y|and|bis|à|a)\s*'+Y+r'(?!\d)',d)
            if m and 0<=int(m.group(2))-int(m.group(1))<=150: r=[int(m.group(1)),int(m.group(2)),0]
        if not r:
            m=re.search(r'(?<!\d)'+Y+r's\b',d)
            if m: a=int(m.group(1));r=[a,a+9 if a%100 or True else a+99,1]
        if not r:
            m=re.search(r'(?<!\d)'+Y+r'(?!\d)',d)
            if m: a=int(m.group(1));r=[a,a,1 if re.search(r'\bca?\b\.?|circa|hacia|vers|um |\?|\[',d,re.I) else 0]
        if not r:
            m=re.search(r'(\d{1,2})(?:st|nd|rd|th|\.|e|o)?\s*(?:century|siglo|si[eè]cle|jahrhundert|eeuw)|(?:siglo|s\.)\s*([XVI]+)\b',d,re.I)
            if m:
                n=int(m.group(1)) if m.group(1) else {'IX':9,'X':10,'XI':11,'XII':12,'XIII':13,'XIV':14,'XV':15,'XVI':16,'XVII':17,'XVIII':18,'XIX':19,'XX':20}.get(m.group(2).upper(),0)
                if 5<=n<=20: r=[(n-1)*100+1,n*100,1]
    ex=[];de=[];ce=[]
    for c in cats:
        if re.search(r'bookyear|bookdecade|internet archive|births|deaths|uploaded|photographs taken|works? by|exposition',c,re.I): continue
        m=re.match(r'^'+Y+r'\s+(?:\w+\s+){0,2}(?:maps|charts|in |atlases|globes)',c) or re.search(r'(?:maps|charts|atlases).{0,40}\b(?:in|from|of|made in) '+Y+r'$',c) or re.search(r'maps.*\('+Y,c)
        if m: ex.append(int(m.group(1)));continue
        m=re.match(r'^'+Y+r's\s+(?:\w+\s+){0,2}(?:maps|charts)',c)
        if m: de.append(int(m.group(1)));continue
        m=re.match(r'^(\d{1,2})(?:st|nd|rd|th)-century\s+(?:\w+\s+){0,2}(?:maps|charts|portolan|map)',c)
        if m: ce.append(int(m.group(1)))
    cr=[ex[0],ex[0],0] if ex else [de[0],de[0]+9,1] if de else [(ce[0]-1)*100+1,ce[0]*100,1] if ce else None
    if r and cr and (r[1]<cr[0]-30 or r[0]>cr[1]+30): r=cr
    if r and cr and r[1]-r[0]>=50 and cr[1]-cr[0]<r[1]-r[0]: r=cr
    if not r: r=cr
    if not r:
        m=[int(x) for x in re.findall(r'(?<![\d.\-])'+Y+r'(?![\d]|s\b)',t)]
        if m: r=[m[0],m[0],0]
    if not r or r[0]>2026 or r[1]<r[0] or r[0]<400: return None
    # Un año tan antiguo suele ser un número de página o de inventario, salvo que algo lo confirme.
    if r[0]<1350 and not (ce and ce[0]<=14) and not re.search(r'medieval|1[0-4]th.century|ptolem|beat[ou]|idrisi|mappae? mundi|t and o|codex|isidor|portolan|balkhi|istakhri|hawqal|psalter|mapamundi|gough|matthew paris|islamic|song dynasty|yuan|stele',t+' ; '.join(cats),re.I): return None
    if r[1]-r[0]>=5:
        m={int(z) for z in re.findall(r'(?<![\d.\-])'+Y+r'(?![\d]|s\b)',t) if r[0]<=int(z)<=r[1]}
        if len(m)==1: a=m.pop();r=[a,a,0]
    return r
def licencia(x):
    m=re.search(r'cc[ -]by(-nc)?(-sa)?-?(\d\.\d)?',x,re.I);s=x.lower()
    if re.search(r'\{\{\s*(pd|no ?rights|licensed-pd|user:.{0,30}pd|geographicus-source|lib of congress)',s) or 'pd-' in s or 'pdmark' in s or 'pd-old' in s: return 'pd'
    if re.search(r'cc-?0|cc-zero|cc0',s): return 'cc0'
    if m: return ('by'+('-sa' if m.group(2) else '')+(' '+m.group(3) if m.group(3) else ''))
    if 'attribution-ign' in s: return 'ign'
    if 'gfdl' in s: return 'gfdl'
    if 'ogl' in s: return 'ogl'
    return 'libre'
def tipo(tx,cats):
    a=tx;b=' ; '.join(cats)
    for k,rx in TIPOS:
        if rx.search(a): return k
    for k,rx in TIPOS:
        if k!='militar' and rx.search(b): return k
    return 'general'
def legible(m):
    """Si el título es solo una signatura de archivo («Ar.E-T.3-C.3 058»), usa la descripción y conserva la signatura."""
    t=m['titulo'];d=re.sub(r'^(?:Tittel / Title|Title|T[ií]tulo)\s*:\s*','',m.get('desc',''))
    if not m['id'].startswith('c') or not re.search(r'\d',t) or re.search(r'[^\W\d_]{4,}|\bmap\b',t,re.I) or re.search(r'[^\x00-\u024f]',t): return m
    if re.match(r'This is a historic map that is part of a comprehensive coastal survey',d): n='NOAA Coastal Survey '+t
    elif len(d)<4 or d.startswith('Fuente:') or (len(d)<12 and d.isascii()): return m
    else:
        d=re.sub(r'\s*Título redactado a partir del contenido del documento\.?','.',d)
        n=d if len(d)<=150 else re.split(r'(?<=[\w)]{4})[.;](?=\s)| · ',d)[0]
        n=recorta(n.strip(' .;[]'),150)
        if d.strip(' .;[]')==n: d=''
    m=dict(m,titulo=n[0].upper()+n[1:]);m['desc']=(d.rstrip(' .')+'. ' if d else '')+'Signatura o archivo: '+t+'.'
    return m
def ficha(r,moderno=False):
    t=r['t'];x=r['x'];c=r['c'];cs=' ; '.join(c)
    if r['m'] not in('image/jpeg','image/png','image/tiff','image/webp','image/svg+xml') or not r['u'] or not r['w'] or not r['h']: return None,'formato'
    if max(r['w'],r['h'])<900 and r['m']!='image/svg+xml': return None,'pequeña'
    if not MAPA.search(t+' ; '+cs): return None,'no mapa'
    if FUERA.search(t): return None,'fuera'
    if 'Internet Archive Book Images' in cs: return None,'libro'
    if re.search(r'Details? of|cropped|Cropping|crops? from|Photographs of|Title pages|Cartouches$|Blank maps|Unidentified',cs): return None,'detalle'
    f=fecha(campo(x,'date','year','jahr','fecha'),c,t,moderno)
    if not f: return None,'sin fecha'
    if not moderno and (f[0]>1995 or (f[1]-f[0])>100): return None,'moderna o imprecisa'
    n=nombre(t);ti,l=idioma(campo(x,'title','titel','título'));ti=plano(ti)
    if ti and 8<=len(ti) and (len(ti)<=230) and not re.match(r'^\W*$',ti) and '=' not in ti[:14] and '|' not in ti: n=ti
    n=n.strip(' "“”«»\'')
    d,l=idioma(campo(x,'description','beschreibung','descripción','short_description','notes'));d=plano(d)
    d=re.sub(r'^(?:[a-z]{2,3}\s*\|\s*)?(?:1\s*=\s*)?[·\s]*','',d) if re.match(r'^(?:[a-z]{2,3}\s*\||1\s*=)',d) else d
    d=re.sub(r'(?:Zoom into this map at maps\.bpl\.org\.?|Zoomable full resolution image available at davidrumsey\.com\.?|View this map on the BL Georeferencer service\.?|Image taken from:?)\s*','',d)
    if re.match(r'^\w+ ?= ?',d): d=''
    if d.lower().startswith(n.lower()[:50]) and len(d)<len(n)+25: d=''
    if len(n)<12 and 12<len(d)<170: n,d=d,''
    if len(n)<4: return None,'sin título'
    a=plano(campo(x,'author','artist','cartographer','creator','autor','photographer'))
    if re.search(r'flickr|user:|unknown|desconocid|anon|see |uploader|^\W*$|^\d+$|scan|inconnu|unbekannt|own work|not provided',a,re.I) and not re.search(r',',a): a=''
    a=a.split('|')[0].strip()
    a=re.sub(r'\s*\(?\b(?:Cartographe|Graveur|Éditeur commercial|Auteur du texte|Dessinateur)\b.*$','',a)
    o='';s=t+' ; '+x+' ; '+cs
    for rx,b in ORG:
        if rx.search(s): o=b;break
    p=r['u'].split('/commons/')
    if len(p)<2: return None,'url'
    e={'id':'c%d'%r['p'],'titulo':recorta(n[0].upper()+n[1:],190),'anio':f[:2],'tipo':tipo(n+' ; '+t+' ; '+d[:160],c)}
    if f[2]: e['aprox']=1
    if a: e['autor']=recorta(a,90)
    if o: e['fuente']=o
    e['lic']=licencia(x)
    if d: e['desc']=recorta(d,240)
    e['img']=p[1];e['w']=r['w'];e['h']=r['h']
    return legible(e),''

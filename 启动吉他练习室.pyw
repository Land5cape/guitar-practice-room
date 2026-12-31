from pathlib import Path
import json,os,re,shutil,threading,uuid,webbrowser,urllib.parse as url,urllib.request as req
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
BASE=Path(__file__).resolve().parent
LIB=BASE
ROOT=BASE/'弹唱谱库'
HOME='吉他练习室.html'
PORT=18645
ADDR='127.0.0.1:'+str(PORT)
SITE='http://'+ADDR
TRASH=BASE/'曲库回收站'
def removed():
 f=BASE/'已移除曲目.json'
 return set(json.loads(f.read_text('utf8'))) if f.exists() else set()
def remove_song(key):
 with guard:
  if key.startswith('custom-'):
   d,record=custom()[key]
   if d.resolve()!=d or d.parent not in (ROOT,BASE/'指弹谱库') or TRASH.resolve()!=TRASH:raise ValueError
   TRASH.mkdir(exist_ok=True)
   d.rename(TRASH/(d.name+'-'+uuid.uuid4().hex[:8]))
  else:
   if key not in dirs and not re.fullmatch('finger-[0-9]+',key):raise ValueError
   ids=removed()|{key}
   tmp=BASE/('removed-'+uuid.uuid4().hex+'.tmp')
   tmp.write_text(json.dumps(sorted(ids),ensure_ascii=False),'utf8')
   tmp.replace(BASE/'已移除曲目.json')
songs=json.JSONDecoder().raw_decode((BASE/'弹唱练习.html').read_text('utf8').split('const songs=',1)[1])[0]
def clean(s):return re.sub(r'[<>:"/\\|?*]','＿',s).rstrip('. ')
dirs={i['id']:ROOT/(clean(i['artist'])+'-'+clean(i['name'])) for i in songs}
guard=threading.Lock()
def custom():
 result={}
 for root in (ROOT,BASE/'指弹谱库'):
  for p in root.glob('*/当前谱页.json'):
   try:
    value=json.loads(p.read_text('utf8'))
    if value.get('type') in ('弹唱','指弹') and value['id'].startswith('custom-'):
     result[value['id']]=(p.parent,{k:value[k] for k in ('id','type','name','artist','key','capo')})
   except (OSError,ValueError,KeyError,TypeError):
    pass
 return result
def pages(d):
 p=d/'当前谱页.json'
 if not p.exists():return []
 names=json.loads(p.read_text('utf8'))['pages']
 if not all(re.fullmatch(r'[a-zA-Z0-9_-]+\.(jpg|png|pdf|webp)',n) and (d/n).resolve().parent==d.resolve() for n in names):raise ValueError
 return names
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def respond(self,data,typ='application/json'):
  if typ=='application/json':data=json.dumps(data,ensure_ascii=False)
  data=data.encode()
  self.send_response(200);self.send_header('Content-Type',typ+'; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(data)));self.end_headers()
  if self.command!='HEAD':self.wfile.write(data)
 def do_HEAD(self):self.do_GET()
 def do_GET(self):
  if self.headers.get('Host')!=ADDR:return self.send_error(403)
  u=url.urlsplit(self.path);p=url.unquote(u.path).lstrip('/') or HOME
  if p=='library-status':return self.respond({'app':'guitar-room','base':str(BASE),'version':2})
  if p=='library-removed':return self.respond(list(removed()))
  if p=='library-list':return self.respond([k for k,d in dirs.items() if (d/'当前谱页.json').is_file()])
  if p=='library-custom':return self.respond([v[1] for v in custom().values()])
  if p=='library-read':
   key=url.parse_qs(u.query).get('id',[''])[0];d=dirs.get(key) or custom().get(key,(None,None))[0]
   if not d:return self.send_error(404)
   return self.respond(['/'+(d/n).relative_to(BASE).as_posix() for n in pages(d)])
  base=BASE
  if p.startswith('finger/'):base=LIB;p=p[7:] or 'index.html'
  elif not (p in [HOME,'弹唱练习.html','弹唱链接检查.html'] or p.startswith(('练习资源/','弹唱谱库/','指弹谱库/'))):return self.send_error(404)
  f=(base/p).resolve()
  if not f.is_relative_to(base.resolve()) or not f.is_file() or f.suffix.lower() not in ['.html','.jpg','.jpeg','.webp','.png','.pdf','.svg','.css','.js']:return self.send_error(404)
  if f.suffix=='.html':
   html=f.read_text('utf8').replace(LIB.as_uri()+'/', '/finger/')
   if p.startswith('practice/') or p=='index.html':html=re.sub('href="[^"]*吉他练习室.html"', 'href="/"',html)
   elif f.name==HOME and LIB==BASE:html=html.replace('"songs/','"/finger/songs/').replace('href="practice/','href="/finger/practice/').replace('href="index.html"','href="/finger/index.html"')
   return self.respond(html,'text/html')
  self.send_response(200);self.send_header('Content-Type',self.guess_type(str(f)));self.send_header('Content-Length',str(f.stat().st_size));self.send_header('X-Content-Type-Options','nosniff');self.end_headers()
  if self.command!='HEAD':
   with f.open('rb') as fp:shutil.copyfileobj(fp,self.wfile)
 def do_POST(self):
  if self.path not in ('/library-save','/library-delete') or self.headers.get('Host')!=ADDR or self.headers.get('Origin')!=SITE or self.headers.get('X-Guitar')!='1':return self.send_error(403)
  try:
   size=int(self.headers['Content-Length'])
   if self.path=='/library-delete':
    if not 0<size<=4096:raise ValueError
    data=json.loads(self.rfile.read(size))
    if data.get('confirmed') is not True or not isinstance(data.get('id'),str):raise ValueError
    remove_song(data['id'])
    return self.respond({'deleted':True})
   if not 0<size<=536870912:raise ValueError
   line=self.rfile.readline(65536);meta=json.loads(line)
   if meta['mode'] not in ['append','replace','create'] or not meta['files']:raise ValueError
   if any(type(x['size']) is not int or x['size']<4 or x['ext'] not in ('jpg','png','webp','pdf') for x in meta['files']):raise ValueError
   if sum(x['size'] for x in meta['files'])+len(line)!=size:raise ValueError
   with guard:
    record={}
    if meta['mode']=='create':
     record={k:meta[k].strip() for k in ('type','name','artist','key','capo')}
     if record['type'] not in ('弹唱','指弹') or not clean(record['name']) or not clean(record['artist']) or any(len(v)>64 for v in record.values()):raise ValueError
     if any(ord(c)<32 for v in record.values() for c in v):raise ValueError
     root=ROOT if record['type']=='弹唱' else BASE/'指弹谱库'
     base=clean(record['artist'])+'-'+clean(record['name']);d=root/base;i=2
     while d.exists() or d in dirs.values():d=root/(base+' ('+str(i)+')');i+=1
     key='custom-'+uuid.uuid4().hex
    else:
     key=meta['id'];d=dirs.get(key)
     if d is None:d,record=custom()[key]
    if d.resolve().parent not in (ROOT.resolve(),(BASE/'指弹谱库').resolve()):raise ValueError
    d.mkdir(exist_ok=True,parents=True);names=pages(d) if meta['mode']=='append' else []
    token=uuid.uuid4().hex[:16]
    for x in meta['files']:
     n=x['size'];ext=x['ext']
     if n<4 or ext not in ['jpg','png','webp','pdf']:raise ValueError
     name=f'{len(names)+1:03}-{token}.{ext}'
     with (d/name).open('xb') as fp:
      while n:
       chunk=self.rfile.read(min(n,1048576))
       if not chunk:raise ValueError
       fp.write(chunk);n-=len(chunk)
     names.append(name)
    tmp=d/(token+'.tmp');tmp.write_text(json.dumps({**record,'id':key,'pages':names},ensure_ascii=False),'utf8');tmp.replace(d/'当前谱页.json')
   self.respond({'saved':len(names),'id':key})
  except (ValueError,KeyError,TypeError,OSError):self.send_error(400)
if __name__=='__main__':
 try:server=ThreadingHTTPServer(('127.0.0.1',PORT),Handler)
 except OSError:
  state=json.load(req.urlopen(SITE+'/library-status',timeout=2))
  if state.get('base')!=str(BASE) or state.get('version')!=2:
   raise RuntimeError('请先关闭其他版本的吉他练习室。')
  if '--silent' not in __import__('sys').argv:webbrowser.open(SITE)
 else:
  if '--silent' not in __import__('sys').argv:webbrowser.open(SITE)
  server.serve_forever()

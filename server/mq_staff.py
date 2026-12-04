"""Independent MQ_AI staff service. Never imports the personal MQ_AI server."""
import argparse, hashlib, hmac, json, os, secrets, sqlite3, threading, urllib.request
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT=Path(os.environ.get('MQ_STAFF_DATA',r'C:\MQ-AI\DATA\MQ_STAFF'))
DB=ROOT/'staff.sqlite3'
LOCK=threading.BoundedSemaphore(1)
def db():
    ROOT.mkdir(parents=True,exist_ok=True)
    c=sqlite3.connect(DB); c.execute('CREATE TABLE IF NOT EXISTS staff (name TEXT PRIMARY KEY, digest TEXT NOT NULL)'); return c
def digest(s): return hashlib.sha256(s.encode()).hexdigest()
def authorized(token):
    with db() as c: return any(hmac.compare_digest(digest(token),r[0]) for r in c.execute('SELECT digest FROM staff'))
class Handler(BaseHTTPRequestHandler):
    def origin(self): return self.headers.get('Origin','')
    def allowed(self): return self.origin() in os.environ.get('MQ_STAFF_ORIGINS','').split(',') and bool(self.origin())
    def reply(self,code,data):
        b=json.dumps(data,ensure_ascii=False).encode(); self.send_response(code)
        if self.allowed(): self.send_header('Access-Control-Allow-Origin',self.origin()); self.send_header('Vary','Origin')
        self.send_header('Content-Type','application/json'); self.send_header('Cache-Control','no-store'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self):
        if not self.allowed(): return self.reply(403,{'error':'Origin not allowed'})
        self.send_response(204); self.send_header('Access-Control-Allow-Origin',self.origin()); self.send_header('Access-Control-Allow-Methods','POST, OPTIONS'); self.send_header('Access-Control-Allow-Headers','Authorization, Content-Type'); self.send_header('Vary','Origin'); self.end_headers()
    def do_GET(self):
        if not self.allowed(): return self.reply(403,{'error':'Origin not allowed'})
        if self.path!='/health': return self.reply(404,{'error':'Unknown route'})
        try:
            with urllib.request.urlopen('http://127.0.0.1:11434/api/tags',timeout=3) as r:
                models=json.load(r).get('models',[])
            ready=any(m.get('name')==os.environ.get('MQ_STAFF_MODEL','qwen2.5:0.5b') for m in models)
            self.reply(200,{'ready':ready})
        except Exception: self.reply(503,{'ready':False})
    def do_POST(self):
        if not self.allowed(): return self.reply(403,{'error':'Origin not allowed'})
        token=self.headers.get('Authorization','').removeprefix('Bearer ')
        if not token or not authorized(token): return self.reply(401,{'error':'Invalid staff pairing code'})
        if self.path!='/chat': return self.reply(404,{'error':'Unknown route'})
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=12000: return self.reply(413,{'error':'Request too large'})
            q=json.loads(self.rfile.read(n)).get('question','').strip()
            if not 0<len(q)<=2000: return self.reply(400,{'error':'Question required (max 2000 characters)'})
        except (ValueError,TypeError,AttributeError): return self.reply(400,{'error':'Invalid request'})
        if not LOCK.acquire(False): return self.reply(429,{'error':'MQ_AI busy; retry shortly'})
        try:
            payload={'model':os.environ.get('MQ_STAFF_MODEL','qwen2.5:0.5b'),'stream':False,'messages':[{'role':'system','content':'You are MQ_AI, a field service technical helper. Answer in Hindi or the user language. Never invent machine readings. For electrical, refrigerant or hazardous work advise safe isolation and qualified technician. No access to private records or tools.'},{'role':'user','content':q}],'options':{'num_ctx':1024,'num_predict':160},'keep_alive':'0s'}
            req=urllib.request.Request('http://127.0.0.1:11434/api/chat',data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
            with urllib.request.urlopen(req,timeout=120) as r: answer=json.load(r)['message']['content']
            self.reply(200,{'answer':answer})
        except Exception: self.reply(503,{'error':'Ollama unavailable or timed out'})
        finally: LOCK.release()
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('action',choices=['serve','pair','revoke']); p.add_argument('name',nargs='?'); a=p.parse_args()
    if a.action=='serve':
        if not os.environ.get('MQ_STAFF_ORIGINS'): p.error('Set MQ_STAFF_ORIGINS first')
        ThreadingHTTPServer(('127.0.0.1',18766),Handler).serve_forever()
    elif not a.name: p.error('Staff name required')
    elif a.action=='pair':
        t=secrets.token_urlsafe(32)
        with db() as c: c.execute('INSERT OR REPLACE INTO staff VALUES (?,?)',(a.name,digest(t)))
        print('Pairing code (share privately):',t)
    else:
        with db() as c: c.execute('DELETE FROM staff WHERE name=?',(a.name,))
        print('Revoked')

import http.server,os,time
os.chdir('hls')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
    def do_GET(s):
        if not s.path.startswith('/live'): return super().do_GET()
        s.send_response(200); s.send_header('Content-Type','video/mp2t'); s.end_headers()
        d=open('c.ts','rb').read(); n=0; r=len(d)//60//188*188//4*4
        try:
            s.wfile.write(d[:r*3]); n=r*3
            while n<len(d): time.sleep(.9); s.wfile.write(d[n:n+r]); n+=r
        except Exception: pass
H.extensions_map={'.ts':'video/mp2t','.m3u8':'application/vnd.apple.mpegurl','.m3u':'audio/mpegurl'}
http.server.ThreadingHTTPServer(('127.0.0.1',8123),H).serve_forever()

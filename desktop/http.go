package desktop

import (
	"encoding/json"
	"fmt"
	"html"
	"io"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type countedResponse struct {
	http.ResponseWriter
	s *service
}

func (c countedResponse) Write(b []byte) (int, error) {
	n, err := c.ResponseWriter.Write(b)
	c.s.down.Add(int64(n))
	return n, err
}
func (c countedResponse) Unwrap() http.ResponseWriter { return c.ResponseWriter }
func (s *service) ServeHTTP(writer http.ResponseWriter, r *http.Request) {
	w := countedResponse{writer, s}
	headers(w)
	s.requests.Add(1)
	defer s.requests.Add(-1)
	local := r.Context().Value(http.LocalAddrContextKey).(net.Addr).String()
	s.tunnel.Lock()
	viaTunnel := s.host != "" && r.Host == s.host && strings.HasPrefix(local, "127.0.0.1:")
	s.tunnel.Unlock()
	if r.Host != local && !viaTunnel {
		http.Error(w, "Invalid host", 403)
		return
	}
	if r.Method != "GET" && r.Method != "HEAD" && r.Method != "POST" {
		http.Error(w, "Method", 405)
		return
	}
	if r.ContentLength > 0 {
		s.up.Add(r.ContentLength)
	}
	path := r.URL.Path
	op := strings.TrimPrefix(path, "/_k/")
	api := op != path
	if api || s.p.Type == "cloud" {
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
	}
	if r.Method == "POST" {
		if (api || s.p.Type != "proxy") && r.Header.Get("X-Kinoko") != "1" {
			http.Error(w, "Invalid request", 403)
			return
		}
		scheme := "http://"
		if viaTunnel {
			scheme = "https://"
		}
		if origin := r.Header.Get("Origin"); origin != "" && origin != scheme+r.Host {
			http.Error(w, "Invalid origin", 403)
			return
		}
	}
	cookie := "kinoko_" + strconv.Itoa(s.p.Port)
	key := ""
	if c, e := r.Cookie(cookie); e == nil {
		key = c.Value
	}
	if api {
		switch op {
		case "login.js", "cloud.js", "ui.css", "wide.css", "manga.webp", "motion.js", "motion.css", "icons.js", "latin400.woff2", "latin600.woff2", "latin700.woff2", "thai400.woff2", "thai600.woff2", "thai700.woff2", "brand.woff2":
			asset(w, s.files, "assets/"+op)
			return
		case "info":
			respond(w, object{"name": s.p.Name, "port": s.p.Port, "mode": s.p.Type})
			return
		case "login":
			if r.Method != "POST" || !s.p.Auth {
				http.Error(w, "Method", 405)
				return
			}
			s.login(w, r, cookie, viaTunnel)
			return
		case "logout":
			if r.Method != "POST" {
				http.Error(w, "Method", 405)
				return
			}
			s.auth.Lock()
			delete(s.sessions, key)
			s.auth.Unlock()
			http.SetCookie(w, &http.Cookie{Name: cookie, Path: "/", MaxAge: -1, HttpOnly: true, SameSite: http.SameSiteStrictMode, Secure: viaTunnel})
			w.WriteHeader(204)
			return
		}
	}
	var u user
	g := grant{R: "lv"}
	if s.p.Auth {
		s.auth.Lock()
		a, ok := s.sessions[key]
		s.auth.Unlock()
		if !ok || time.Now().After(a.expires) {
			if api || r.Method == "POST" {
				http.Error(w, "กรุณาเข้าสู่ระบบ", 401)
			} else {
				asset(w, s.files, "assets/login.html")
			}
			return
		}
		u = a.u
		g = u.Grants[s.p.ID]
	}
	s.last.Store(time.Now().Unix())
	if s.p.Type == "proxy" && !api {
		s.proxy(w, r)
		return
	}
	if s.p.Type == "web" && !api {
		s.web(w, r)
		return
	}
	if s.p.Type != "cloud" {
		http.NotFound(w, r)
		return
	}
	if !api {
		if path != "/" || r.Method == "POST" {
			http.NotFound(w, r)
			return
		}
		asset(w, s.files, "assets/cloud.html")
		return
	}
	if op == "me" {
		respond(w, object{"name": s.p.Name, "user": u.Name, "rights": g.R, "port": s.p.Port})
		return
	}
	s.cloud(w, r, op, g, key)
}

func (s *service) login(w http.ResponseWriter, r *http.Request, cookie string, secure bool) {
	var q struct{ Name, Pass string }
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&q) != nil || len(q.Pass) > 512 {
		http.Error(w, "Invalid login", 400)
		return
	}
	ip, _, _ := net.SplitHostPort(r.RemoteAddr)
	s.auth.Lock()
	now := time.Now()
	a := s.attempts[ip]
	for len(a) > 0 && now.Sub(a[0]) > time.Minute {
		a = a[1:]
	}
	if len(a) >= 12 || len(s.sessions) >= 1024 {
		s.auth.Unlock()
		http.Error(w, "กรุณารอสักครู่ก่อนลองอีกครั้ง", 429)
		return
	}
	s.attempts[ip] = append(a, now)
	s.auth.Unlock()
	select {
	case s.loginSlots <- struct{}{}:
		defer func() { <-s.loginSlots }()
	default:
		http.Error(w, "ลองใหม่อีกครั้ง", 429)
		return
	}
	var found user
	for _, u := range s.users {
		if u.Name == strings.TrimSpace(q.Name) {
			found = u
			break
		}
	}
	correct := matches(found, q.Pass)
	s.auth.Lock()
	defer s.auth.Unlock()
	issue := ""
	switch {
	case found.ID == "":
		issue = "ไม่พบชื่อผู้ใช้"
	case found.Disabled:
		issue = "บัญชีถูกระงับ"
	case !correct:
		issue = "รหัสผ่านไม่ตรง"
	case found.Grants[s.p.ID].R == "":
		issue = "บัญชีนี้ไม่มีสิทธิ์ในพอร์ตนี้"
	}
	s.loginIssue = issue
	if issue != "" {
		http.Error(w, "เข้าสู่ระบบไม่สำเร็จ", 401)
		return
	}
	delete(s.attempts, ip)
	key := randomKey()
	s.sessions[key] = session{found, time.Now().Add(12 * time.Hour)}
	s.last.Store(time.Now().Unix())
	http.SetCookie(w, &http.Cookie{Name: cookie, Value: key, Path: "/", MaxAge: 43200, HttpOnly: true, SameSite: http.SameSiteStrictMode, Secure: secure})
	w.WriteHeader(204)
}

func (s *service) proxy(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Upgrade") != "" || r.URL.IsAbs() {
		http.Error(w, "HTTP only", 400)
		return
	}
	target := &url.URL{Scheme: "http", Host: fmt.Sprintf("127.0.0.1:%d", s.p.Target)}
	proxy := &httputil.ReverseProxy{
		Rewrite: func(p *httputil.ProxyRequest) {
			p.SetURL(target)
			p.Out.Header.Del("Cookie")
			p.Out.Header.Del("Authorization")
			p.Out.Header.Del("X-Kinoko-Admin")
		},
		ModifyResponse: func(resp *http.Response) error { resp.Header.Del("Set-Cookie"); return nil },
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, e error) {
			http.Error(w, "ติดต่อเว็บปลายทางในเครื่องไม่ได้", 502)
		},
	}
	proxy.ServeHTTP(w, r)
}
func (s *service) web(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" && r.Method != "HEAD" {
		http.Error(w, "Read only", 405)
		return
	}
	rel := strings.TrimSuffix(strings.TrimPrefix(r.URL.Path, "/"), "/")
	if !relOK(rel) {
		http.NotFound(w, r)
		return
	}
	p := diskPath(rel)
	st, e := safeStat(s.root, p)
	if e != nil {
		http.NotFound(w, r)
		return
	}
	if st.IsDir() {
		if !strings.HasSuffix(r.URL.Path, "/") {
			http.Redirect(w, r, (&url.URL{Path: "/" + rel + "/"}).EscapedPath(), 301)
			return
		}
		idx := filepath.Join(p, s.p.Index)
		if i, e := safeStat(s.root, idx); e == nil && !i.IsDir() {
			p = idx
		} else if s.p.Listing {
			files, e := dirList(s.root, p)
			if e != nil {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			fmt.Fprintf(w, "<!doctype html><meta name=viewport content='width=device-width'><title>%s</title><h1>%s</h1><ul>", html.EscapeString(s.p.Name), html.EscapeString(s.p.Name))
			for _, f := range files {
				suffix := ""
				if f.Dir {
					suffix = "/"
				}
				fmt.Fprintf(w, "<li><a href='./%s%s'>%s%s</a></li>", url.PathEscape(f.Name), suffix, html.EscapeString(f.Name), suffix)
			}
			io.WriteString(w, "</ul>")
			return
		} else {
			http.NotFound(w, r)
			return
		}
	}
	stream(w, r, s.root, p, false)
}
func stream(w http.ResponseWriter, r *http.Request, root *os.Root, p string, download bool) {
	if st, e := safeStat(root, p); e != nil || !st.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	file, e := root.Open(p)
	if e != nil {
		http.NotFound(w, r)
		return
	}
	defer file.Close()
	info, e := file.Stat()
	if e != nil || !info.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	if download {
		w.Header().Set("Content-Disposition", "attachment; filename*=UTF-8''"+url.PathEscape(info.Name()))
		w.Header().Set("Content-Type", "application/octet-stream")
	} else {
		w.Header().Set("Content-Type", fileType(info.Name()))
	}
	http.ServeContent(w, r, info.Name(), info.ModTime(), file)
}

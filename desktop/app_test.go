package desktop

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

func unused(t *testing.T) int {
	t.Helper()
	l, e := net.Listen("tcp4", "127.0.0.1:0")
	if e != nil {
		t.Fatal(e)
	}
	defer l.Close()
	return l.Addr().(*net.TCPAddr).Port
}
func must(t *testing.T, e error) {
	t.Helper()
	if e != nil {
		t.Fatal(e)
	}
}
func setup(t *testing.T) (*manager, config, string) {
	t.Helper()
	base := t.TempDir()
	dir := filepath.Join(base, "config")
	root := filepath.Join(base, "shared")
	must(t, os.MkdirAll(dir, 0700))
	must(t, os.MkdirAll(filepath.Join(root, "library"), 0700))
	m := &manager{dir: dir, live: map[string]*service{}, files: os.DirFS("..")}
	must(t, m.load())
	c := m.cfg
	c.Ports = []port{{ID: "c", Profile: "main", Name: "Cloud", Type: "cloud", Port: unused(t), Root: root, Enabled: true, Routes: []string{"lo4"}, Auth: true}}
	c.Users = []user{{ID: "a", Name: "A", Pass: "example-12345", Grants: map[string]grant{"c": {R: "lvducrx", Path: "library"}}}, {ID: "b", Name: "B", Pass: "example-54321", Grants: map[string]grant{"c": {R: "lv", Path: "library"}}}}
	t.Cleanup(func() { m.action("allOff", "") })
	return m, c, root
}
func client() *http.Client {
	j, _ := cookiejar.New(nil)
	return &http.Client{Jar: j, Timeout: 5 * time.Second}
}
func urlOf(p port) string { return "http://127.0.0.1:" + strconv.Itoa(p.Port) }
func req(t *testing.T, c *http.Client, u, body string, code int, headers ...string) []byte {
	t.Helper()
	method := "GET"
	if body != "-" {
		method = "POST"
	} else {
		body = ""
	}
	r, e := http.NewRequest(method, u, strings.NewReader(body))
	must(t, e)
	r.Header.Set("X-Kinoko", "1")
	for i := 0; i < len(headers); i += 2 {
		r.Header.Set(headers[i], headers[i+1])
	}
	res, e := c.Do(r)
	must(t, e)
	defer res.Body.Close()
	b, e := io.ReadAll(res.Body)
	must(t, e)
	if res.StatusCode != code {
		t.Fatalf("%s %s: got %d, expected %d (%.120s)", method, u, res.StatusCode, code, b)
	}
	return b
}
func TestCloud(t *testing.T) {
	m, c, root := setup(t)
	must(t, os.WriteFile(filepath.Join(root, "outside.txt"), []byte("private"), 0600))
	must(t, m.save(c))
	exposed, _ := json.Marshal(m.cfg.public())
	if bytes.Contains(exposed, []byte("hash")) || bytes.Contains(exposed, []byte("example-")) {
		t.Fatal("secret in dashboard")
	}
	must(t, m.save(m.cfg.public()))
	must(t, m.load())
	must(t, m.action("groupOn", "main"))
	a, b := client(), client()
	base := urlOf(c.Ports[0]) + "/_k/"
	req(t, a, base+"list", "-", 401)
	req(t, a, base+"login", `{"name":"A","pass":"example-12345"}`, 204)
	req(t, b, base+"login", `{"name":"B","pass":"example-54321"}`, 204)
	req(t, b, base+"upload?name=data.txt", "bad", 403)
	req(t, a, base+"list?p=../", "-", 400)
	req(t, a, base+"download?p=outside.txt", "-", 404)
	if os.Symlink("../outside.txt", filepath.Join(root, "library", "linked.txt")) == nil {
		req(t, a, base+"download?p=linked.txt", "-", 404)
	}
	req(t, a, base+"upload?name=data.txt", "abcde", 200)
	req(t, a, base+"upload?name=data.txt", "second", 409)
	req(t, b, base+"download?p=data.txt", "-", 403)
	if part := req(t, a, base+"download?p=data.txt", "-", 206, "Range", "bytes=1-3"); string(part) != "bcd" {
		t.Fatal("range")
	}
	req(t, a, base+"mkdir?name=photos", "", 200)
	req(t, a, base+"copy?p=data.txt&to=photos", "", 200)
	req(t, a, base+"rename?p=data.txt&name=clip.mp4", "", 200)
	req(t, a, base+"move?p=clip.mp4&to=photos", "", 200)
	req(t, a, base+"delete?p=photos/clip.mp4", "", 200)
	req(t, a, base+"restore?name=clip.mp4", "", 200)
	req(t, a, base+"delete?p=clip.mp4", "", 200)
	req(t, a, base+"purge?name=clip.mp4", "", 200)
	ref := string(req(t, a, base+"begin?name=multi.txt&size=6", "", 200))
	req(t, a, base+"part?ref="+ref+"&offset=0&bytes=3", "123", 200)
	req(t, a, base+"part?ref="+ref+"&offset=3&bytes=3", "456", 200)
	data := req(t, a, base+"zip?files="+url.QueryEscape(`["photos","multi.txt"]`), "-", 200)
	z, e := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	must(t, e)
	if len(z.File) != 3 {
		t.Fatal("ZIP")
	}
	if string(req(t, a, base+"download?p=multi.txt", "-", 200)) != "123456" {
		t.Fatal("staged upload")
	}
	req(t, a, base+"logout", "", 204)
	req(t, a, base+"list", "-", 401)
}
func TestHostingAndForward(t *testing.T) {
	m, c, root := setup(t)
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Cookie") != "" {
			t.Error("forwarded credentials")
		}
		io.WriteString(w, r.URL.RequestURI())
	}))
	defer target.Close()
	p := c.Ports[0]
	p.Type = "web"
	p.Index = "index.html"
	p.Auth = false
	must(t, os.WriteFile(filepath.Join(root, p.Index), []byte("Manga Web"), 0600))
	q := p
	q.Type = "proxy"
	q.ID = "proxy"
	q.Port = unused(t)
	q.Target = target.Listener.Addr().(*net.TCPAddr).Port
	q.Auth = true
	c.Ports = []port{p, q}
	c.Users[0].Grants[q.ID] = grant{R: "lv"}
	must(t, m.save(c))
	must(t, m.action("groupOn", "main"))
	a := client()
	if string(req(t, a, urlOf(p)+"/", "-", 200)) != "Manga Web" {
		t.Fatal("index")
	}
	req(t, a, urlOf(p)+"/", "x", 405)
	req(t, a, urlOf(q)+"/_k/login", `{"name":"A","pass":"example-12345"}`, 204)
	if string(req(t, a, urlOf(q)+"/foo?p=a", "-", 200)) != "/foo?p=a" {
		t.Fatal("forward")
	}
	must(t, m.action("allOff", ""))
	if len(m.live) != 0 {
		t.Fatal("listeners still registered")
	}
}
func TestSettingsAndRoutes(t *testing.T) {
	m, c, _ := setup(t)
	p := &c.Ports[0]
	p.Routes = []string{"ts4", "ts6"}
	must(t, m.save(c))
	data, e := os.ReadFile(filepath.Join(m.dir, "config.json"))
	must(t, e)
	if bytes.Contains(data, []byte("example-")) {
		t.Fatal("stored password")
	}
	p.Auth = false
	if m.save(c) == nil {
		t.Fatal("anonymous cloud")
	}
	p.Auth = true
	p.Root = m.dir
	if m.save(c) == nil {
		t.Fatal("private settings shared")
	}
}

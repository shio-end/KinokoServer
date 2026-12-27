package desktop

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

type object = map[string]any
type manager struct {
	sync.Mutex
	dir, key, addr      string
	adminPort           int
	files               fs.FS
	cfg                 config
	revision, completed int
	live                map[string]*service
	logs                []string
	cancel              context.CancelFunc
}

func respond(w http.ResponseWriter, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(value)
}
func headers(w http.ResponseWriter) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Cross-Origin-Resource-Policy", "same-origin")
}
func asset(w http.ResponseWriter, f fs.FS, p string) {
	b, e := fs.ReadFile(f, p)
	if e != nil {
		http.Error(w, "Not found", 404)
		return
	}
	mimeType := mime.TypeByExtension(filepath.Ext(p))
	switch filepath.Ext(p) {
	case ".js":
		mimeType = "text/javascript; charset=utf-8"
	case ".html":
		mimeType = "text/html; charset=utf-8"
	case ".css":
		mimeType = "text/css; charset=utf-8"
	case ".woff2":
		mimeType = "font/woff2"
	case ".webp":
		mimeType = "image/webp"
	}
	w.Header().Set("Content-Type", mimeType)
	w.Write(b)
}
func (m *manager) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	headers(w)
	w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'")
	if r.Host != m.addr || r.Header.Get("Origin") != "" && r.Header.Get("Origin") != "http://"+m.addr {
		http.Error(w, "Local only", 403)
		return
	}
	if r.Method == "GET" {
		switch r.URL.Path {
		case "/":
			asset(w, m.files, "desktop/ui/index.html")
		case "/desktop.js", "/desktop.css", "/workspace.js":
			asset(w, m.files, "desktop/ui"+r.URL.Path)
		case "/favicon.ico":
			asset(w, m.files, "res/drawable-nodpi/icon.png")
		default:
			name := strings.TrimPrefix(r.URL.Path, "/")
			if !nameOK(name) {
				http.NotFound(w, r)
				return
			}
			asset(w, m.files, "assets/"+name)
		}
		return
	}
	if r.Method != "POST" || subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Kinoko-Admin")), []byte(m.key)) != 1 || !strings.HasPrefix(r.URL.Path, "/control/") {
		http.Error(w, "เปิดจากโปรแกรม Kinoko อีกครั้ง", 403)
		return
	}
	var q struct {
		Config           config
		Revision         int
		Action, ID, Path string
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<20)).Decode(&q) != nil {
		http.Error(w, "Invalid request", 400)
		return
	}
	op := strings.TrimPrefix(r.URL.Path, "/control/")
	if op == "folders" {
		m.folders(w, q.Path)
		return
	}
	m.Lock()
	defer m.Unlock()
	var err error
	switch op {
	case "shutdown":
		respond(w, true)
		m.cancel()
		return
	case "status", "load":
	case "save", "action":
		if q.Revision != m.revision {
			http.Error(w, "ข้อมูลเปลี่ยนจากหน้าต่างอื่น กรุณาโหลดหน้าใหม่", 409)
			return
		}
		if op == "save" {
			err = m.save(q.Config)
		} else {
			err = m.action(q.Action, q.ID)
			m.completed++
		}
	default:
		http.NotFound(w, r)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	active := object{}
	for id, s := range m.live {
		active[id] = s.status()
	}
	data := object{"revision": m.revision, "storage": diskUsage(m.dir), "network": object{"items": interfaces(), "installed": false}, "status": object{"running": active, "logs": m.logs, "completed": m.completed, "busy": false}}
	if op == "save" || op == "load" {
		_, e := exec.LookPath("cloudflared")
		data["tunnelAvailable"] = e == nil
		data["config"] = m.cfg.public()
		data["os"] = runtime.GOOS
	}
	respond(w, data)
}
func (m *manager) folders(w http.ResponseWriter, path string) {
	home, _ := os.UserHomeDir()
	if path == "" {
		path = home
	}
	dir, e := canonical(path)
	if e != nil {
		http.Error(w, e.Error(), 400)
		return
	}
	list, e := os.ReadDir(dir)
	if e != nil {
		http.Error(w, "ไม่สามารถอ่านโฟลเดอร์ได้", 403)
		return
	}
	names := []object{}
	for _, v := range list {
		if !v.IsDir() || v.Type()&os.ModeSymlink != 0 || strings.HasPrefix(v.Name(), ".") {
			continue
		}
		full := filepath.Join(dir, v.Name())
		if !inside(m.dir, full) {
			names = append(names, object{"name": v.Name(), "path": full})
		}
	}
	respond(w, object{"path": dir, "parent": filepath.Dir(dir), "home": home, "drives": drives(), "folders": names, "allowed": !m.forbidden(dir)})
}
func Run(files fs.FS) error {
	userDir, err := os.UserConfigDir()
	if err != nil {
		return err
	}
	dir := flag.String("config-dir", filepath.Join(userDir, "KinokoServer"), "Folder for private settings")
	noBrowser := flag.Bool("no-browser", false, "Print the local control URL without opening a browser")
	version := flag.Bool("version", false, "Print version and exit")
	flag.Parse()
	if *version {
		fmt.Println("Kinoko Desktop 1.5.0 •", runtime.GOOS, runtime.GOARCH)
		return nil
	}
	abs, err := filepath.Abs(*dir)
	if err != nil {
		return err
	}
	if err = os.MkdirAll(abs, 0700); err != nil {
		return err
	}
	abs, err = canonical(abs)
	if err != nil {
		return err
	}
	lock, err := lockConfig(filepath.Join(abs, "desktop.lock"))
	if err != nil {
		return fmt.Errorf("Kinoko is already running or the configuration directory is unavailable: %w", err)
	}
	defer lock.Close()
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	m := &manager{files: files, dir: abs, key: randomKey(), cancel: cancel, live: map[string]*service{}, logs: []string{}}
	if err = m.load(); err != nil {
		return fmt.Errorf("config.json: %w", err)
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	m.addr = listener.Addr().String()
	m.adminPort = listener.Addr().(*net.TCPAddr).Port
	control := "http://" + m.addr + "/#" + m.key
	host := &http.Server{Handler: m, ReadHeaderTimeout: 8 * time.Second, ReadTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second}
	go func() {
		if e := host.Serve(listener); e != nil && e != http.ErrServerClosed {
			cancel()
		}
	}()
	fmt.Printf("Kinoko Desktop 1.5.0  |  %s %s\nPrivate control panel (keep this link private):\n%s\nKeep this window open. Press Ctrl+C to stop.\n", runtime.GOOS, runtime.GOARCH, control)
	if !*noBrowser {
		go openBrowser(control)
	}
	tick := time.NewTicker(4 * time.Second)
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			c, stop := context.WithTimeout(context.Background(), time.Second)
			defer stop()
			host.Shutdown(c)
			m.Lock()
			m.action("allOff", "")
			m.Unlock()
			return nil
		case now := <-tick.C:
			m.Lock()
			for id, s := range m.live {
				if s.p.Idle > 0 && now.Unix()-s.last.Load() >= int64(s.p.Idle)*60 && s.requests.Load() == 0 {
					m.stop(id)
					continue
				}
				s.syncRoutes()
				s.expire()
			}
			m.Unlock()
		}
	}
}
func openBrowser(url string) {
	var cmd *exec.Cmd
	if runtime.GOOS == "windows" {
		cmd = exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", url)
	} else {
		cmd = exec.Command("xdg-open", url)
	}
	if cmd.Run() != nil {
		fmt.Println("Open the private control URL above in your browser.")
	}
}
func bytesText(free, total uint64) string {
	return strconv.FormatUint(free, 10) + "," + strconv.FormatUint(total, 10)
}

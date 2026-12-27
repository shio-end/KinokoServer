package desktop

import (
	"bufio"
	"context"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"net/netip"
	"os"
	"os/exec"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type endpoint struct {
	Key    string `json:"key"`
	Name   string `json:"name"`
	Kind   string `json:"kind"`
	IP     string `json:"ip"`
	Family int    `json:"family"`
	URL    string `json:"url,omitempty"`
}

func interfaces() []endpoint {
	all := []endpoint{{"lo4", "lo", "local", "127.0.0.1", 4, ""}, {"lo6", "lo", "local", "::1", 6, ""}}
	nics, _ := net.Interfaces()
	for _, nic := range nics {
		if nic.Flags&net.FlagUp == 0 || nic.Flags&net.FlagLoopback != 0 {
			continue
		}
		addresses, _ := nic.Addrs()
		for _, item := range addresses {
			pr, e := netip.ParsePrefix(item.String())
			if e != nil {
				continue
			}
			ip := pr.Addr().Unmap()
			if !ip.IsGlobalUnicast() || ip.IsLinkLocalUnicast() {
				continue
			}
			fam := 6
			if ip.Is4() {
				fam = 4
			}
			ts := netip.MustParsePrefix("100.64.0.0/10").Contains(ip) || netip.MustParsePrefix("fd7a:115c:a1e0::/48").Contains(ip)
			kind := "other"
			if ts {
				kind = "maybe"
			} else if ip.IsPrivate() {
				kind = "lan"
			}
			key := kind + ":" + nic.Name + ":" + ip.String()
			if ts && strings.Contains(strings.ToLower(nic.Name), "tailscale") {
				kind = "tail"
				key = "ts" + strconv.Itoa(fam)
			}
			all = append(all, endpoint{key, nic.Name, kind, ip.String(), fam, ""})
		}
	}
	return all
}

type session struct {
	u       user
	expires time.Time
}
type binding struct {
	server *http.Server
	e      endpoint
}
type service struct {
	p                        port
	files                    fs.FS
	users                    []user
	root                     *os.Root
	started                  time.Time
	last, up, down, requests atomic.Int64
	bindings                 map[string]binding
	waiting                  []object
	sessions                 map[string]session
	auth                     sync.Mutex
	attempts                 map[string][]time.Time
	loginSlots               chan struct{}
	loginIssue               string
	operations               sync.Mutex
	parts                    map[string]*transfer
	tunnel                   sync.Mutex
	host, msg                string
	cancel                   context.CancelFunc
}

func (m *manager) stop(id string) {
	if s := m.live[id]; s != nil {
		delete(m.live, id)
		s.close()
		m.record(fmt.Sprintf("หยุดพอร์ต %d แล้ว", s.p.Port))
	}
}
func (m *manager) start(p port) error {
	if m.live[p.ID] != nil {
		return nil
	}
	if p.Auth && !slices.ContainsFunc(m.cfg.Users, func(u user) bool { return !u.Disabled && u.Grants[p.ID].R != "" }) {
		return fmt.Errorf("เพิ่มผู้ใช้และกำหนดสิทธิ์พอร์ต %d ก่อน", p.Port)
	}
	if p.Port == m.adminPort || p.Type == "proxy" && p.Target == m.adminPort {
		return fmt.Errorf("พอร์ตนี้กำลังใช้ควบคุมโปรแกรม")
	}
	if p.Tunnel {
		if _, e := exec.LookPath("cloudflared"); e != nil {
			return fmt.Errorf("ต้องติดตั้ง cloudflared บนเครื่องก่อน")
		}
	}
	s := &service{files: m.files, users: m.cfg.Users, p: p, started: time.Now(), bindings: map[string]binding{}, sessions: map[string]session{}, attempts: map[string][]time.Time{}, loginSlots: make(chan struct{}, 3), parts: map[string]*transfer{}}
	if p.Type != "proxy" {
		d, e := canonical(p.Root)
		if e != nil || d != p.Root || m.forbidden(d) {
			return fmt.Errorf("ตรวจสอบตำแหน่งโฟลเดอร์พอร์ต %d", p.Port)
		}
		s.root, e = os.OpenRoot(d)
		if e != nil {
			return fmt.Errorf("เปิดโฟลเดอร์ไม่ได้")
		}
	}
	s.last.Store(time.Now().Unix())
	s.syncRoutes()
	if len(s.bindings) == 0 {
		for _, w := range s.waiting {
			if w["why"] == "bind" {
				s.close()
				return fmt.Errorf("เปิดพอร์ต %d ไม่ได้ อาจมีโปรแกรมอื่นกำลังใช้งาน", p.Port)
			}
		}
	}
	if p.Tunnel {
		if _, ok := s.bindings["127.0.0.1"]; !ok {
			s.close()
			return fmt.Errorf("Cloudflare ต้องใช้พอร์ตในเครื่อง IPv4")
		}
		ctx, cancel := context.WithCancel(context.Background())
		s.cancel = cancel
		s.msg = "กำลังเชื่อมต่อ Cloudflare"
		go s.runTunnel(ctx)
	}
	m.live[p.ID] = s
	m.record(fmt.Sprintf("เริ่มพอร์ต %d · %s", p.Port, p.Name))
	return nil
}
func (m *manager) action(op, id string) error {
	var first error
	for _, p := range m.cfg.Ports {
		switch {
		case (op == "portOn" && id == p.ID) || (op == "groupOn" && id == p.Profile && p.Enabled):
			if e := m.start(p); e != nil {
				m.record("⚠ " + e.Error())
				if first == nil {
					first = e
				}
			}
		case op == "allOff" || op == "portOff" && id == p.ID || op == "groupOff" && id == p.Profile:
			m.stop(p.ID)
		}
	}
	return first
}
func (s *service) syncRoutes() {
	wanted := map[string]endpoint{}
	s.waiting = []object{}
	all := interfaces()
	for _, key := range s.p.Routes {
		found := false
		for _, a := range all {
			if a.Key == key || key == "wifi4" && a.Kind == "lan" && a.Family == 4 {
				wanted[a.IP] = a
				found = true
				if key == "wifi4" {
					break
				}
			}
		}
		if !found {
			s.waiting = append(s.waiting, object{"key": key, "why": "waiting"})
		}
	}
	for ip, b := range s.bindings {
		if _, ok := wanted[ip]; !ok {
			b.server.Close()
			delete(s.bindings, ip)
		}
	}
	for ip, a := range wanted {
		if _, ok := s.bindings[ip]; ok {
			continue
		}
		addr := net.JoinHostPort(ip, strconv.Itoa(s.p.Port))
		l, e := net.Listen("tcp"+strconv.Itoa(a.Family), addr)
		if e != nil {
			s.waiting = append(s.waiting, object{"key": a.Key, "ip": ip, "why": "bind"})
			continue
		}
		a.URL = "http://" + addr
		srv := &http.Server{Handler: s, ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 15 * time.Minute, IdleTimeout: 45 * time.Second, MaxHeaderBytes: 64 << 10}
		s.bindings[ip] = binding{srv, a}
		go srv.Serve(l)
	}
}
func (s *service) status() object {
	s.auth.Lock()
	n, issue := len(s.sessions), s.loginIssue
	s.auth.Unlock()
	endpoints := []endpoint{}
	for _, a := range interfaces() {
		if b, ok := s.bindings[a.IP]; ok {
			endpoints = append(endpoints, b.e)
		}
	}
	s.tunnel.Lock()
	defer s.tunnel.Unlock()
	link := ""
	if s.host != "" {
		link = "https://" + s.host
	}
	return object{"users": n, "up": s.up.Load(), "down": s.down.Load(), "since": int(time.Since(s.started).Seconds()), "endpoints": endpoints, "waiting": s.waiting, "loginIssue": issue, "msg": s.msg, "link": link, "port": s.p.Port}
}
func (s *service) close() {
	if s.cancel != nil {
		s.cancel()
	}
	for _, b := range s.bindings {
		b.server.Close()
	}
	s.operations.Lock()
	for k := range s.parts {
		s.abort(k)
	}
	if s.root != nil {
		s.root.Close()
	}
	s.operations.Unlock()
}
func (s *service) expire() {
	now := time.Now()
	s.auth.Lock()
	for k, v := range s.sessions {
		if now.After(v.expires) {
			delete(s.sessions, k)
		}
	}
	for k, a := range s.attempts {
		if len(a) == 0 || now.Sub(a[len(a)-1]) > time.Minute {
			delete(s.attempts, k)
		}
	}
	s.auth.Unlock()
	if s.operations.TryLock() {
		for k, t := range s.parts {
			if now.Sub(t.last) > 30*time.Minute {
				s.abort(k)
			}
		}
		s.operations.Unlock()
	}
}

var quickURL = regexp.MustCompile(`https://([a-z0-9-]+\.trycloudflare\.com)\b`)

func (s *service) runTunnel(ctx context.Context) {
	defer func() {
		s.tunnel.Lock()
		s.host = ""
		s.msg = "Cloudflare หยุดทำงาน"
		s.tunnel.Unlock()
	}()
	cmd := exec.CommandContext(ctx, "cloudflared", "tunnel", "--no-autoupdate", "--url", fmt.Sprintf("http://127.0.0.1:%d", s.p.Port))
	out, e := cmd.StderrPipe()
	if e != nil || cmd.Start() != nil {
		return
	}
	scan := bufio.NewScanner(out)
	for scan.Scan() {
		if match := quickURL.FindStringSubmatch(scan.Text()); match != nil {
			s.tunnel.Lock()
			s.host = match[1]
			s.msg = "Tunnel ออนไลน์"
			s.tunnel.Unlock()
		}
	}
	cmd.Wait()
}

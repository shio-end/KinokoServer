package desktop

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

type config struct {
	Profiles []profile `json:"profiles"`
	Ports    []port    `json:"ports"`
	Users    []user    `json:"users"`
}
type profile struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}
type port struct {
	ID      string   `json:"id"`
	Profile string   `json:"profile"`
	Name    string   `json:"name"`
	Type    string   `json:"type"`
	Port    int      `json:"port"`
	Root    string   `json:"root,omitempty"`
	Folder  string   `json:"folder,omitempty"`
	Target  int      `json:"target"`
	Limit   int      `json:"limit"`
	Index   string   `json:"index"`
	Listing bool     `json:"listing"`
	Auth    bool     `json:"auth"`
	Enabled bool     `json:"enabled"`
	Tunnel  bool     `json:"tunnel"`
	Idle    int      `json:"idle"`
	Routes  []string `json:"routes"`
}
type grant struct {
	R    string `json:"r"`
	Path string `json:"path"`
}
type user struct {
	ID       string           `json:"id"`
	Name     string           `json:"name"`
	Disabled bool             `json:"disabled"`
	Grants   map[string]grant `json:"grants"`
	Hash     string           `json:"hash,omitempty"`
	Pass     string           `json:"pass,omitempty"`
}

func randomKey() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(b)
}
func verifier(password, salt string) string {
	b, err := pbkdf2.Key(sha256.New, password, []byte(salt), 210000, 32)
	if err != nil {
		panic(err)
	}
	return salt + "." + base64.RawURLEncoding.EncodeToString(b)
}
func matches(u user, pass string) bool {
	salt, _, _ := strings.Cut(u.Hash, ".")
	if salt == "" {
		salt = randomKey()
	}
	return subtle.ConstantTimeCompare([]byte(verifier(pass, salt)), []byte(u.Hash)) == 1
}
func (c config) public() config {
	c.Users = append([]user{}, c.Users...)
	for i := range c.Users {
		c.Users[i].Hash = ""
		c.Users[i].Pass = ""
	}
	return c
}

var idPattern = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,80}$`)

func nameOK(s string) bool {
	return s != "" && s != "." && s != ".." && utf8.ValidString(s) && len(s) <= 255 && strings.IndexFunc(s, unicode.IsControl) < 0 && !strings.ContainsAny(s, "/\\:") && !strings.HasSuffix(s, ".") && !strings.HasSuffix(s, " ") && !strings.HasPrefix(strings.ToLower(s), ".kinoko") && filepath.IsLocal(s)
}
func relOK(s string) bool {
	if s == "" {
		return true
	}
	for _, p := range strings.Split(s, "/") {
		if !nameOK(p) {
			return false
		}
	}
	return true
}
func inside(parent, file string) bool {
	r, err := filepath.Rel(parent, file)
	return err == nil && filepath.IsLocal(r)
}
func canonical(s string) (string, error) {
	if !filepath.IsAbs(s) || strings.HasPrefix(s, `\\`) {
		return "", fmt.Errorf("กรุณาใช้พาธเต็มในเครื่อง")
	}
	p, err := filepath.EvalSymlinks(s)
	if err != nil {
		return "", fmt.Errorf("ไม่พบโฟลเดอร์")
	}
	st, err := os.Stat(p)
	if err != nil || !st.IsDir() {
		return "", fmt.Errorf("เปิดโฟลเดอร์ไม่ได้")
	}
	return filepath.Clean(p), nil
}
func (m *manager) validate(c *config, loading bool) error {
	if len(c.Profiles) == 0 || len(c.Ports) > 128 || len(c.Users) > 512 {
		return fmt.Errorf("จำนวนโปรไฟล์ พอร์ต หรือบัญชีไม่ถูกต้อง")
	}
	profiles, names, ids := map[string]bool{}, map[string]bool{}, map[string]bool{}
	byID := map[string]port{}
	used, targets := map[int]bool{}, map[int]bool{}
	for _, v := range c.Profiles {
		if profiles[v.ID] || !idPattern.MatchString(v.ID) || strings.TrimSpace(v.Name) == "" {
			return fmt.Errorf("ตรวจสอบโปรไฟล์")
		}
		profiles[v.ID] = true
	}
	for i := range c.Ports {
		p := &c.Ports[i]
		if byID[p.ID].ID != "" || !idPattern.MatchString(p.ID) || !profiles[p.Profile] || strings.TrimSpace(p.Name) == "" || len(p.Name) > 240 || p.Port < 1024 || p.Port > 65535 || used[p.Port] || targets[p.Port] || p.Port == m.adminPort || len(p.Routes) == 0 || p.Limit < 0 || p.Limit > 1000000 || p.Idle < 0 || p.Idle > 1000000 {
			return fmt.Errorf("ตรวจสอบชื่อ พอร์ต และเครือข่าย")
		}
		used[p.Port] = true
		if !p.Auth {
			if p.Type != "web" || p.Tunnel {
				return fmt.Errorf("โปรดเปิดการเข้าสู่ระบบ")
			}
			for _, r := range p.Routes {
				if r != "lo4" && r != "lo6" && r != "wifi4" && !strings.HasPrefix(r, "lan:") {
					return fmt.Errorf("เครือข่ายนี้ต้องเข้าสู่ระบบ")
				}
			}
		}
		switch p.Type {
		case "proxy":
			if p.Target < 1024 || p.Target > 65535 || used[p.Target] || p.Target == m.adminPort {
				return fmt.Errorf("พอร์ตปลายทางไม่ถูกต้อง")
			}
			targets[p.Target] = true
			p.Root = ""
			p.Folder = ""
		case "cloud", "web":
			if p.Type == "web" && (!nameOK(p.Index) || strings.HasPrefix(p.Index, ".")) {
				return fmt.Errorf("ตรวจสอบไฟล์หน้าแรก")
			}
			if !filepath.IsAbs(p.Root) {
				return fmt.Errorf("เลือกโฟลเดอร์ก่อน")
			}
			if !loading {
				dir, e := canonical(p.Root)
				if e != nil {
					return e
				}
				p.Root = dir
				p.Folder = filepath.Base(dir)
			}
			if m.forbidden(p.Root) {
				return fmt.Errorf("เลือกโฟลเดอร์ย่อยแยกจากไฟล์ตั้งค่า Kinoko")
			}
			for _, other := range byID {
				if other.Type != "proxy" && p.Type != other.Type && (inside(p.Root, other.Root) || inside(other.Root, p.Root)) {
					return fmt.Errorf("แยกโฟลเดอร์เว็บออกจากคลาวด์")
				}
			}
		default:
			return fmt.Errorf("ไม่รู้จักโหมดนี้")
		}
		byID[p.ID] = *p
	}
	for i := range c.Users {
		u := &c.Users[i]
		u.Name = strings.TrimSpace(u.Name)
		if u.Name == "" || len(u.Name) > 240 || names[u.Name] || ids[u.ID] || !idPattern.MatchString(u.ID) {
			return fmt.Errorf("กรอกชื่อผู้ใช้ที่ไม่ซ้ำ")
		}
		names[u.Name] = true
		ids[u.ID] = true
		if u.Grants == nil {
			u.Grants = map[string]grant{}
		}
		for k, g := range u.Grants {
			if byID[k].ID == "" || g.R == "" || strings.Trim(g.R, "lvducrx") != "" || !relOK(g.Path) {
				return fmt.Errorf("ตรวจสอบสิทธิ์และโฟลเดอร์ย่อย")
			}
		}
		if !loading {
			u.Hash = ""
			if u.Pass != "" {
				if utf8.RuneCountInString(u.Pass) < 10 || utf8.RuneCountInString(u.Pass) > 128 {
					return fmt.Errorf("รหัสผ่านต้องมี 10–128 ตัวอักษร")
				}
				u.Hash = verifier(u.Pass, randomKey())
			} else {
				for _, v := range m.cfg.Users {
					if v.ID == u.ID {
						u.Hash = v.Hash
						break
					}
				}
			}
		}
		u.Pass = ""
		if u.Hash == "" {
			return fmt.Errorf("กรุณากำหนดรหัสผ่าน")
		}
	}
	return nil
}
func (m *manager) forbidden(p string) bool {
	return filepath.Dir(p) == p || inside(p, m.dir) || inside(m.dir, p) || strings.HasPrefix(p, `\\`)
}
func (m *manager) load() error {
	m.cfg = config{[]profile{{"main", "Kinoko"}}, []port{}, []user{}}
	b, e := os.ReadFile(filepath.Join(m.dir, "config.json"))
	if os.IsNotExist(e) {
		return nil
	}
	if e != nil {
		return e
	}
	if e = json.Unmarshal(b, &m.cfg); e != nil {
		return e
	}
	return m.validate(&m.cfg, true)
}
func (m *manager) save(c config) error {
	if len(m.live) != 0 {
		return fmt.Errorf("หยุดพอร์ตก่อนบันทึก")
	}
	if e := m.validate(&c, false); e != nil {
		return e
	}
	data, e := json.MarshalIndent(c, "", "  ")
	if e != nil {
		return e
	}
	tmp, e := os.CreateTemp(m.dir, ".save-*")
	if e != nil {
		return e
	}
	defer os.Remove(tmp.Name())
	if _, e = tmp.Write(data); e == nil {
		e = tmp.Sync()
	}
	if closeErr := tmp.Close(); e == nil {
		e = closeErr
	}
	if e == nil {
		e = os.Rename(tmp.Name(), filepath.Join(m.dir, "config.json"))
	}
	if e == nil {
		m.cfg = c
		m.revision++
		m.record("บันทึกการตั้งค่าแล้ว")
	}
	return e
}
func (m *manager) record(s string) {
	m.logs = append([]string{time.Now().Format("15:04:05") + " · " + s}, m.logs...)
	if len(m.logs) > 60 {
		m.logs = m.logs[:60]
	}
}

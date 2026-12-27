package desktop

import (
	"archive/zip"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type entry struct {
	Name     string `json:"n"`
	Dir      bool   `json:"d"`
	Size     int64  `json:"s"`
	Modified int64  `json:"m"`
	Type     string `json:"t"`
}

func fileType(n string) string {
	ext := strings.ToLower(filepath.Ext(n))
	switch ext {
	case ".js", ".mjs":
		return "text/javascript"
	case ".html", ".htm":
		return "text/html; charset=utf-8"
	case ".css":
		return "text/css"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".png", ".gif", ".webp", ".bmp", ".avif", ".heic", ".heif":
		return "image/" + ext[1:]
	case ".m4v", ".mp4":
		return "video/mp4"
	case ".webm":
		return "video/webm"
	case ".mov":
		return "video/quicktime"
	case ".mkv":
		return "video/x-matroska"
	case ".avi":
		return "video/x-msvideo"
	case ".mp3":
		return "audio/mpeg"
	case ".wav", ".flac", ".ogg":
		return "audio/" + ext[1:]
	case ".m4a":
		return "audio/mp4"
	case ".apk":
		return "application/vnd.android.package-archive"
	}
	if t := mime.TypeByExtension(ext); t != "" {
		return t
	}
	return "application/octet-stream"
}
func viewable(n string) bool {
	switch fileType(n) {
	case "image/png", "image/jpeg", "image/webp", "image/gif", "image/avif", "image/bmp", "image/heic", "image/heif", "video/mp4", "video/webm", "video/quicktime", "video/x-matroska", "video/x-msvideo", "video/3gpp", "audio/mpeg", "audio/mp4", "audio/ogg", "audio/wav", "audio/flac":
		return true
	}
	return false
}
func diskPath(rel string) string {
	if rel == "" {
		return "."
	}
	return filepath.FromSlash(rel)
}

// A grant gets a separate os.Root. Do not expose links, devices or named pipes.
func safeStat(root *os.Root, p string) (fs.FileInfo, error) {
	cur := "."
	for _, part := range strings.Split(filepath.ToSlash(p), "/") {
		cur = filepath.Join(cur, part)
		st, e := root.Lstat(cur)
		if e != nil {
			return nil, e
		}
		if !st.IsDir() && !st.Mode().IsRegular() {
			return nil, fs.ErrPermission
		}
	}
	return root.Lstat(p)
}
func dirList(root *os.Root, p string) ([]entry, error) {
	result := []entry{}
	st, e := safeStat(root, p)
	if e != nil || !st.IsDir() {
		return nil, fs.ErrNotExist
	}
	dir, e := root.Open(p)
	if e != nil {
		return nil, e
	}
	defer dir.Close()
	files, e := dir.ReadDir(-1)
	if e != nil {
		return nil, e
	}
	for _, f := range files {
		if !nameOK(f.Name()) {
			continue
		}
		st, e := root.Lstat(filepath.Join(p, f.Name()))
		if e != nil || !st.IsDir() && !st.Mode().IsRegular() {
			continue
		}
		result = append(result, entry{f.Name(), st.IsDir(), st.Size(), st.ModTime().UnixMilli(), fileType(f.Name())})
	}
	return result, nil
}
func allows(rights, want string) bool {
	for _, x := range want {
		if !strings.ContainsRune(rights, x) {
			return false
		}
	}
	return true
}

var getOps = map[string]string{"list": "l", "trash": "lx", "cover": "lv", "view": "v", "download": "d", "zip": "ld"}
var postOps = map[string]string{"upload": "u", "begin": "u", "part": "u", "abort": "u", "mkdir": "c", "rename": "r", "delete": "x", "restore": "xu", "purge": "x", "copy": "du", "move": "rxu"}

func (s *service) cloud(w http.ResponseWriter, r *http.Request, op string, g grant, key string) {
	q := r.URL.Query()
	want, ok := getOps[op]
	if r.Method == "POST" {
		want, ok = postOps[op]
	}
	if !ok {
		http.Error(w, "Method", 405)
		return
	}
	if !allows(g.R, want) {
		http.Error(w, "ไม่มีสิทธิ์ทำรายการนี้", 403)
		return
	}
	if !relOK(q.Get("p")) || !relOK(q.Get("to")) || !relOK(g.Path) {
		http.Error(w, "ชื่อไม่ถูกต้อง", 400)
		return
	}
	root := s.root
	if g.Path != "" {
		sub := diskPath(g.Path)
		st, err := safeStat(root, sub)
		if err != nil || !st.IsDir() {
			http.Error(w, "ไม่พบโฟลเดอร์ที่กำหนด", 404)
			return
		}
		root, err = s.root.OpenRoot(sub)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer root.Close()
	}
	p := diskPath(q.Get("p"))
	if r.Method == "POST" {
		if err := s.change(root, r, w, op, p, key); err != nil {
			switch {
			case errors.Is(err, fs.ErrExist):
				http.Error(w, "มีไฟล์ชื่อนี้อยู่แล้ว", 409)
			case errors.Is(err, fs.ErrNotExist):
				http.Error(w, "ไม่พบไฟล์หรือโฟลเดอร์", 404)
			case errors.Is(err, errLarge):
				http.Error(w, errLarge.Error(), 413)
			default:
				http.Error(w, "ทำรายการไม่ได้ โปรดตรวจชื่อและสิทธิ์โฟลเดอร์", 400)
			}
		}
		return
	}
	switch op {
	case "list", "trash":
		if op == "trash" {
			p = ".kinoko-trash"
		}
		a, e := dirList(root, p)
		if op == "trash" && errors.Is(e, fs.ErrNotExist) {
			a = []entry{}
			e = nil
		}
		if e != nil {
			http.NotFound(w, r)
			return
		}
		respond(w, a)
	case "view", "download":
		if op == "view" && !viewable(p) {
			http.Error(w, "ไม่มีตัวอย่าง", 415)
			return
		}
		stream(w, r, root, p, op == "download")
	case "cover":
		cover(w, r, root, p)
	case "zip":
		var names []string
		if json.Unmarshal([]byte(q.Get("files")), &names) != nil || len(names) == 0 || len(names) > 1000 {
			http.Error(w, "ไม่พบไฟล์", 400)
			return
		}
		for _, n := range names {
			if !nameOK(n) {
				http.Error(w, "ชื่อไม่ถูกต้อง", 400)
				return
			}
			if _, e := safeStat(root, filepath.Join(p, n)); e != nil {
				http.NotFound(w, r)
				return
			}
		}
		w.Header().Set("Content-Type", "application/zip")
		w.Header().Set("Content-Disposition", `attachment; filename="Kinoko.zip"`)
		if r.Method == "HEAD" {
			return
		}
		z := zip.NewWriter(w)
		for _, n := range names {
			if err := addZip(z, root, p, n, 0); err != nil {
				panic(http.ErrAbortHandler)
			}
		}
		z.Close()
	}
}
func addZip(z *zip.Writer, root *os.Root, base, rel string, depth int) error {
	if depth > 80 {
		return fs.ErrInvalid
	}
	p := filepath.Join(base, rel)
	st, e := safeStat(root, p)
	if e != nil {
		return e
	}
	name := filepath.ToSlash(rel)
	if st.IsDir() {
		if _, e = z.Create(name + "/"); e != nil {
			return e
		}
		list, e := dirList(root, p)
		if e != nil {
			return e
		}
		for _, entry := range list {
			if e = addZip(z, root, base, filepath.Join(rel, entry.Name), depth+1); e != nil {
				return e
			}
		}
		return nil
	}
	f, e := root.Open(p)
	if e != nil {
		return e
	}
	defer f.Close()
	dest, e := z.Create(name)
	if e != nil {
		return e
	}
	_, e = io.Copy(dest, f)
	return e
}

var errLarge = errors.New("เกินขนาดอัปโหลดที่กำหนด")

type transfer struct {
	owner, temp, target string
	total, done         int64
	last                time.Time
	root                *os.Root
}

func (s *service) abort(id string) {
	if t := s.parts[id]; t != nil {
		t.root.Remove(t.temp)
		t.root.Close()
		delete(s.parts, id)
	}
}
func emptyPath(root *os.Root, p string) error {
	if _, e := root.Lstat(p); e == nil {
		return fs.ErrExist
	} else if !errors.Is(e, fs.ErrNotExist) {
		return e
	}
	st, e := safeStat(root, filepath.Dir(p))
	if e != nil || !st.IsDir() {
		return fs.ErrInvalid
	}
	return nil
}
func receive(root *os.Root, p string, src io.Reader, max int64) error {
	if e := emptyPath(root, p); e != nil {
		return e
	}
	tmp := filepath.Join(filepath.Dir(p), ".kinoko-"+randomKey())
	f, e := root.OpenFile(tmp, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if e != nil {
		return e
	}
	defer root.Remove(tmp)
	if max > 0 {
		src = io.LimitReader(src, max+1)
	}
	n, e := io.Copy(f, src)
	closeErr := f.Close()
	if e != nil {
		return e
	}
	if closeErr != nil {
		return closeErr
	}
	if max > 0 && n > max {
		return errLarge
	}
	return publish(root, tmp, p)
}
func publish(root *os.Root, from, to string) error {
	if e := emptyPath(root, to); e != nil {
		return e
	}
	// A new file must never overwrite an existing upload with the same name.
	if e := root.Link(from, to); e == nil {
		return nil
	} else if errors.Is(e, fs.ErrExist) {
		return e
	}
	src, e := root.Open(from)
	if e != nil {
		return e
	}
	defer src.Close()
	dst, e := root.OpenFile(to, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if e != nil {
		return e
	}
	_, e = io.Copy(dst, src)
	if e2 := dst.Close(); e == nil {
		e = e2
	}
	if e != nil {
		root.Remove(to)
	}
	return e
}
func (s *service) change(root *os.Root, r *http.Request, w http.ResponseWriter, op, p, key string) error {
	q := r.URL.Query()
	n := q.Get("name")
	max := int64(s.p.Limit) << 20
	if (op == "mkdir" || op == "upload" || op == "begin" || op == "rename" || op == "restore" || op == "purge") && !nameOK(n) {
		return fs.ErrInvalid
	}
	if op == "upload" {
		if max > 0 && r.ContentLength > max {
			return errLarge
		}
		return receive(root, filepath.Join(p, n), r.Body, max)
	}
	s.operations.Lock()
	defer s.operations.Unlock()
	switch op {
	case "begin":
		total, e := strconv.ParseInt(q.Get("size"), 10, 64)
		if e != nil || total <= 0 || len(s.parts) >= 64 {
			return fs.ErrInvalid
		}
		if max > 0 && total > max {
			return errLarge
		}
		target := filepath.Join(p, n)
		if e = emptyPath(root, target); e != nil {
			return e
		}
		h, e := root.OpenRoot(".")
		if e != nil {
			return e
		}
		id := randomKey()
		temp := filepath.Join(p, ".kinoko-"+id)
		f, e := h.OpenFile(temp, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if e != nil {
			h.Close()
			return e
		}
		f.Close()
		s.parts[id] = &transfer{key, temp, target, total, 0, time.Now(), h}
		io.WriteString(w, id)
		return nil
	case "part", "abort":
		id := q.Get("ref")
		t := s.parts[id]
		if t == nil || t.owner != key {
			return fs.ErrInvalid
		}
		if op == "abort" {
			s.abort(id)
			return nil
		}
		off, e1 := strconv.ParseInt(q.Get("offset"), 10, 64)
		size, e2 := strconv.ParseInt(q.Get("bytes"), 10, 64)
		if e1 != nil || e2 != nil || off != t.done || size < 1 || size > 8<<20 || size > t.total-t.done {
			return fs.ErrInvalid
		}
		f, e := t.root.OpenFile(t.temp, os.O_WRONLY|os.O_APPEND, 0600)
		if e != nil {
			return e
		}
		count, e := io.Copy(f, io.LimitReader(r.Body, size+1))
		end := f.Close()
		if count != size || e != nil || end != nil {
			s.abort(id)
			return fs.ErrInvalid
		}
		t.done += count
		t.last = time.Now()
		if t.done == t.total {
			defer s.abort(id)
			return publish(t.root, t.temp, t.target)
		}
		return nil
	case "mkdir":
		dest := filepath.Join(p, n)
		if e := emptyPath(root, dest); e != nil {
			return e
		}
		return root.Mkdir(dest, 0700)
	case "restore", "purge":
		from := filepath.Join(".kinoko-trash", n)
		if _, e := safeStat(root, from); e != nil {
			return e
		}
		if op == "purge" {
			return root.RemoveAll(from)
		}
		if e := emptyPath(root, n); e != nil {
			return e
		}
		return root.Rename(from, n)
	}
	if p == "." {
		return fs.ErrInvalid
	}
	info, e := safeStat(root, p)
	if e != nil {
		return e
	}
	var dest string
	switch op {
	case "rename":
		dest = filepath.Join(filepath.Dir(p), n)
	case "delete":
		if e := root.Mkdir(".kinoko-trash", 0700); e != nil && !errors.Is(e, fs.ErrExist) {
			return e
		}
		dest = filepath.Join(".kinoko-trash", filepath.Base(p))
	case "move", "copy":
		dest = filepath.Join(diskPath(q.Get("to")), filepath.Base(p))
		if op == "copy" {
			if info.IsDir() {
				return fs.ErrInvalid
			}
			file, e := root.Open(p)
			if e != nil {
				return e
			}
			defer file.Close()
			return receive(root, dest, file, 0)
		}
	default:
		return fs.ErrInvalid
	}
	if e := emptyPath(root, dest); e != nil {
		return e
	}
	return root.Rename(p, dest)
}

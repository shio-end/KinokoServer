package desktop

import (
	"archive/zip"
	"bytes"
	"context"
	"image"
	_ "image/gif"
	"image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

var iconName = regexp.MustCompile(`^(ic_launcher|icon|app_icon|ic_launcher_round|launcher_icon|ic_launcher_foreground|ic_app|ic_icon|appicon)\.(png|webp|jpg)$`)
var slots = make(chan struct{}, 3)

func apkImage(f *os.File, size int64) []byte {
	z, e := zip.NewReader(f, size)
	if e != nil || len(z.File) > 40000 {
		return nil
	}
	var best *zip.File
	score := -1
	for _, v := range z.File {
		name := strings.ToLower(v.Name)
		if !strings.HasPrefix(name, "res/") || v.UncompressedSize64 > 4<<20 || !iconName.MatchString(filepath.Base(name)) {
			continue
		}
		n := strings.Count(name, "xhdpi")
		if strings.Contains(name, "mipmap") {
			n += 5
		}
		if !strings.Contains(name, "foreground") {
			n += 10
		}
		if n > score {
			score = n
			best = v
		}
	}
	if best == nil {
		return nil
	}
	rd, e := best.Open()
	if e != nil {
		return nil
	}
	defer rd.Close()
	b, e := io.ReadAll(io.LimitReader(rd, 4<<20))
	if e != nil {
		return nil
	}
	if !strings.HasPrefix(http.DetectContentType(b), "image/") {
		return nil
	}
	return b
}
func cover(w http.ResponseWriter, r *http.Request, root *os.Root, p string) {
	st, e := safeStat(root, p)
	if e != nil || !st.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	f, e := root.Open(p)
	if e != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	select {
	case slots <- struct{}{}:
		defer func() { <-slots }()
	case <-r.Context().Done():
		return
	}
	var buf bytes.Buffer
	switch {
	case strings.EqualFold(filepath.Ext(p), ".apk"):
		buf.Write(apkImage(f, st.Size()))
	case strings.HasPrefix(fileType(p), "video/") && viewable(p):
		// Stream one frame to the browser if ffmpeg is installed. The web UI
		// falls back to the browser's media decoder when a cover is unavailable.
		ctx, cancel := context.WithTimeout(r.Context(), 6*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, "ffmpeg", "-v", "error", "-protocol_whitelist", "pipe", "-threads", "1", "-i", "pipe:0", "-frames:v", "1", "-vf", "scale=420:-2", "-threads", "1", "-f", "image2pipe", "-c:v", "mjpeg", "pipe:1")
		cmd.Stdin = f
		cmd.Stdout = &buf
		if cmd.Run() != nil {
			buf.Reset()
		}
	case strings.HasPrefix(fileType(p), "image/") && viewable(p):
		dim, _, e := image.DecodeConfig(io.LimitReader(f, 2<<20))
		if e != nil || dim.Width <= 0 || dim.Height <= 0 || dim.Height > 24000000/dim.Width {
			if st.Size() <= 12<<20 {
				stream(w, r, root, p, false)
				return
			}
			break
		}
		f.Seek(0, io.SeekStart)
		im, _, e := image.Decode(io.LimitReader(f, 40<<20))
		if e != nil {
			break
		}
		dx, dy := im.Bounds().Dx(), im.Bounds().Dy()
		scale := max(1, (max(dx, dy)+479)/480)
		thumb := image.NewRGBA(image.Rect(0, 0, max(1, dx/scale), max(1, dy/scale)))
		for y := 0; y < thumb.Bounds().Dy(); y++ {
			for x := 0; x < thumb.Bounds().Dx(); x++ {
				thumb.Set(x, y, im.At(im.Bounds().Min.X+x*scale, im.Bounds().Min.Y+y*scale))
			}
		}
		jpeg.Encode(&buf, thumb, &jpeg.Options{Quality: 85})
	}
	if buf.Len() == 0 {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", http.DetectContentType(buf.Bytes()))
	w.Header().Set("Cache-Control", "private, max-age=120")
	w.Write(buf.Bytes())
}

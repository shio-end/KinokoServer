package desktop

import (
	"os"
	"syscall"
)

func lockConfig(p string) (*os.File, error) {
	f, e := os.OpenFile(p, os.O_CREATE|os.O_RDWR, 0600)
	if e != nil {
		return nil, e
	}
	if e = syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); e != nil {
		f.Close()
		return nil, e
	}
	return f, nil
}
func diskUsage(p string) string {
	var s syscall.Statfs_t
	if syscall.Statfs(p, &s) != nil {
		return "0,0"
	}
	return bytesText(s.Bavail*uint64(s.Bsize), s.Blocks*uint64(s.Bsize))
}
func drives() []string { return []string{"/"} }

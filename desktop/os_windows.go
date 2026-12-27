package desktop

import (
	"os"
	"syscall"
	"unsafe"
)

func lockConfig(p string) (*os.File, error) {
	name, e := syscall.UTF16PtrFromString(p)
	if e != nil {
		return nil, e
	}
	h, e := syscall.CreateFile(name, syscall.GENERIC_READ|syscall.GENERIC_WRITE, 0, nil, syscall.OPEN_ALWAYS, syscall.FILE_ATTRIBUTE_NORMAL, 0)
	if e != nil {
		return nil, e
	}
	return os.NewFile(uintptr(h), p), nil
}

var kernel = syscall.NewLazyDLL("kernel32.dll")

func diskUsage(p string) string {
	name, e := syscall.UTF16PtrFromString(p)
	if e != nil {
		return "0,0"
	}
	var free, total uint64
	kernel.NewProc("GetDiskFreeSpaceExW").Call(uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(&free)), uintptr(unsafe.Pointer(&total)), 0)
	return bytesText(free, total)
}
func drives() []string {
	mask, _, _ := kernel.NewProc("GetLogicalDrives").Call()
	var names []string
	for i := 0; i < 26; i++ {
		if mask&(1<<i) != 0 {
			names = append(names, string(rune('A'+i))+":\\")
		}
	}
	return names
}

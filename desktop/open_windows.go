package main

import (
	"syscall"
	"unsafe"
)

func ptr(s string) *uint16 { p, _ := syscall.UTF16PtrFromString(s); return p }
func launch(url string) {
	shell := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
	result, _, _ := shell.Call(0, uintptr(unsafe.Pointer(ptr("open"))), uintptr(unsafe.Pointer(ptr(url))), 0, 0, 1)
	if result <= 32 {
		alert("Abre tu navegador e ingresa en " + home)
	}
}
func alert(message string) {
	box := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW")
	box.Call(0, uintptr(unsafe.Pointer(ptr(message))), uintptr(unsafe.Pointer(ptr("Nexora TV"))), 0x40)
}

package main

import (
	"io/fs"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
)

func TestDesktop(t *testing.T) {
	files, _ := fs.Sub(content, "site")
	quit := make(chan struct{}, 1)
	var last atomic.Int64
	h := routes(files, &last, quit)
	for _, c := range []struct {
		method, url, from string
		status            int
	}{
		{"GET", home, "", 200}, {"GET", origin + "/", "", 200}, {"GET", origin + "/manual.html", "", 200},
		{"GET", origin + "/listas.html", "", 200}, {"GET", origin + "/desktop.js", "", 200},
		{"GET", origin + "/session", "", 204}, {"GET", origin + "/../main.go", "", 404},
		{"GET", origin + "/descargar-listas.html", "", 404}, {"GET", "http://otro.example/inicio.html", "", 403},
		{"GET", origin + "/quit", "", 403}, {"POST", origin + "/quit", origin, 403},
		{"POST", origin + "/quit", "https://otro.example", 403},
	} {
		r := httptest.NewRequest(c.method, c.url, nil)
		r.Header.Set("Origin", c.from)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != c.status {
			t.Errorf("%s %s: %d", c.method, c.url, w.Code)
		}
	}
	if len(quit) != 0 || last.Load() == 0 {
		t.Fatal("Sesión incorrecta")
	}
	r := httptest.NewRequest(http.MethodPost, origin+"/quit", nil)
	r.Header.Set("Origin", origin)
	r.Header.Set("X-Nexora", "close")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 204 || len(quit) != 1 {
		t.Error("Cierre fallido")
	}
}

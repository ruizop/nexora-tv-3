// Nexora TV abre la interfaz integrada en el navegador del equipo.
package main

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"path"
	"strings"
	"sync/atomic"
	"time"
)

//go:embed site/*
var content embed.FS

const address = "127.0.0.1:38726"
const origin = "http://" + address
const home = origin + "/inicio.html"
const identity = "nexora-tv-desktop-v1"

var types = map[string]string{
	".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8", ".json": "application/json",
	".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml",
	".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
}

func routes(files fs.FS, last *atomic.Int64, quit chan<- struct{}) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != address || (r.Header.Get("Origin") != "" && r.Header.Get("Origin") != origin) {
			http.Error(w, "Acceso local únicamente", 403)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
		w.Header().Set("Referrer-Policy", "no-referrer")
		switch r.URL.Path {
		case "/session":
			if r.Method != "GET" {
				http.Error(w, "Método no permitido", 405)
				return
			}
			w.Header().Set("X-Nexora", identity)
			last.Store(time.Now().Unix())
			w.WriteHeader(204)
			return
		case "/quit":
			if r.Method != "POST" || r.Header.Get("Origin") != origin || r.Header.Get("X-Nexora") != "close" {
				http.Error(w, "Petición no válida", 403)
				return
			}
			w.WriteHeader(204)
			select {
			case quit <- struct{}{}:
			default:
			}
			return
		}
		if r.Method != "GET" && r.Method != "HEAD" {
			http.Error(w, "Método no permitido", 405)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, "/")
		if name == "" {
			name = "index.html"
		}
		mime := types[path.Ext(name)]
		if mime == "" || strings.ContainsAny(name, "/\\") {
			http.NotFound(w, r)
			return
		}
		data, err := fs.ReadFile(files, name)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		last.Store(time.Now().Unix())
		w.Header().Set("Content-Type", mime)
		w.Header().Set("Content-Length", fmt.Sprint(len(data)))
		if r.Method != "HEAD" {
			w.Write(data)
		}
	})
}

func isRunning() bool {
	c := http.Client{Timeout: 2 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	r, err := c.Get(origin + "/session")
	if err != nil {
		return false
	}
	defer r.Body.Close()
	return r.StatusCode == 204 && r.Header.Get("X-Nexora") == identity
}
func main() {
	l, err := net.Listen("tcp4", address)
	if err != nil {
		if isRunning() {
			launch(home)
		} else {
			alert("El puerto local 38726 está ocupado. Cierra la otra aplicación y vuelve a abrir Nexora TV.")
		}
		return
	}
	files, err := fs.Sub(content, "site")
	if err != nil {
		alert("No se pudo leer la aplicación.")
		return
	}
	var last atomic.Int64
	last.Store(time.Now().Unix())
	quit := make(chan struct{}, 1)
	srv := &http.Server{Handler: routes(files, &last, quit), ReadHeaderTimeout: 4 * time.Second, IdleTimeout: 60 * time.Second, WriteTimeout: 15 * time.Second}
	go func() {
		if e := srv.Serve(l); e != nil && e != http.ErrServerClosed {
			select {
			case quit <- struct{}{}:
			default:
			}
		}
	}()
	launch(home)
	// Los navegadores pueden limitar los temporizadores de pestañas en segundo plano.
	tick := time.NewTicker(15 * time.Second)
	defer tick.Stop()
	for {
		select {
		case <-quit:
		case <-tick.C:
			if time.Now().Unix()-last.Load() < 300 {
				continue
			}
		}
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		srv.Shutdown(ctx)
		cancel()
		return
	}
}

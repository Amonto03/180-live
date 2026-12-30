// The YouTube test helper accepts one local Studio only. No stream credentials
// in flags, settings, HTTP URLs, error messages or process logs.
package main

import (
	"context"
	"encoding/binary"
	"fmt"
	"net"
	"net/http"
	"regexp"
	"sync/atomic"
	"time"

	"github.com/gorilla/websocket"
)

const (
	address = "127.0.0.1:18182"
	origin  = "https://present.thedominicmontoya.com"
	limit   = 5 * time.Minute
)

var keyPattern = regexp.MustCompile(`^[a-zA-Z0-9_-]{12,128}$`)

type packet struct {
	kind byte
	pts  time.Duration
	data []byte
}
type publisher func(context.Context, string, <-chan packet, func()) error

func bridge(send publisher) http.Handler {
	var busy atomic.Bool
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != address || r.URL.RequestURI() != "/test" || r.Method != "GET" || r.Header.Get("Origin") != origin {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		if !busy.CompareAndSwap(false, true) {
			w.WriteHeader(http.StatusConflict)
			return
		}
		defer busy.Store(false)
		up := websocket.Upgrader{HandshakeTimeout: 3 * time.Second, CheckOrigin: func(r *http.Request) bool { return r.Header.Get("Origin") == origin }}
		conn, err := up.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		conn.SetReadLimit(128)
		conn.SetReadDeadline(time.Now().Add(12 * time.Second))
		typ, key, err := conn.ReadMessage()
		if err != nil || typ != websocket.TextMessage || !keyPattern.Match(key) {
			return
		}

		// Keep the server-side cutoff independent of the tab and its timers.
		ctx, cancel := context.WithTimeout(r.Context(), limit)
		defer cancel()
		stopClose := context.AfterFunc(ctx, func() { conn.Close() })
		defer stopClose()
		frames := make(chan packet, 360)
		done := make(chan struct{})
		go func() {
			defer close(done)
			defer cancel()
			// Never print provider or transport errors. Some may include credentials.
			_ = send(ctx, string(key), frames, func() {
				conn.SetWriteDeadline(time.Now().Add(time.Second))
				if conn.WriteMessage(websocket.TextMessage, []byte("sending")) != nil {
					cancel()
				}
			})
		}()
		defer func() { cancel(); <-done }()
		conn.SetReadLimit(2 << 20)
		started := time.Now()
		last := [3]time.Time{started, started, started}
		var pts [3]time.Duration
		for {
			conn.SetReadDeadline(time.Now().Add(5 * time.Second))
			typ, b, err := conn.ReadMessage()
			if err != nil || typ != websocket.BinaryMessage || len(b) < 6 || b[0] < 1 || b[0] > 2 {
				return
			}
			kind := b[0]
			t := time.Duration(binary.BigEndian.Uint32(b[1:5])) * time.Microsecond
			now := time.Now()
			if t < pts[kind] || t > now.Sub(started)+5*time.Second || now.Sub(last[1]) > 5*time.Second || now.Sub(last[2]) > 5*time.Second {
				return
			}
			last[kind], pts[kind] = now, t
			select {
			case frames <- packet{kind: kind, pts: t, data: b[5:]}:
			case <-ctx.Done():
				return
			default:
				return // don't build up delayed audio/video on a stalled uplink
			}
		}
	})
}
func main() {
	l, err := net.Listen("tcp4", address)
	if err != nil {
		fmt.Println("Cannot open the YouTube helper. Check for another running copy.")
		return
	}
	fmt.Println("180 Live YouTube test ready. Leave this window open.")
	fmt.Println("In Chrome on this Mac, open " + origin + " and choose YouTube test.")
	fmt.Println("Use a Private stream with Auto-start off. Stop in Studio or press Control-C here.")
	s := http.Server{Handler: bridge(publish), ReadHeaderTimeout: 4 * time.Second, MaxHeaderBytes: 16384}
	if s.Serve(l) != nil {
		fmt.Println("YouTube test helper stopped.")
	}
}

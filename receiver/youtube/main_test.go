package main

import (
	"context"
	"encoding/binary"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// Only this test build can redirect an encoder to a local RTMP listener.
func TestLoopbackBridge(t *testing.T) {
	host := os.Getenv("ONE80_TEST_SINK")
	if host == "" {
		t.Skip("no local sink")
	}
	ip, _, err := net.SplitHostPort(host)
	if err != nil || ip != "127.0.0.1" {
		t.Fatal("loopback only")
	}
	l, err := net.Listen("tcp4", address)
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	t.Log("Test bridge ready")
	server := http.Server{Handler: bridge(func(ctx context.Context, _ string, packets <-chan packet, ready func()) error {
		err := publishTo(ctx, &url.URL{Scheme: "rtmp", Host: host, Path: "/live2", Fragment: "synthetic"}, packets, ready)
		t.Log("local sink finished", err)
		return err
	})}
	defer server.Close()
	_ = server.Serve(l)
}

func TestBridge(t *testing.T) {
	started, stopped := make(chan struct{}), make(chan struct{})
	s := httptest.NewServer(bridge(func(ctx context.Context, key string, packets <-chan packet, ready func()) error {
		defer close(stopped)
		if key != "synthetic-00000" {
			t.Error("unexpected credential")
		}
		close(started)
		select {
		case p := <-packets:
			if p.kind != 1 || p.pts != 42000*time.Microsecond || len(p.data) != 1 {
				t.Error("bad packet")
			}
			ready()
		case <-ctx.Done():
			return ctx.Err()
		}
		<-ctx.Done()
		return nil
	}))
	defer s.Close()
	connect := func(site, host, path string) (*websocket.Conn, *http.Response, error) {
		return websocket.DefaultDialer.Dial("ws"+s.URL[4:]+path, http.Header{"Origin": {site}, "Host": {host}})
	}
	for _, v := range [][3]string{{"null", address, "/test"}, {origin, "test.invalid", "/test"}, {origin, address, "/test?bad"}, {origin + "x", address, "/test"}} {
		if _, r, err := connect(v[0], v[1], v[2]); err == nil || r == nil || r.StatusCode != 403 {
			t.Fatal("unexpected upgrade")
		}
	}
	c, _, err := connect(origin, address, "/test")
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	c.SetReadDeadline(time.Now().Add(3 * time.Second))
	c.WriteMessage(websocket.TextMessage, []byte("synthetic-00000"))
	select {
	case <-started:
	case <-time.After(time.Second):
		t.Fatal("no publisher")
	}
	if _, r, err := connect(origin, address, "/test"); err == nil || r == nil || r.StatusCode != 409 {
		t.Fatal("second publisher")
	}
	frame := []byte{1, 0, 0, 0, 0, 99}
	binary.BigEndian.PutUint32(frame[1:], 42000)
	c.WriteMessage(websocket.BinaryMessage, frame)
	if _, b, err := c.ReadMessage(); err != nil || string(b) != "sending" {
		t.Fatal("missing receipt")
	}
	c.Close()
	select {
	case <-stopped:
	case <-time.After(time.Second):
		t.Fatal("publisher remained active")
	}
}

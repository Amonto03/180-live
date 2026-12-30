package main

import (
	"bytes"
	"errors"
	"io"
	"net"
	"testing"
	"time"

	"github.com/bluenviron/gortmplib/pkg/amf0"
	"github.com/bluenviron/gortmplib/pkg/bytecounter"
	"github.com/bluenviron/gortmplib/pkg/handshake"
	"github.com/bluenviron/gortmplib/pkg/message"
)

func TestPublisherNegotiation(t *testing.T) {
	t.Run("strict encoder", func(t *testing.T) { testStrictPublisher(t, true) })
	t.Run("wrong publish key", func(t *testing.T) { testStrictPublisher(t, false) })
}

func testStrictPublisher(t *testing.T, valid bool) {
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	r := &receiver{key: token()}
	go func() {
		if c, err := ln.Accept(); err == nil {
			r.publisher(c)
		}
	}()
	c, err := net.DialTimeout("tcp4", ln.Addr().String(), 2*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	if err := c.SetDeadline(time.Now().Add(3 * time.Second)); err != nil {
		t.Fatal(err)
	}
	wire := &startupConn{Conn: c}
	bc := bytecounter.NewReadWriter(wire)
	if _, _, err := handshake.DoClient(bc, false, false); err != nil {
		t.Fatal(err)
	}
	rw := message.NewReadWriter(bc, bc, false)
	key := r.key
	if !valid {
		key = token()
	}
	defer func() {
		for _, secret := range []string{r.key, key, "fixture-device-id"} {
			if bytes.Contains(wire.response.Bytes(), []byte(secret)) {
				t.Error("server reflected a stream key or device identifier")
			}
		}
	}()

	// Skip transport settings and the connection-level StreamBegin(0).
	next := func() message.Message {
		t.Helper()
		for {
			m, err := rw.Read()
			if err != nil {
				if !valid && errors.Is(err, io.EOF) {
					return nil
				}
				t.Fatal(err)
			}
			switch v := m.(type) {
			case *message.CommandAMF0:
				if v.Name != "onBWDone" || v.CommandID != 0 {
					return v
				}
			case *message.UserControlStreamBegin:
				if v.StreamID != 0 {
					return v
				}
			}
		}
	}
	status := func(name string, id int, stream uint32) {
		t.Helper()
		cmd, ok := next().(*message.CommandAMF0)
		if !ok || cmd.Name != name || cmd.MessageStreamID != stream || cmd.CommandID != id || len(cmd.Arguments) < 2 {
			t.Fatalf("expected %s on stream %#x with transaction %d", name, stream, id)
		}
		info, _ := cmd.Arguments[1].(amf0.Object)
		if code, _ := info.GetString("code"); code != "NetStream.Publish.Start" {
			t.Fatalf("missing Publish.Start on %s", name)
		}
	}
	// Do not pipeline these requests. Each reply unlocks the next encoder step.
	for _, step := range []struct {
		name string
		id   int
		args amf0.Data
	}{
		{"connect", 7, amf0.Data{amf0.Object{
			{Key: "app", Value: "live"}, {Key: "tcUrl", Value: "rtmp://" + ln.Addr().String() + "/live"},
			{Key: "flashVer", Value: "fixture-device-id"}, {Key: "objectEncoding", Value: float64(0)},
		}}},
		{"releaseStream", 8, amf0.Data{nil, r.key}},
		{"FCPublish", 9, amf0.Data{nil, r.key}},
		{"createStream", 10, amf0.Data{nil}},
	} {
		if err := rw.Write(&message.CommandAMF0{ChunkStreamID: 3, Name: step.name, CommandID: step.id, Arguments: step.args}); err != nil {
			t.Fatal(err)
		}
		reply, ok := next().(*message.CommandAMF0)
		if !ok || reply.Name != "_result" || reply.CommandID != step.id || reply.MessageStreamID != 0 {
			t.Fatalf("expected _result for %s transaction %d", step.name, step.id)
		}
		if step.name == "FCPublish" {
			status("onFCPublish", 9, 0)
		}
		if step.name == "createStream" && (len(reply.Arguments) < 2 || reply.Arguments[1] != float64(1)) {
			t.Fatal("createStream did not return stream 1")
		}
	}

	const stream = 0x1000000 // gortmplib representation of message stream 1
	if err := rw.Write(&message.CommandAMF0{ChunkStreamID: 4, MessageStreamID: stream, Name: "publish", CommandID: 0, Arguments: amf0.Data{nil, key, "live"}}); err != nil {
		t.Fatal(err)
	}
	first := next()
	if !valid {
		if first != nil {
			t.Fatal("expected disconnect on wrong publish key")
		}
		r.mu.Lock()
		defer r.mu.Unlock()
		if r.live != nil {
			t.Fatal("wrong publish key reserved the live feed")
		}
		return
	}
	if begin, ok := first.(*message.UserControlStreamBegin); !ok || begin.StreamID != 1 {
		t.Fatal("expected StreamBegin(1) before publish acknowledgements")
	}
	status("onStatus", 0, stream)
}

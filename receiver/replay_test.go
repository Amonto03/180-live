package main

import (
	"context"
	"net/http/httptest"
	"testing"
	"testing/synctest"
	"time"

	"github.com/bluenviron/mediacommon/v2/pkg/formats/fmp4"
)

func TestReplayBounds(t *testing.T) {
	for _, limit := range []string{"media age", "wall age", "packets", "bytes"} {
		t.Run(limit, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				f := &feed{}
				r := &receiver{live: f}
				r.push(packet{video: true})
				if f.latest != nil {
					t.Fatal("cached interframe without a keyframe")
				}
				r.push(packet{video: true, key: true, data: []byte{1}})
				switch limit {
				case "media age":
					r.push(packet{video: true, dts: 5*time.Second + 1})
				case "wall age":
					time.Sleep(5 * time.Second)
					synctest.Wait() // even a stalled feed releases the GOP
				case "packets":
					for i := 0; i < 600; i++ {
						r.push(packet{})
					}
				case "bytes":
					r.push(packet{data: make([]byte, 8<<20)})
				}
				if f.latest != nil {
					t.Fatal("retained expired or oversized GOP")
				}
				r.push(packet{video: true})
				v := f.subscribe(time.Now())
				if len(v.startup) != 0 {
					t.Fatal("replayed stale frames")
				}
				r.push(packet{video: true, key: true, data: []byte{2}})
				if p, ok := v.next(t.Context()); !ok || !p.key || p.data[0] != 2 {
					t.Fatal("missed new keyframe")
				}
				f.disconnect()
				if f.latest != nil || f.viewer != nil {
					t.Fatal("disconnect retained cache or viewer")
				}
			})
		})
	}
}

func TestReplayPreservesQueueLimit(t *testing.T) {
	f := &feed{}
	r := &receiver{live: f}
	r.push(packet{video: true, key: true})
	for i := 0; i < 125; i++ {
		r.push(packet{video: true})
	}
	v := f.subscribe(time.Now())
	if len(v.startup) != 126 || len(v.queue) != 0 || cap(v.queue) != 100 {
		t.Fatal("replay consumed live queue capacity")
	}
	for i := 0; i < 100; i++ {
		r.push(packet{video: true})
	}
	select {
	case <-v.done:
		t.Fatal("viewer stopped too early")
	default:
	}
	r.push(packet{video: true})
	if _, ok := v.next(t.Context()); ok {
		t.Fatal("stalled viewer still served")
	}
	f.disconnect()
}

// Publish the next samples as soon as /stream flushes the initialization
// segment. This deterministically exercises the replay-to-live boundary.
type replayResponse struct {
	*httptest.ResponseRecorder
	afterFlush func()
}

func (w *replayResponse) Flush() { w.ResponseRecorder.Flush(); w.afterFlush() }

func TestReplayStreamHandoff(t *testing.T) {
	f := &feed{init: []byte("init"), mime: "video/mp4", rate: 48000}
	r := &receiver{ip: "127.0.0.1", live: f}
	defer f.disconnect()
	send := func(id byte, video, key bool, ms int) {
		ts := time.Duration(ms) * time.Millisecond
		r.push(packet{video: video, key: key, dts: ts, pts: ts, data: []byte{id}})
	}
	send(0, true, true, 0) // superseded GOP
	send(1, true, true, 100)
	send(2, false, false, 110)
	send(3, true, false, 180)
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Second)
	defer cancel()
	req := httptest.NewRequest("GET", "http://"+local+"/stream", nil).WithContext(ctx)
	req.Header.Set("Origin", studio)
	w := &replayResponse{ResponseRecorder: httptest.NewRecorder()}
	flushes := 0
	w.afterFlush = func() {
		flushes++
		if flushes == 1 {
			other := httptest.NewRecorder()
			r.desktop(other, req)
			if other.Code != 409 {
				t.Fatal("allowed duplicate viewer")
			}
			send(4, false, false, 195)
			send(5, true, false, 240)
			send(6, true, true, 300) // new GOP must not mutate the snapshot
		} else {
			cancel()
		}
	}
	r.desktop(w, req)
	if flushes != 2 || f.viewer != nil {
		t.Fatal("missing first fragment or viewer cleanup")
	}
	var parts fmp4.Parts
	if err := parts.Unmarshal(w.Body.Bytes()[len(f.init):]); err != nil {
		t.Fatal(err)
	}
	if len(parts) != 1 || len(parts[0].Tracks) != 2 {
		t.Fatal("expected a single A/V fragment")
	}
	for i, want := range [][]byte{{1, 3, 5}, {2, 4}} {
		samples := parts[0].Tracks[i].Samples
		if len(samples) != len(want) {
			t.Fatal("gap or duplicate in replay")
		}
		for j, id := range want {
			if len(samples[j].Payload) != 1 || samples[j].Payload[0] != id {
				t.Fatal("wrong sample order")
			}
		}
	}
	v := f.subscribe(time.Now())
	if len(v.startup) != 1 || v.startup[0].data[0] != 6 {
		t.Fatal("old GOP replayed to new viewer")
	}
	f.disconnect()
	if _, ok := v.next(t.Context()); ok {
		t.Fatal("sent cached media after disconnect")
	}
}

package main

import (
	"context"
	"time"
)

const (
	maxGroupAge     = 5 * time.Second
	maxGroupBytes   = 8 << 20
	maxGroupPackets = 600
)

// Immutable media payloads are shared by the cache and the viewer. A new
// keyframe starts a new slice so it cannot overwrite a snapshot in use.
type group struct {
	start   time.Time
	packets []packet
	bytes   int
	expiry  *time.Timer
}

type viewer struct {
	startup []packet
	queue   chan packet
	done    chan struct{}
}

// All feed operations run under receiver.mu, including the handoff between
// the last buffered packet and the first packet delivered on the live queue.
func (f *feed) dropGroup() {
	if f.latest != nil {
		f.latest.expiry.Stop()
		f.latest = nil
	}
}

func (r *receiver) push(p packet) {
	r.mu.Lock()
	defer r.mu.Unlock()
	f := r.live
	if f == nil {
		return
	}
	now := time.Now()
	if p.video && p.key {
		f.dropGroup()
		g := &group{start: now}
		f.latest = g
		// A stalled phone might send no further packets to trigger expiry.
		g.expiry = time.AfterFunc(maxGroupAge, func() {
			r.mu.Lock()
			defer r.mu.Unlock()
			if f.latest == g {
				f.latest = nil
			}
		})
	}
	if g := f.latest; g != nil {
		// Discard the entire group on overflow. Trimming its beginning would
		// leave a viewer with undecodable interframes until the next keyframe.
		if now.Sub(g.start) >= maxGroupAge || len(g.packets) >= maxGroupPackets ||
			len(p.data) > maxGroupBytes-g.bytes ||
			(len(g.packets) > 0 && p.dts-g.packets[0].dts > maxGroupAge) {
			f.dropGroup()
		} else if len(g.packets) == 0 || p.dts >= g.packets[0].dts {
			g.packets = append(g.packets, p)
			g.bytes += len(p.data)
		}
	}
	if v := f.viewer; v != nil {
		select {
		case <-v.done:
			return
		default:
		}
		select {
		case v.queue <- p:
		default:
			close(v.done)
		}
	}
}

func (f *feed) subscribe(now time.Time) *viewer {
	if f.viewer != nil {
		return nil
	}
	v := &viewer{queue: make(chan packet, 100), done: make(chan struct{})}
	if g := f.latest; g != nil {
		if now.Sub(g.start) >= maxGroupAge {
			f.dropGroup()
		} else {
			v.startup = g.packets
		}
	}
	f.viewer = v
	return v
}

func (f *feed) disconnect() {
	f.dropGroup()
	if v := f.viewer; v != nil {
		select {
		case <-v.done:
		default:
			close(v.done)
		}
		f.viewer = nil
	}
}

// A slow or disconnected viewer stops even if it still has replay data.
func (v *viewer) next(ctx context.Context) (packet, bool) {
	select {
	case <-ctx.Done():
		return packet{}, false
	case <-v.done:
		return packet{}, false
	default:
	}
	if len(v.startup) > 0 {
		p := v.startup[0]
		v.startup = v.startup[1:]
		if len(v.startup) == 0 {
			v.startup = nil
		}
		return p, true
	}
	select {
	case <-ctx.Done():
		return packet{}, false
	case <-v.done:
		return packet{}, false
	case p := <-v.queue:
		return p, true
	}
}

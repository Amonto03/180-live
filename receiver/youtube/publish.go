package main

import (
	"bytes"
	"context"
	"crypto/tls"
	"errors"
	"net/url"
	"strings"
	"time"

	rtmp "github.com/bluenviron/gortmplib"
	"github.com/bluenviron/gortmplib/pkg/codecs"
	"github.com/bluenviron/mediacommon/v2/pkg/codecs/h264"
	"github.com/bluenviron/mediacommon/v2/pkg/codecs/mpeg4audio"
)

// Only the RTMP publish command receives the key. Never return a transport
// error: remote status messages and URL errors can contain the credential.
func publish(ctx context.Context, key string, packets <-chan packet, ready func()) error {
	if strings.TrimSpace(key) == "" {
		return errors.New("missing stream key")
	}
	return publishTo(ctx, &url.URL{Scheme: "rtmps", Host: "a.rtmps.youtube.com:443", Path: "/live2", Fragment: key}, packets, ready)
}

// The endpoint is fixed by publish. Tests can supply a local RTMP sink.
func publishTo(ctx context.Context, target *url.URL, packets <-chan packet, ready func()) error {
	first, params, au, err := firstPicture(ctx, packets)
	if err != nil {
		return err
	}

	client := &rtmp.Client{URL: target, Publish: true, TLSConfig: &tls.Config{MinVersion: tls.VersionTLS12}}
	dialCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	err = client.Initialize(dialCtx)
	cancel()
	if err != nil {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		return errors.New("could not connect to YouTube or start publishing")
	}
	conn := client.NetConn()
	defer client.Close()
	// Interrupt an in-flight write even if the source stops producing packets.
	stop := context.AfterFunc(ctx, func() { conn.SetDeadline(time.Now()) })
	defer stop()
	deadline := func() error {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if conn.SetWriteDeadline(time.Now().Add(5*time.Second)) != nil {
			return errors.New("publisher disconnected")
		}
		return ctx.Err()
	}
	video := &rtmp.Track{Codec: params}
	audio := &rtmp.Track{Codec: &codecs.MPEG4Audio{Config: &mpeg4audio.AudioSpecificConfig{
		Type: mpeg4audio.ObjectTypeAACLC, SampleRate: 48000, ChannelConfig: 2,
	}}}
	writer := &rtmp.Writer{Conn: client, Tracks: []*rtmp.Track{video, audio}}
	if err := deadline(); err != nil {
		return err
	}
	if writer.Initialize() != nil {
		return errors.New("could not send video and audio settings")
	}
	lost := make(chan struct{})
	go func() { writer.Wait(); close(lost) }()
	if err := deadline(); err != nil {
		return err
	}
	if writer.WriteH264(video, 0, 0, au) != nil {
		return errors.New("could not send first picture")
	}
	if ctx.Err() != nil {
		return ctx.Err()
	}
	ready()

	// WebCodecs uses realtime AVC (no reordered frames), so DTS equals PTS.
	// Both tracks share the first IDR's origin. Drop late pre-roll AAC too.
	lastVideo, lastAudio := time.Duration(0), time.Duration(-1)
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-lost:
			return errors.New("YouTube connection closed")
		case p, ok := <-packets:
			if !ok {
				return nil
			}
			if p.pts < first.pts {
				continue
			}
			ts := p.pts - first.pts
			if err := deadline(); err != nil {
				return err
			}
			switch p.kind {
			case 1:
				if ts <= lastVideo {
					continue
				}
				var frame h264.AnnexB
				if frame.Unmarshal(p.data) != nil {
					return errors.New("invalid H.264 frame")
				}
				if writer.WriteH264(video, ts, ts, frame) != nil {
					return errors.New("video transmission failed")
				}
				lastVideo = ts
			case 2:
				if ts <= lastAudio {
					continue
				}
				if len(p.data) == 0 || (len(p.data) >= 2 && p.data[0] == 0xff && p.data[1]&0xf6 == 0xf0) {
					return errors.New("expected raw AAC audio")
				}
				if writer.WriteMPEG4Audio(audio, ts, p.data) != nil {
					return errors.New("audio transmission failed")
				}
				lastAudio = ts
			default:
				return errors.New("unknown media type")
			}
		}
	}
}

func firstPicture(ctx context.Context, packets <-chan packet) (packet, *codecs.H264, h264.AnnexB, error) {
	timer := time.NewTimer(10 * time.Second)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return packet{}, nil, nil, ctx.Err()
		case <-timer.C:
			return packet{}, nil, nil, errors.New("timed out waiting for a keyframe")
		case p, ok := <-packets:
			if !ok {
				return packet{}, nil, nil, errors.New("no keyframe received")
			}
			if p.kind != 1 {
				continue
			}
			var au h264.AnnexB
			if au.Unmarshal(p.data) != nil {
				return packet{}, nil, nil, errors.New("expected Annex B video")
			}
			var c codecs.H264
			var idr bool
			for _, n := range au {
				switch h264.NALUType(n[0] & 31) {
				case h264.NALUTypeSPS:
					c.SPS = bytes.Clone(n)
				case h264.NALUTypePPS:
					c.PPS = bytes.Clone(n)
				case h264.NALUTypeIDR:
					idr = true
				}
			}
			if !idr {
				continue
			}
			var sps h264.SPS
			if len(c.PPS) < 2 || len(c.PPS) > 65535 || len(c.SPS) > 65535 || sps.Unmarshal(c.SPS) != nil {
				return packet{}, nil, nil, errors.New("keyframe missing valid H.264 configuration")
			}
			return p, &c, au, nil
		}
	}
}

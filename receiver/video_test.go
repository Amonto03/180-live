package main

import (
	"bytes"
	"encoding/hex"
	"testing"
	"time"

	rtmp "github.com/bluenviron/gortmplib"
	"github.com/bluenviron/gortmplib/pkg/codecs"
	"github.com/bluenviron/mediacommon/v2/pkg/formats/fmp4"
	"github.com/bluenviron/mediacommon/v2/pkg/formats/fmp4/seekablebuffer"
)

func TestReceiverVideoFormat(t *testing.T) {
	// FFmpeg libx264 and libx265 parameter sets for 720p30 black frames.
	decode := func(s string) []byte {
		b, err := hex.DecodeString(s)
		if err != nil {
			t.Fatal(err)
		}
		return b
	}
	avc := &codecs.H264{SPS: decode("6764001facd9405005bb0110000003001000000303c0f1831960"), PPS: decode("68ebe3cb22c0")}
	hevc := &codecs.H265{VPS: decode("40010c01ffff01600000030090000003000003005d959809"), SPS: decode("42010101600000030090000003000003005da00280802d165959a4932bc05a020000030002000003003c10"), PPS: decode("4401c172b42240")}
	for want, c := range map[string]codecs.Codec{"avc1.64001f": avc, "hvc1.1.6.L93.90": hevc} {
		codec, got, err := videoFormat(&rtmp.Track{Codec: c})
		if err != nil || got != want {
			t.Fatalf("want %s, got %s (%v)", want, got, err)
		}
		init := fmp4.Init{Tracks: []*fmp4.InitTrack{{ID: 1, TimeScale: 1000, Codec: codec}}}
		var buf seekablebuffer.Buffer
		if err := init.Marshal(&buf); err != nil {
			t.Fatal(err)
		}
		if !bytes.Contains(buf.Bytes(), []byte(want[:4])) {
			t.Fatalf("sample entry does not match %s", want)
		}
	}
	avc.SPS = avc.SPS[:3]
	hevc.VPS = nil
	for _, track := range []*rtmp.Track{nil, {Codec: avc}, {Codec: hevc}, {}} {
		if _, _, err := videoFormat(track); err == nil {
			t.Error("accepted incomplete track")
		}
	}
}

func TestReceiverVideoPacket(t *testing.T) {
	for _, hevc := range []bool{false, true} {
		params, sei, key, inter := []byte{0x67, 1}, []byte{6, 0x80}, []byte{0x65, 1, 2}, []byte{0x41, 1, 2}
		if hevc {
			params, sei, key, inter = []byte{0x42, 1}, []byte{0x4e, 1}, []byte{0x26, 1, 2}, []byte{2, 1, 2}
		}
		for _, au := range [][][]byte{nil, {{}}, {params}, {sei}, {params, sei}} {
			if _, ok := videoPacket(hevc, 0, 0, au); ok {
				t.Error("accepted non-picture packet")
			}
		}
		p, ok := videoPacket(hevc, time.Second, 50*time.Millisecond, [][]byte{params, key})
		if !ok || !p.video || !p.key || p.pts != time.Second || p.dts != 50*time.Millisecond || !bytes.Equal(p.data, append([]byte{0, 0, 0, 3}, key...)) {
			t.Fatalf("bad sync packet: %+v", p)
		}
		if p, ok = videoPacket(hevc, 0, 0, [][]byte{inter}); !ok || p.key {
			t.Error("bad inter packet")
		}
	}
}

package main

import (
	"errors"
	rtmp "github.com/bluenviron/gortmplib"
	"github.com/bluenviron/gortmplib/pkg/message"
	"github.com/bluenviron/mediacommon/v2/pkg/codecs/mpeg4audio"
	"io"
	"os"
	"strings"
	"testing"
	"time"
)

type cameraTest struct {
	rtmp.Conn
	events []message.Message
}

func (c *cameraTest) Read() (message.Message, error) {
	if len(c.events) == 0 {
		return nil, io.EOF
	}
	m := c.events[0]
	c.events = c.events[1:]
	return m, nil
}
func TestPhoneClock(t *testing.T) {
	v := &message.Video{PacketType: message.VideoPacketTypeAU, DTS: time.Hour}
	skipped := &message.Audio{Codec: message.CodecMPEG4Audio, AACType: message.AudioAACTypeAU, DTS: time.Hour + time.Millisecond}
	next := &message.Video{PacketType: message.VideoPacketTypeAU, DTS: time.Hour + 33*time.Millisecond}
	src := phoneSource{Conn: &cameraTest{events: []message.Message{v, skipped, next}}, videoOnly: true, aac: true}
	first, err := src.Read()
	if err != nil || first != v || v.DTS != 0 {
		t.Fatal("bad first frame")
	}
	second, err := src.Read()
	if err != nil || second != next || next.DTS != 33*time.Millisecond {
		t.Fatal("late audio interrupted video")
	}
	if strings.Contains(src.reason(errors.New("audio metadata sensitive")), "sensitive") {
		t.Fatal("error exposed raw metadata")
	}
}

func TestDiscoveryPreservesReplayClock(t *testing.T) {
	video := &message.Video{PacketType: message.VideoPacketTypeAU, DTS: time.Hour}
	audio := &message.Audio{Codec: message.CodecMPEG4Audio, AACType: message.AudioAACTypeAU, DTS: time.Hour + 21*time.Millisecond}
	config := &message.Audio{Codec: message.CodecMPEG4Audio, AACType: message.AudioAACTypeConfig, AACConfig: &mpeg4audio.AudioSpecificConfig{SampleRate: 48000, ChannelCount: 2}}
	src := phoneSource{Conn: &cameraTest{events: []message.Message{config, video, audio}}, video: true}
	reader := &rtmp.Reader{Conn: &src}
	if err := src.discover(reader); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if _, err := reader.Conn.Read(); err != nil {
			t.Fatal(err)
		}
	}
	replay, err := reader.Conn.Read()
	if err != nil || replay.(*message.Audio).DTS != 21*time.Millisecond || video.DTS != 0 {
		t.Fatalf("discovery changed A/V sync: video %v, audio %v, err %v", video.DTS, audio.DTS, err)
	}
}

func TestStartupDiagnostics(t *testing.T) {
	for _, tc := range []struct {
		src  phoneSource
		want string
	}{
		{phoneSource{}, "No video or AAC packets"},
		{phoneSource{video: true}, "settings arrived without media"},
		{phoneSource{audio: true}, "audio arrived without video"},
		{phoneSource{picture: true}, "Video packets arrived"},
	} {
		for _, err := range []error{io.EOF, os.ErrDeadlineExceeded} {
			if got := tc.src.reason(err); !strings.Contains(got, tc.want) {
				t.Errorf("expected %q in %q", tc.want, got)
			}
		}
	}
}

func TestProgressBeforeMedia(t *testing.T) {
	var reports []string
	src := phoneSource{Conn: &cameraTest{events: []message.Message{
		&message.UserControlPingResponse{},
		&message.DataAMF0{Payload: []any{"private metadata"}},
	}}, report: func(msg string) { reports = append(reports, msg) }}
	for range 2 {
		if _, err := src.Read(); err != nil {
			t.Fatal(err)
		}
	}
	if src.started || len(reports) != 2 || !strings.Contains(reports[0], "Phone replied") ||
		!strings.Contains(reports[1], "description") || strings.Contains(reports[1], "private") {
		t.Fatalf("unexpected progress: %v", reports)
	}
}

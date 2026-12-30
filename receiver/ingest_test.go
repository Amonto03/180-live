package main

import (
	"errors"
	rtmp "github.com/bluenviron/gortmplib"
	"github.com/bluenviron/gortmplib/pkg/message"
	"io"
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

package main

import (
	"errors"
	"io"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"

	rtmp "github.com/bluenviron/gortmplib"
	"github.com/bluenviron/gortmplib/pkg/codecs"
	"github.com/bluenviron/mediacommon/v2/pkg/codecs/h264"
	"github.com/bluenviron/mediacommon/v2/pkg/codecs/mpeg4audio"
)

// A single, local-only sink for check_youtube.py. This uses the same RTMP
// library as the Mac receiver. Write elementary streams without re-encoding.
func TestCaptureProgram(t *testing.T) {
	dir := os.Getenv("ONE80_TEST_CAPTURE")
	if dir == "" {
		t.Skip("no test capture requested")
	}
	open := func(name string) *os.File {
		f, err := os.OpenFile(filepath.Join(dir, name), os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { f.Close() })
		return f
	}
	video, audio := open("program.h264"), open("program.aac")
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	t.Log("Test sink ready", listener.Addr())
	c, err := listener.Accept()
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	c.SetDeadline(time.Now().Add(30 * time.Second))
	sc := &rtmp.ServerConn{RW: c}
	if err := sc.Initialize(); err != nil {
		t.Fatal(err)
	}
	if err := sc.AcceptConn(); err != nil {
		t.Fatal(err)
	}
	if !sc.Publish || sc.URL.Path != "/live2/synthetic" {
		t.Fatal("unexpected test destination")
	}
	if err := sc.AcceptAction(); err != nil {
		t.Fatal(err)
	}
	reader := rtmp.Reader{Conn: sc}
	if err := reader.Initialize(); err != nil {
		t.Fatal(err)
	}
	for _, track := range reader.Tracks() {
		switch codec := track.Codec.(type) {
		case *codecs.H264:
			reader.OnDataH264(track, func(_, _ time.Duration, au [][]byte) {
				data, err := h264.AnnexB(au).Marshal()
				if err != nil {
					t.Fatal(err)
				}
				if _, err := video.Write(data); err != nil {
					t.Fatal(err)
				}
			})
		case *codecs.MPEG4Audio:
			conf := codec.Config
			reader.OnDataMPEG4Audio(track, func(_ time.Duration, au []byte) {
				data, err := mpeg4audio.ADTSPackets{{Type: conf.Type, SampleRate: conf.SampleRate, ChannelConfig: conf.ChannelConfig, AU: au}}.Marshal()
				if err != nil {
					t.Fatal(err)
				}
				if _, err := audio.Write(data); err != nil {
					t.Fatal(err)
				}
			})
		default:
			t.Fatal("unexpected codec")
		}
	}
	for {
		if err := reader.Read(); err != nil {
			if !errors.Is(err, io.EOF) {
				t.Fatal(err)
			}
			return
		}
	}
}

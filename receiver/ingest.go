package main

import (
	"errors"
	"io"
	"net"
	"strings"
	"time"

	rtmp "github.com/bluenviron/gortmplib"
	"github.com/bluenviron/gortmplib/pkg/message"
)

// Some publishers send setup headers at zero, followed by media timestamps
// based on device uptime. Start the reader's discovery clock on the first
// actual sample, not a header. Keep the A/V offset and frame spacing intact.
type phoneSource struct {
	rtmp.Conn
	origin                     time.Duration
	started, video, audio, aac bool
	ready, videoOnly           bool
}

func (s *phoneSource) sample(ts time.Duration) time.Duration {
	if !s.started {
		s.origin = ts
		s.started = true
	}
	return ts - s.origin
}
func (s *phoneSource) Read() (message.Message, error) {
	for {
		msg, err := s.Conn.Read()
		if err != nil {
			return nil, err
		}
		switch m := msg.(type) {
		case *message.Video:
			if m.FrameType == message.VideoFrameTypeCommand {
				continue
			}
			if m.PacketType == message.VideoPacketTypeConfig {
				s.video = m.AVCConfig != nil || m.HEVCConfig != nil
				m.DTS = 0
			} else {
				m.DTS = s.sample(m.DTS)
			}
		case *message.VideoExSequenceStart:
			s.video = m.AVCConfig != nil || m.HEVCConfig != nil
		case *message.VideoExFramesX:
			m.DTS = s.sample(m.DTS)
		case *message.VideoExCodedFrames:
			m.DTS = s.sample(m.DTS)
		case *message.Audio:
			if s.videoOnly || m.Codec != message.CodecMPEG4Audio {
				continue
			}
			if m.AACType == message.AudioAACTypeConfig {
				s.aac = m.AACConfig != nil
				m.DTS = 0
			} else {
				if !s.aac {
					continue
				}
				s.audio = true
				m.DTS = s.sample(m.DTS)
			}
		case *message.AudioExSequenceStart:
			if s.videoOnly || m.AACConfig == nil {
				continue
			}
			s.aac = true
		case *message.AudioExCodedFrames:
			if s.videoOnly || m.FourCC != message.FourCCMP4A || !s.aac {
				continue
			}
			s.audio = true
			m.DTS = s.sample(m.DTS)
		case *message.CommandAMF0:
			if m.Name == "FCUnpublish" || m.Name == "deleteStream" || m.Name == "closeStream" {
				return nil, io.EOF
			}
		}
		return msg, nil
	}
}

// Only fixed messages go to Terminal and Studio. RTMP errors can contain
// user-controlled metadata, device identifiers and stream credentials.
func (s *phoneSource) reason(err error) string {
	var netErr net.Error
	if errors.As(err, &netErr) && netErr.Timeout() {
		return "Phone timed out. Check Wi-Fi and restart streaming."
	}
	if errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) {
		if s.ready {
			return "Phone stopped sending. Start streaming again."
		}
		return "Phone stopped before setup finished. Check the selected destination and restart the live stream."
	}
	msg := strings.ToLower(err.Error())
	switch {
	case strings.Contains(msg, "audio"), strings.Contains(msg, "aac"):
		return "Could not read phone audio. Select AAC and enable microphone access in Blackmagic Camera."
	case strings.Contains(msg, "h265"), strings.Contains(msg, "hevc"):
		return "Unreadable HEVC stream. Choose the 180 Live H.264 streaming preset."
	case strings.Contains(msg, "video"), strings.Contains(msg, "avc"), strings.Contains(msg, "h264"):
		return "Could not read video. Reimport the 180 Live preset and stream H.264 HD at 30 fps."
	case !s.video:
		return "No compatible video header. Use the 180 Live stream preset with H.264 HD."
	case !s.ready:
		return "Could not finish RTMP setup. Check live stream settings and restart the stream."
	default:
		return "RTMP interrupted. Restart the phone stream."
	}
}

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
	ready, videoOnly, picture  bool
	metadata, pong             bool
	report                     func(string)
	endProbe                   *time.Duration
	original                   time.Duration
}

func (s *phoneSource) sample(ts time.Duration) time.Duration {
	if !s.started {
		s.origin = ts
		s.started = true
	}
	return ts - s.origin
}

// gortmplib v1.0.7 probes two seconds of media and replays the same
// message pointers. A phone has at most one picture and one AAC track.
// Once both have actual samples, end just the probe clock and restore
// the last sample before replay. Video alone keeps the full AAC grace period.
func (s *phoneSource) discover(reader *rtmp.Reader) error {
	err := reader.Initialize()
	if s.endProbe != nil {
		*s.endProbe = s.original
		s.endProbe = nil
	}
	return err
}

func (s *phoneSource) progress() string {
	switch {
	case s.picture && s.audio:
		return "Video and AAC packets received"
	case s.picture:
		return "Video packets received · Checking for AAC"
	case s.audio:
		return "AAC packets received · Waiting for video"
	case s.video || s.aac:
		return "Stream settings received · Waiting for media"
	case s.metadata:
		return "Stream description received · Waiting for media"
	case s.pong:
		return "Phone replied · Waiting for video and audio"
	default:
		return "Waiting for video and audio"
	}
}

func (s *phoneSource) Read() (message.Message, error) {
	for {
		msg, err := s.Conn.Read()
		if err != nil {
			return nil, err
		}
		var sample *time.Duration
		before := s.progress()
		switch m := msg.(type) {
		case *message.Video:
			if m.FrameType == message.VideoFrameTypeCommand {
				continue
			}
			if m.PacketType == message.VideoPacketTypeConfig {
				s.video = m.AVCConfig != nil || m.HEVCConfig != nil
				m.DTS = 0
			} else if m.PacketType == message.VideoPacketTypeAU {
				s.picture = true
				sample = &m.DTS
			}
		case *message.VideoExSequenceStart:
			s.video = m.AVCConfig != nil || m.HEVCConfig != nil
		case *message.VideoExFramesX:
			s.picture = true
			sample = &m.DTS
		case *message.VideoExCodedFrames:
			s.picture = true
			sample = &m.DTS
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
				sample = &m.DTS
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
			sample = &m.DTS
		case *message.UserControlPingResponse:
			s.pong = true
		case *message.DataAMF0:
			s.metadata = true
		case *message.CommandAMF0:
			if m.Name == "FCUnpublish" || m.Name == "deleteStream" || m.Name == "closeStream" {
				return nil, io.EOF
			}
		}
		if sample != nil {
			*sample = s.sample(*sample)
			if !s.ready && s.video && s.picture && s.audio && s.endProbe == nil {
				s.endProbe, s.original = sample, *sample
				*sample = 2 * time.Second
			}
		}
		if !s.ready && s.report != nil && before != s.progress() {
			s.report(s.progress())
		}
		return msg, nil
	}
}

// Only fixed messages go to Terminal and Studio. RTMP errors can contain
// user-controlled metadata, device identifiers and stream credentials.
func (s *phoneSource) reason(err error) string {
	var netErr net.Error
	timeout := errors.As(err, &netErr) && netErr.Timeout()
	if timeout || errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) || errors.Is(err, net.ErrClosed) {
		switch {
		case s.ready && timeout:
			return "Stream stalled. Check Wi-Fi and restart streaming."
		case s.ready:
			return "Phone stopped sending. Start streaming again."
		case s.picture:
			return "Video packets arrived but setup stalled. Restart with H.264 HD at 30 fps."
		case s.audio:
			return "AAC audio arrived without video. Check the H.264 HD streaming preset."
		case s.video || s.aac:
			return "Stream settings arrived without media. Check the stream timer and Mbps in Blackmagic Camera."
		default:
			return "No video or AAC packets arrived. Start streaming to 180 Live in Blackmagic Camera and check the timer and Mbps."
		}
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

package main

import (
	"errors"
	"io"
	"net/url"
	"strings"

	"github.com/bluenviron/gortmplib/pkg/amf0"
	"github.com/bluenviron/gortmplib/pkg/bytecounter"
	"github.com/bluenviron/gortmplib/pkg/handshake"
	"github.com/bluenviron/gortmplib/pkg/message"
	"github.com/bluenviron/gortmplib/pkg/rc4rw"
)

// Use the library for wire framing, handshake and media. Its default
// ServerConn ignores releaseStream and FCPublish. Encoders can wait for
// those transaction results even after requesting a new publish stream.
type publisherConn struct {
	*message.ReadWriter
	count *bytecounter.ReadWriter
}

func (p *publisherConn) BytesReceived() uint64 { return p.count.Reader.Count() }
func (p *publisherConn) BytesSent() uint64     { return p.count.Writer.Count() }

var errWrongDestination = errors.New("wrong publishing destination")
var errNotPublisher = errors.New("expected live RTMP publisher")

// gortmplib represents the four little-endian stream-ID bytes as a
// big-endian integer. User control messages use the normal integer ID.
const mediaStreamID = 0x01000000

func (p *publisherConn) nextCommand() (*message.CommandAMF0, error) {
	for range 32 {
		msg, err := p.Read()
		if err != nil {
			return nil, err
		}
		if cmd, ok := msg.(*message.CommandAMF0); ok {
			return cmd, nil
		}
	}
	return nil, errNotPublisher
}

func (p *publisherConn) result(cmd *message.CommandAMF0, props, value any) error {
	return p.Write(&message.CommandAMF0{ChunkStreamID: cmd.ChunkStreamID, Name: "_result", CommandID: cmd.CommandID, Arguments: amf0.Data{props, value}})
}

func publisherPath(cmd *message.CommandAMF0) (string, error) {
	if cmd.Name != "connect" || len(cmd.Arguments) < 1 {
		return "", errNotPublisher
	}
	var args amf0.Object
	switch v := cmd.Arguments[0].(type) {
	case amf0.Object:
		args = v
	case amf0.ECMAArray:
		args = amf0.Object(v)
	default:
		return "", errNotPublisher
	}
	raw, ok := args.GetString("tcUrl")
	if !ok {
		raw, _ = args.GetString("tcurl")
	}
	u, err := url.Parse(strings.Trim(raw, "'"))
	if err != nil || u.Host == "" || u.Scheme != "rtmp" {
		return "", errNotPublisher
	}
	return strings.Trim(u.Path, "/"), nil
}

// A publisher can put the complete destination in tcUrl and publish "",
// or use the normal separate app and stream name.
func matchesDestination(path, key string, cmd *message.CommandAMF0) bool {
	if key == "" || len(cmd.Arguments) < 2 {
		return false
	}
	name, ok := cmd.Arguments[1].(string)
	if !ok {
		return false
	}
	if name != "" {
		path = strings.TrimLeft(path+"/"+strings.TrimPrefix(name, "/"), "/")
	}
	return path == "live/"+key
}

func negotiatePublisher(conn io.ReadWriter, key string) (*publisherConn, error) {
	counter := bytecounter.NewReadWriter(conn)
	in, out, err := handshake.DoServer(counter, false)
	if err != nil {
		return nil, err
	}
	var wire io.ReadWriter = counter
	if in != nil {
		wire, err = rc4rw.New(counter, in, out)
		if err != nil {
			return nil, err
		}
	}
	p := &publisherConn{ReadWriter: message.NewReadWriter(wire, counter, false), count: counter}
	connect, err := p.nextCommand()
	if err != nil {
		return nil, err
	}
	path, err := publisherPath(connect)
	if err != nil {
		return nil, err
	}
	for _, m := range []message.Message{
		&message.SetWindowAckSize{Value: 2500000},
		&message.SetPeerBandwidth{Value: 2500000, Type: 2},
		&message.SetChunkSize{Value: 4096},
	} {
		if err = p.Write(m); err != nil {
			return nil, err
		}
	}
	err = p.result(connect, amf0.Object{
		{Key: "fmsVer", Value: "FMS/3,5,7,7009"},
		{Key: "capabilities", Value: float64(31)},
	}, amf0.Object{
		{Key: "level", Value: "status"},
		{Key: "code", Value: "NetConnection.Connect.Success"},
		{Key: "description", Value: "Connection succeeded."},
		{Key: "objectEncoding", Value: float64(0)},
	})
	if err != nil {
		return nil, err
	}

	if err = p.Write(&message.CommandAMF0{ChunkStreamID: 3, Name: "onBWDone", Arguments: amf0.Data{nil}}); err != nil {
		return nil, err
	}
	created := false
	for range 24 {
		cmd, err := p.nextCommand()
		if err != nil {
			return nil, err
		}
		switch cmd.Name {
		case "releaseStream":
			// This acknowledgement never releases the active publisher.
			err = p.result(cmd, nil, amf0.Undefined{})
		case "FCPublish":
			// Some encoders wait for the connection-level callback before
			// sending any media. Never reflect the stream name back to them.
			if !matchesDestination(path, key, cmd) {
				return nil, errWrongDestination
			}
			if err = p.result(cmd, nil, amf0.Undefined{}); err != nil {
				return nil, err
			}
			err = p.Write(&message.CommandAMF0{
				ChunkStreamID: 3, Name: "onFCPublish", CommandID: cmd.CommandID,
				Arguments: amf0.Data{nil, amf0.Object{
					{Key: "code", Value: "NetStream.Publish.Start"},
					{Key: "description", Value: "FCPublish."},
				}},
			})
		case "getStreamLength":
			err = p.result(cmd, nil, float64(0))
		case "createStream":
			created = true
			err = p.result(cmd, nil, float64(1))
		case "publish":
			if !created || len(cmd.Arguments) < 2 {
				return nil, errNotPublisher
			}
			if !matchesDestination(path, key, cmd) {
				return nil, errWrongDestination
			}
			return p, nil
		case "play", "deleteStream", "closeStream", "FCUnpublish":
			return nil, errNotPublisher
		}
		if err != nil {
			return nil, err
		}
	}
	return nil, errNotPublisher
}

// Only the authorized publisher holding the slot gets StreamBegin and
// the stream-level onStatus notification with transaction ID zero.
func (p *publisherConn) start() error {
	if err := p.Write(&message.UserControlStreamBegin{StreamID: 1}); err != nil {
		return err
	}
	info := amf0.Object{
		{Key: "level", Value: "status"},
		{Key: "code", Value: "NetStream.Publish.Start"},
		{Key: "description", Value: "Publishing started."},
		{Key: "details", Value: "180 Live"},
	}
	return p.Write(&message.CommandAMF0{ChunkStreamID: 5, MessageStreamID: mediaStreamID, Name: "onStatus", Arguments: amf0.Data{nil, info}})
}

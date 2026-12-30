// 180 Live Receiver. No outbound network calls. Accept one publishing phone
// on a private interface. Only the local Studio can read the media.
package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	rtmp "github.com/bluenviron/gortmplib"
	"github.com/bluenviron/gortmplib/pkg/codecs"
	"github.com/bluenviron/gortmplib/pkg/message"
	"github.com/bluenviron/mediacommon/v2/pkg/formats/fmp4"
	"github.com/bluenviron/mediacommon/v2/pkg/formats/fmp4/seekablebuffer"
	mp4 "github.com/bluenviron/mediacommon/v2/pkg/formats/mp4/codecs"
)

const studio = "https://present.thedominicmontoya.com"
const local = "127.0.0.1:18180"
const receiverVersion = "5"

type packet struct {
	video, key bool
	pts, dts   time.Duration
	data       []byte
}
type feed struct {
	progress string
	startup  func() string
	init     []byte
	mime     string
	rate     int
	viewer   *viewer
	latest   *group
}
type receiver struct {
	mu                  sync.Mutex
	ip, host, key, pair string
	expires             time.Time
	live                *feed
	problem             string
}

func token() string { var b [16]byte; rand.Read(b[:]); return hex.EncodeToString(b[:]) }
func address(preferred string) string {
	interfaces, _ := net.Interfaces()
	var best string
	rank := 0
	for _, i := range interfaces {
		if i.Flags&net.FlagUp == 0 || i.Flags&(net.FlagLoopback|net.FlagPointToPoint) != 0 {
			continue
		}
		addrs, _ := i.Addrs()
		for _, a := range addrs {
			ip, _, err := net.ParseCIDR(a.String())
			if err != nil || ip.To4() == nil || !ip.IsPrivate() {
				continue
			}
			if preferred == ip.String() {
				return preferred
			}
			if preferred != "" {
				continue
			}
			score := 1
			if strings.HasPrefix(i.Name, "en") {
				score = 2
			}
			if i.Name == "en0" {
				score = 3
			}
			if score > rank {
				best = ip.String()
				rank = score
			}
		}
	}
	return best
}

func (r *receiver) publisher(c net.Conn) {
	defer c.Close()
	defer func() {
		if recover() != nil {
			log.Print("Invalid RTMP connection.")
		}
	}()
	c.SetDeadline(time.Now().Add(15 * time.Second))
	sc, err := negotiatePublisher(c, r.key)
	if err != nil {
		if err == errWrongDestination {
			log.Print("Stream key mismatch. Reimport the current preset.")
		}
		return
	}
	// BytesReceived is an atomic transport counter. Only expose counts after
	// publish, never raw commands, metadata, URLs or device identifiers.
	baseline, accepted := sc.BytesReceived(), time.Now()
	f := &feed{progress: "Waiting for video and audio", startup: func() string {
		return fmt.Sprintf("%ds · %d bytes since publish", int(time.Since(accepted).Seconds()), sc.BytesReceived()-baseline)
	}}
	r.mu.Lock()
	if r.live != nil {
		r.mu.Unlock()
		log.Print("A phone is already streaming.")
		return
	}
	r.live = f
	r.problem = ""
	r.mu.Unlock()
	reason := "Could not accept the phone stream. Restart streaming."
	defer func() {
		if recover() != nil {
			reason = "Invalid stream data. Choose the 180 Live H.264 streaming preset."
		}
		r.mu.Lock()
		f.disconnect()
		r.live = nil
		r.problem = reason
		r.mu.Unlock()
		log.Print("Phone disconnected · ", reason)
	}()
	// createStream returns stream 1. Signal it before Publish.Start for
	// encoders that wait for StreamBegin before sending codec headers.
	if sc.start() != nil {
		return
	}
	log.Print("Phone accepted · Waiting for video and audio")
	// A reply confirms that the encoder can read our responses even when
	// it's still preparing media. Publishers are free to ignore the ping.
	if sc.Write(&message.UserControlPingRequest{ServerTime: uint32(accepted.UnixMilli())}) != nil {
		return
	}
	// Keep the initial handshake short, but allow time for encoder startup.
	// The fixed limit prevents control traffic keeping an idle slot forever.
	c.SetDeadline(time.Now().Add(60 * time.Second))
	src := &phoneSource{Conn: sc, report: func(progress string) {
		r.mu.Lock()
		f.progress = progress
		r.mu.Unlock()
		log.Print(progress)
	}}
	reader := &rtmp.Reader{Conn: src}
	if err := src.discover(reader); err != nil {
		reason = src.reason(err)
		log.Print("Startup · ", f.startup())
		return
	}
	var vt, at *rtmp.Track
	for _, t := range reader.Tracks() {
		switch t.Codec.(type) {
		case *codecs.H264, *codecs.H265:
			vt = t
		case *codecs.MPEG4Audio:
			at = t
		}
	}
	if vt == nil {
		reason = "No compatible video. Select the 180 Live H.264 streaming preset."
		return
	}
	codec, mime, err := videoFormat(vt)
	if err != nil {
		reason = "Invalid video settings. Use the 180 Live H.264 HD streaming preset."
		return
	}
	_, hevc := vt.Codec.(*codecs.H265)
	label := "H.264"
	if hevc {
		label = "HEVC"
	}
	init := fmp4.Init{Tracks: []*fmp4.InitTrack{{ID: 1, TimeScale: 1000, Codec: codec}}}
	rate := 0
	if at != nil && src.audio {
		a := at.Codec.(*codecs.MPEG4Audio).Config
		if a != nil && a.SampleRate >= 8000 && a.SampleRate <= 96000 {
			rate = a.SampleRate
			init.Tracks = append(init.Tracks, &fmp4.InitTrack{ID: 2, TimeScale: uint32(rate), Codec: &mp4.MPEG4Audio{Config: *a}})
			mime += ", mp4a.40.2"
		}
	}
	var b seekablebuffer.Buffer
	if init.Marshal(&b) != nil {
		reason = "Could not package phone video. Choose 1080p or 720p H.264 streaming."
		return
	}
	r.mu.Lock()
	f.rate = rate
	f.init = b.Bytes()
	f.mime = fmt.Sprintf("video/mp4; codecs=\"%s\"", mime)
	r.mu.Unlock()
	onVideo := func(pts, dts time.Duration, au [][]byte) {
		if p, ok := videoPacket(hevc, pts, dts, au); ok {
			r.push(p)
		}
	}
	if hevc {
		reader.OnDataH265(vt, onVideo)
	} else {
		reader.OnDataH264(vt, onVideo)
	}
	if at != nil {
		reader.OnDataMPEG4Audio(at, func(pts time.Duration, au []byte) {
			if rate > 0 {
				r.push(packet{false, false, pts, pts, append([]byte(nil), au...)})
			}
		})
	}
	if rate > 0 {
		log.Print("Receiving ", label, " video + AAC audio")
	} else {
		log.Print("Receiving ", label, " video only · No AAC audio")
	}
	// The MP4 track list is fixed once sent. Late audio must not tear down video.
	src.videoOnly = rate == 0
	src.ready = true
	for {
		c.SetDeadline(time.Now().Add(12 * time.Second))
		if err := reader.Read(); err != nil {
			reason = src.reason(err)
			return
		}
	}
}

// Each viewer starts on a keyframe with its own zero-based decode clock.
// Keep the original composition offsets and use the AAC clock for audio.
func stream(w http.ResponseWriter, req *http.Request, f *feed, sub *viewer) {
	w.Header().Set("Content-Type", f.mime)
	if _, err := w.Write(f.init); err != nil {
		return
	}
	w.(http.Flusher).Flush()
	var start time.Duration
	var last *fmp4.Sample
	var vdts, anext uint64
	video, audio := &fmp4.PartTrack{ID: 1}, &fmp4.PartTrack{ID: 2}
	var seq uint32
	for {
		p, ok := sub.next(req.Context())
		if !ok {
			return
		}
		if last == nil {
			if !p.key {
				continue
			}
			start = p.dts
		}
		if p.dts < start {
			continue
		}
		if !p.video {
			ts := uint64((p.dts - start).Microseconds()) * uint64(f.rate) / 1000000
			if anext == 0 {
				anext = ts
			}
			if len(audio.Samples) == 0 {
				audio.BaseTime = anext
			}
			if len(audio.Samples) > 150 {
				return
			}
			audio.Samples = append(audio.Samples, &fmp4.Sample{Duration: 1024, Payload: p.data})
			anext += 1024
			continue
		}
		ts := uint64((p.dts - start).Milliseconds())
		if last != nil {
			if ts == vdts {
				continue
			}
			if ts < vdts || ts-vdts > 3000 {
				return
			}
			last.Duration = uint32(ts - vdts)
			if len(video.Samples) == 0 {
				video.BaseTime = vdts
			}
			video.Samples = append(video.Samples, last)
		}
		vdts = ts
		last = &fmp4.Sample{PTSOffset: int32((p.pts - p.dts).Milliseconds()), IsNonSyncSample: !p.key, Payload: p.data}
		if ts-video.BaseTime < 200 {
			continue
		}
		seq++
		part := fmp4.Part{SequenceNumber: seq, Tracks: []*fmp4.PartTrack{video}}
		if len(audio.Samples) > 0 {
			part.Tracks = append(part.Tracks, audio)
		}
		var buf seekablebuffer.Buffer
		if part.Marshal(&buf) != nil {
			return
		}
		http.NewResponseController(w).SetWriteDeadline(time.Now().Add(4 * time.Second))
		if _, err := w.Write(buf.Bytes()); err != nil {
			return
		}
		w.(http.Flusher).Flush()
		video.Samples = nil
		audio.Samples = nil
	}
}
func (r *receiver) desktop(w http.ResponseWriter, req *http.Request) {
	if req.Host != local || req.Header.Get("Origin") != studio {
		http.Error(w, "Studio only", 403)
		return
	}
	h := w.Header()
	h.Set("Access-Control-Allow-Origin", studio)
	h.Set("Access-Control-Allow-Private-Network", "true")
	h.Set("Access-Control-Allow-Methods", "GET, OPTIONS")
	h.Set("Cache-Control", "no-store")
	if req.Method == "OPTIONS" {
		w.WriteHeader(204)
		return
	}
	if req.Method != "GET" {
		http.Error(w, "GET only", 405)
		return
	}
	if r.ip == "" {
		http.Error(w, "Waiting for a private network", 503)
		return
	}
	switch req.URL.Path {
	case "/pair":
		h.Set("Content-Type", "application/json")
		r.mu.Lock()
		if time.Now().After(r.expires) {
			r.pair = token()
			r.expires = time.Now().Add(10 * time.Minute)
		}
		pair := r.pair
		state, phase := "Waiting for the phone", "waiting"
		if r.live != nil {
			state, phase = r.live.progress, "accepted"
			if r.live.init != nil {
				state, phase = "Phone streaming", "streaming"
			} else if r.live.startup != nil {
				state += " · " + r.live.startup()
			}
		}
		r.mu.Unlock()
		json.NewEncoder(w).Encode(map[string]string{"version": receiverVersion, "phase": phase, "state": state, "pair": fmt.Sprintf("http://%s:18181/%s", r.ip, pair)})
	case "/stream":
		r.mu.Lock()
		f := r.live
		if f == nil || f.init == nil {
			problem := r.problem
			r.problem = ""
			r.mu.Unlock()
			if problem != "" {
				http.Error(w, problem, 415)
			} else {
				w.WriteHeader(204)
			}
			return
		}
		sub := f.subscribe(time.Now())
		r.mu.Unlock()
		if sub == nil {
			http.Error(w, "Already in use", 409)
			return
		}
		defer func() {
			r.mu.Lock()
			if f.viewer == sub {
				f.viewer = nil
			}
			r.mu.Unlock()
		}()
		stream(w, req, f, sub)
	default:
		http.NotFound(w, req)
	}
}
func (r *receiver) phone(w http.ResponseWriter, req *http.Request) {
	r.mu.Lock()
	path := "/" + r.pair
	expired := time.Now().After(r.expires)
	r.mu.Unlock()
	if expired || req.Method != "GET" || req.Host != r.ip+":18181" {
		http.NotFound(w, req)
		return
	}
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
	switch req.URL.Path {
	case path:
		h.Set("Content-Type", "text/html; charset=utf-8")
		fmt.Fprintf(w, phonePage, path, r.host, r.key)
	case path + "/180-Live.xml", path + "/180-IP.xml", path + "/180-Live-HD.xml", path + "/180-HD-IP.xml":
		filename := strings.TrimPrefix(req.URL.Path, path+"/")
		template := preset
		if filename == "180-Live-HD.xml" || filename == "180-HD-IP.xml" {
			template = hdPreset
		}
		host := r.host
		if strings.HasSuffix(filename, "IP.xml") {
			host = r.ip
		}
		h.Set("Content-Type", "application/xml")
		h.Set("Content-Disposition", `attachment; filename="`+filename+`"`)
		fmt.Fprintf(w, template, r.key, host)
	default:
		http.NotFound(w, req)
	}
}

const preset = `<?xml version="1.0" encoding="UTF-8"?>
<streaming><service><name>180 Live</name><key>%s</key>
<servers><server><name>Studio</name><url>rtmp://%s:1935/live</url></server></servers>
<profiles default="HD"><profile><name>HD</name>
<config resolution="1080p" fps="30" codec="H264"><bitrate>5000000</bitrate><audio-bitrate>128000</audio-bitrate></config>
<config resolution="1080p" fps="24" codec="H264"><bitrate>5000000</bitrate><audio-bitrate>128000</audio-bitrate></config>
</profile></profiles></service></streaming>`

// An alternate iPhone preset with a distinct service name so operators can
// test HD quality without overwriting the explicit H.264 frame-rate settings.
const hdPreset = `<?xml version="1.0" encoding="UTF-8"?>
<streaming><service><name>180 Live HD</name><key>%s</key>
<servers><server><name>Studio</name><url>rtmp://%s:1935/live</url></server></servers>
<profiles><profile><name>HD</name>
<config resolution="HD"><bitrate>4000000</bitrate><audio-bitrate>128000</audio-bitrate><keyframe-interval>2</keyframe-interval></config>
</profile></profiles></service></streaming>`

const phonePage = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>180 Live • Phone setup</title>
<style>body{background:#090d13;color:#edf5ff;margin:32px auto;max-width:460px;font:17px/1.5 system-ui;padding:0 20px}a{display:block;background:#0070eb;color:white;padding:14px;border-radius:10px;text-decoration:none;text-align:center;font-weight:bold}code{display:block;background:#182336;padding:10px;border-radius:8px;overflow-wrap:anywhere;user-select:all;-webkit-user-select:all;font-size:14px}h1{font-size:26px}small{color:#90caff}</style>
<small>180 LIVE &nbsp; / &nbsp; DIRECT INPUT</small><h1>Blackmagic Camera</h1>
<p>If the rate stays at <b>0.0 Mb/s</b>, stop streaming and try the 4 Mb/s HD preset.</p>
<a href="%[1]s/180-Live-HD.xml" download>Download 180 Live HD</a>
<ol><li>Save <b>180-Live-HD.xml</b> to Files.</li>
<li>In Blackmagic Camera, open <b>Settings → Live Stream → Platform → Import Stream Settings</b> and choose the file.</li>
<li>Select <b>180 Live HD</b> as the destination. If the key is empty, copy it below. Leave the camera settings unchanged for this test.</li>
<li>Enable audio and start streaming. Verify the picture and audio meter in Studio before TAKE.</li></ol>
Server<code>rtmp://%[2]s:1935/live</code>Stream key<code>%[3]s</code>
<p>Keep the key and downloaded files private. If local names fail, import the IP version again whenever the computer’s address changes.</p>
<a href="%[1]s/180-HD-IP.xml" download>180 Live HD · Current IP</a>
<details><summary>Original 180 Live preset</summary><p>H.264 at 1080p, 30 or 24 fps. Select <b>180 Live</b> after import.</p>
<a href="%[1]s/180-Live.xml" download>Download 180-Live.xml</a>
<p><a href="%[1]s/180-IP.xml" download>180 Live · Current IP</a></p></details>`

// A stable Bonjour name keeps the phone preset valid across DHCP changes.
func localName(ip string) string {
	if runtime.GOOS == "darwin" {
		b, err := exec.Command("/usr/sbin/scutil", "--get", "LocalHostName").Output()
		name := strings.TrimSpace(string(b))
		if err == nil && validName(name) {
			return name + ".local"
		}
	}
	return ip
}
func validName(name string) bool {
	if len(name) == 0 || len(name) > 63 {
		return false
	}
	for _, ch := range name {
		if !(ch == '-' || ch >= 'a' && ch <= 'z' || ch >= 'A' && ch <= 'Z' || ch >= '0' && ch <= '9') {
			return false
		}
	}
	return true
}

func streamKey(rotate bool) (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	dir = filepath.Join(dir, "180 Live Receiver")
	if err = os.MkdirAll(dir, 0700); err != nil {
		return "", err
	}
	file := filepath.Join(dir, "stream-key")
	if !rotate {
		data, err := os.ReadFile(file)
		if _, parseErr := hex.DecodeString(string(data)); err == nil && len(data) == 32 && parseErr == nil {
			return string(data), nil
		}
		if err != nil && !os.IsNotExist(err) {
			return "", err
		}
	}
	key := token()
	tmp, err := os.CreateTemp(dir, ".key-")
	if err != nil {
		return "", err
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.WriteString(key)
	closeErr := tmp.Close()
	if err != nil {
		return "", err
	}
	if closeErr != nil {
		return "", closeErr
	}
	return key, os.Rename(tmp.Name(), file)
}
func (r *receiver) accept(in net.Listener) {
	slots := make(chan struct{}, 6)
	for {
		c, err := in.Accept()
		if err != nil {
			return
		}
		select {
		case slots <- struct{}{}:
			go func() { defer func() { <-slots }(); r.publisher(c) }()
		default:
			c.Close()
		}
	}
}
func main() {
	preferred := flag.String("ip", "", "Local private IPv4 address for phone input")
	rotate := flag.Bool("rotate-key", false, "Replace the saved stream key and invalidate old phone presets")
	console := flag.Bool("console", false, "Run in Terminal without a Finder status window")
	flag.Parse()
	window := finderLaunch(*console)
	desktop, err := net.Listen("tcp4", local)
	if err != nil {
		launchError(window, "Another receiver may be running. Press Control-C in its Terminal window or click Stop Receiver in the older app, then reopen this copy.", err)
	}
	key, err := streamKey(*rotate)
	if err != nil {
		launchError(window, "Cannot open the saved stream key in Application Support.", err)
	}
	var current atomic.Pointer[receiver]
	serve := func(listener net.Listener, fn http.HandlerFunc) *http.Server {
		srv := &http.Server{Handler: fn, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 15 * time.Second}
		go srv.Serve(listener)
		return srv
	}
	serve(desktop, func(w http.ResponseWriter, req *http.Request) {
		if r := current.Load(); r != nil {
			r.desktop(w, req)
		} else {
			(&receiver{}).desktop(w, req)
		}
	})
	fmt.Printf("Open %s in Chrome. Select Blackmagic Camera → Connect to Preview.\nKeep this window open. Press Control-C to stop.\n", studio)
	var in net.Listener
	var setup *http.Server
	last := "-"
	stopped := make(chan struct{})
	var dialog *exec.Cmd
	defer func() {
		if dialog != nil && dialog.Process != nil {
			_ = dialog.Process.Kill()
		}
	}()
	for {
		ip := address(*preferred)
		if ip != last {
			current.Store(nil)
			if in != nil {
				in.Close()
				setup.Close()
				in = nil
			}
			last = ip
			if ip == "" {
				log.Print("Waiting for private Wi-Fi or Ethernet…")
			} else {
				r := &receiver{ip: ip, host: localName(ip), key: key}
				in, err = net.Listen("tcp4", ip+":1935")
				if err != nil {
					launchError(window, "The camera port is unavailable. Close the other streaming receiver and reopen this app.", err)
				}
				phone, err := net.Listen("tcp4", ip+":18181")
				if err != nil {
					launchError(window, "The phone setup port is unavailable. Close the other receiver and reopen this app.", err)
				}
				setup = serve(phone, r.phone)
				go r.accept(in)
				current.Store(r)
				log.Print("180 Live Receiver ", receiverVersion, " ready on ", ip)
			}
		}
		if window && dialog == nil {
			dialog = receiverDialog("The receiver is running. Leave this window open while using your phone.\n\nIn Chrome, open "+studio+" and choose Blackmagic Camera → Connect to Preview. Studio shows the connection and audio status.\n\nUse a trusted local network. Stop the phone stream before closing the receiver.", "Stop Receiver")
			if err := dialog.Start(); err != nil {
				log.Fatal("Could not open receiver window.")
			}
			go func() { _ = dialog.Wait(); close(stopped) }()
		}
		select {
		case <-stopped:
			return
		case <-time.After(3 * time.Second):
		}
	}
}
